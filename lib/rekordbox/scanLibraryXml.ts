import type { LibraryEntry } from "./localMatcher";

type ElementNode = {
  name: string;
  attrs: Map<string, string>;
  children: ElementNode[];
};

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

function decodeEntities(value: string): string {
  return value.replace(
    /&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z][A-Za-z0-9._:-]*);/g,
    (entity, token: string) => {
      if (token[0] !== "#") {
        const named = NAMED_ENTITIES[token];
        if (named === undefined) throw new Error("Invalid XML file.");
        return named;
      }
      const hex = token[1] === "x" || token[1] === "X";
      const code = Number.parseInt(token.slice(hex ? 2 : 1), hex ? 16 : 10);
      if (!Number.isInteger(code) || code < 0 || code > 0x10ffff)
        throw new Error("Invalid XML file.");
      return String.fromCodePoint(code);
    },
  );
}

function skipUntil(xml: string, index: number, marker: string): number {
  const end = xml.indexOf(marker, index);
  if (end < 0) throw new Error("Invalid XML file.");
  return end + marker.length;
}

function readName(xml: string, index: number): [string, number] {
  const start = index;
  if (!/[A-Za-z_:]/.test(xml[index] || ""))
    throw new Error("Invalid XML file.");
  index += 1;
  while (/[A-Za-z0-9._:-]/.test(xml[index] || "")) index += 1;
  return [xml.slice(start, index), index];
}

function readQuoted(xml: string, index: number): [string, number] {
  const quote = xml[index];
  if (quote !== '"' && quote !== "'") throw new Error("Invalid XML file.");
  const end = xml.indexOf(quote, index + 1);
  if (end < 0) throw new Error("Invalid XML file.");
  return [decodeEntities(xml.slice(index + 1, end)), end + 1];
}

function readStartTag(
  xml: string,
  index: number,
): [ElementNode, number, boolean] {
  let name: string;
  [name, index] = readName(xml, index);
  const attrs = new Map<string, string>();
  while (index < xml.length) {
    const char = xml[index];
    if (char === ">" || char === "/") break;
    if (!/\s/.test(char)) throw new Error("Invalid XML file.");
    while (/\s/.test(xml[index] || "")) index += 1;
    if (xml[index] === ">" || xml[index] === "/") break;
    let attr: string;
    [attr, index] = readName(xml, index);
    while (/\s/.test(xml[index] || "")) index += 1;
    if (xml[index] !== "=") throw new Error("Invalid XML file.");
    index += 1;
    while (/\s/.test(xml[index] || "")) index += 1;
    let value: string;
    [value, index] = readQuoted(xml, index);
    attrs.set(attr, value);
  }
  if (xml[index] === "/") {
    if (xml[index + 1] !== ">") throw new Error("Invalid XML file.");
    return [{ name, attrs, children: [] }, index + 2, true];
  }
  if (xml[index] !== ">") throw new Error("Invalid XML file.");
  return [{ name, attrs, children: [] }, index + 1, false];
}

function parseForest(xml: string): ElementNode[] {
  const roots: ElementNode[] = [];
  const stack: ElementNode[] = [];
  let index = 0;
  while (index < xml.length) {
    if (xml[index] !== "<") {
      index += 1;
      continue;
    }
    if (xml.startsWith("<!--", index)) {
      index = skipUntil(xml, index + 4, "-->");
      continue;
    }
    if (xml.startsWith("<?", index)) {
      index = skipUntil(xml, index + 2, "?>");
      continue;
    }
    if (xml.startsWith("<![CDATA[", index)) {
      index = skipUntil(xml, index + 9, "]]>");
      continue;
    }
    if (xml.startsWith("</", index)) {
      let name: string;
      [name, index] = readName(xml, index + 2);
      while (/\s/.test(xml[index] || "")) index += 1;
      if (xml[index] !== ">") throw new Error("Invalid XML file.");
      index += 1;
      const open = stack.pop();
      if (!open || open.name !== name) throw new Error("Invalid XML file.");
      if (stack.length === 0) roots.push(open);
      continue;
    }
    let element: ElementNode;
    let empty: boolean;
    [element, index, empty] = readStartTag(xml, index + 1);
    if (empty) {
      if (stack.length === 0) roots.push(element);
      else stack[stack.length - 1].children.push(element);
      continue;
    }
    if (stack.length > 0) stack[stack.length - 1].children.push(element);
    stack.push(element);
  }
  if (stack.length !== 0) throw new Error("Invalid XML file.");
  return roots;
}

/** Same library entries as DOMParser, without requiring DOMParser in a worker. */
export function scanLibraryEntries(xml: string): LibraryEntry[] {
  if (/<!\s*(DOCTYPE|ENTITY)\b/i.test(xml))
    throw new Error("XML document types and entities are not supported.");
  const roots = parseForest(xml);
  if (roots.length !== 1) throw new Error("Invalid XML file.");
  const stack: Array<[ElementNode, number]> = [[roots[0], 1]];
  let nodes = 0;
  const collections: ElementNode[] = [];
  while (stack.length) {
    const [element, depth] = stack.pop()!;
    if (++nodes > 300_000 || depth > 64)
      throw new Error("XML structure is too complex.");
    if (element.name === "COLLECTION") collections.push(element);
    for (let child = element.children.length - 1; child >= 0; child -= 1)
      stack.push([element.children[child], depth + 1]);
  }
  if (collections.length !== 1)
    throw new Error("XML must contain one COLLECTION.");
  const entries: LibraryEntry[] = [];
  let count = 0;
  for (const child of collections[0].children) {
    if (child.name !== "TRACK") continue;
    if (++count > 100_000)
      throw new Error("XML exceeds 100,000 library entries.");
    const track: LibraryEntry = { title: "", artist: "", album: "" };
    for (const field of ["Name", "Artist", "Album", "ISRC"] as const) {
      const value = child.attrs.has(field)
        ? (child.attrs.get(field) ?? "")
        : null;
      if ((value?.length ?? 0) > 2048)
        throw new Error("XML track metadata is too long.");
      if (field === "Name") track.title = value || "";
      if (field === "Artist") track.artist = value || "";
      if (field === "Album") track.album = value || "";
      if (field === "ISRC") track.isrc = value;
    }
    const seconds = Number(child.attrs.get("TotalTime"));
    if (Number.isFinite(seconds) && seconds > 0 && seconds < 86400)
      track.duration_ms = seconds * 1000;
    entries.push(track);
  }
  return entries;
}
