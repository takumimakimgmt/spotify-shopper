import assert from 'node:assert/strict'
const root='https://api.spotify.com/v1/playlists/'
function reader(request=fetch) {
 let auth, cached
 return async function read(id,refresh=false) {
  assert.match(id,/^[a-zA-Z0-9]{22}$/)
  if(!refresh && cached?.id===id && cached.until>Date.now())return cached.data
  const signal=AbortSignal.timeout(85000)
  async function json(url,opts) {
   const res=await request(url,{...opts,signal,redirect:'error',cache:'no-store'})
   if(!res.ok)throw Error('HTTP '+res.status+' Retry-After '+res.headers.get('retry-after'))
   return res.json()
  }
  if(!auth || auth.until<=Date.now()){
   const {SPOTIFY_CLIENT_ID:key,SPOTIFY_CLIENT_SECRET:secret}=process.env
   if(request===fetch && (!key||!secret))throw Error('Server credentials missing')
   const token=await json('https://accounts.spotify.com/api/token',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(key+':'+secret).toString('base64')},body:new URLSearchParams({grant_type:'client_credentials'})})
   assert(token.access_token)
   auth={token:token.access_token,until:Date.now()+1000*(token.expires_in-60)}
  }
  const get=path=>json(root+id+path,{headers:{Authorization:'Bearer '+auth.token}})
  const info=await get('?fields=name,public,snapshot_id&market=JP')
  assert.equal(info.public,true)
  const tracks=[]
  let offset=0,total
  do{
   const page=await get('/items?market=JP&limit=100&offset='+offset)
   total??=page.total
   assert(Number.isInteger(total)&&total>=0&&total<=10000&&total===page.total)
   for(const row of page.items){
    const t=row.item??row.track
    if(row.is_local||!t||t.is_local||t.type!=='track'||!t.id)continue
    tracks.push({title:t.name,artist:t.artists.map(a=>a.name).join(', '),album:t.album?.name??'',isrc:t.external_ids?.isrc,duration_ms:t.duration_ms,spotify_url:'https://open.spotify.com/track/'+t.id,links:{},owned:null})
   }
   offset+=page.items.length
   if(!page.next)break
   assert(page.items.length&&offset<total)
  }while(offset<total)
  assert.equal(offset,total)
  const data={playlist_id:id,playlist_name:info.name,playlist_url:'https://open.spotify.com/playlist/'+id,tracks,meta:{source_track_count:total,analyzed_track_count:tracks.length,skipped_track_count:total-tracks.length}}
  cached={id,data,until:Date.now()+60000}
  return data
 }
}
export const dynamic='force-dynamic'
export const runtime='nodejs'
export const maxDuration=120
export async function GET(){
 if(process.env.VERCEL_ENV!=='preview'||process.env.VERCEL_GIT_COMMIT_REF!=='probe/spotify-direct'||process.env.VERCEL_PROJECT_ID!=='prj_LW4nKdlb9zAfFKrYoZPkgS5kbEl5')return new Response(null,{status:404})
 const reply=data=>Response.json(data,{headers:{'Cache-Control':'private, no-store'}})
 if(!process.env.SPOTIFY_CLIENT_ID||!process.env.SPOTIFY_CLIENT_SECRET)return reply({ready:false})
 const id='0jKqvXbsroCPdccFmORnPz'
 let stage='direct'
 try{
 const read=reader()
 const start=performance.now(),a=await read(id),end=performance.now()
 const hit=await read(id)
 const cacheMs=performance.now()-end
 stage='baseline'
 const url='https://www.playlistshopper.com/api/playlist?source=spotify&refresh=true&url='+encodeURIComponent('https://open.spotify.com/playlist/'+id)
 const t=performance.now()
 const response=await fetch(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(85000)})
 if(!response.ok)return reply({stage,status:response.status})
 const b=await response.json()
 const baselineMs=performance.now()-t
 const fields=['spotify_url','isrc','title','artist','album','duration_ms']
 const differences=Object.fromEntries(fields.map(k=>[k,a.tracks.filter((row,i)=>(row[k]??null)!==(b.tracks[i]?.[k]??null)).length]))
 return reply({ready:true,directMs:end-start,baselineMs,upstreamMs:response.headers.get('x-upstream-ms'),cacheMs,cacheHit:hit===a,directCount:a.tracks.length,baselineCount:b.tracks.length,differences})
 }catch(e){return reply({stage,status:/^HTTP (\d{3})/.exec(e.message)?.[1]??'failed'})}
}
