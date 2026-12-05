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

function isXmlChar(code: number): boolean {
  return (
    code === 0x9 ||
    code === 0xa ||
    code === 0xd ||
    (code >= 0x20 && code <= 0xd7ff) ||
    (code >= 0xe000 && code <= 0xfffd) ||
    (code >= 0x10000 && code <= 0x10ffff && (code & 0xffff) < 0xfffe)
  );
}

function assertXmlChars(xml: string) {
  for (let index = 0; index < xml.length; ) {
    const code = xml.codePointAt(index);
    if (code === undefined || !isXmlChar(code))
      throw new Error("Invalid XML file.");
    index += code > 0xffff ? 2 : 1;
  }
}

function readEntity(
  xml: string,
  index: number,
): { value: string; next: number } {
  const match = /^&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z][A-Za-z0-9._:-]*);/.exec(
    xml.slice(index, index + 64),
  );
  if (!match) throw new Error("Invalid XML file.");
  const token = match[1];
  let value: string;
  if (token[0] !== "#") {
    const named = NAMED_ENTITIES[token];
    if (named === undefined) throw new Error("Invalid XML file.");
    value = named;
  } else {
    const hex = token[1] === "x" || token[1] === "X";
    const code = Number.parseInt(token.slice(hex ? 2 : 1), hex ? 16 : 10);
    if (!isXmlChar(code)) throw new Error("Invalid XML file.");
    value = String.fromCodePoint(code);
  }
  return { value, next: index + match[0].length };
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
  const quote = xml.charCodeAt(index);
  if (quote !== 0x22 && quote !== 0x27) throw new Error("Invalid XML file.");
  let value = "";
  index += 1;
  while (index < xml.length) {
    const code = xml.codePointAt(index);
    if (code === undefined) break;
    if (code === quote) return [value, index + 1];
    if (code === 0x3c) throw new Error("Invalid XML file.");
    if (code === 0x26) {
      const entity = readEntity(xml, index);
      value += entity.value;
      index = entity.next;
      continue;
    }
    const width = code > 0xffff ? 2 : 1;
    value +=
      code === 0x9 || code === 0xa || code === 0xd
        ? " "
        : xml.slice(index, index + width);
    index += width;
  }
  throw new Error("Invalid XML file.");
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
    if (attrs.has(attr)) throw new Error("Invalid XML file.");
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
      if (xml.startsWith("]]>", index)) throw new Error("Invalid XML file.");
      if (xml[index] === "&") {
        index = readEntity(xml, index).next;
        continue;
      }
      const code = xml.codePointAt(index);
      if (
        code === undefined ||
        (stack.length === 0 && code !== 0x20 && code !== 0x9 && code !== 0xa)
      )
        throw new Error("Invalid XML file.");
      index += code > 0xffff ? 2 : 1;
      continue;
    }
    if (xml.startsWith("<!--", index)) {
      const end = xml.indexOf("-->", index + 4);
      if (end < 0 || xml.slice(index + 4, end).includes("--"))
        throw new Error("Invalid XML file.");
      index = end + 3;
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
  assertXmlChars(xml);
  const normalized = xml.replace(/\r\n?/g, "\n");
  // Chrome rejects whitespace before an XML declaration. A declaration must be first.
  if (/^[\t\n ]+<\?xml\b/.test(normalized))
    throw new Error("Invalid XML file.");
  const roots = parseForest(normalized);
  if (roots.length !== 1) throw new Error("Invalid XML file.");
  const stack: Array<[ElementNode, number]> = [[roots[0], 1]];
  let nodes = 0;
  let tooComplex = false;
  const collections: ElementNode[] = [];
  while (stack.length) {
    const [element, depth] = stack.pop()!;
    nodes += 1;
    if (nodes > 300_000 || depth > 64) tooComplex = true;
    if (element.name === "COLLECTION") collections.push(element);
    for (let child = element.children.length - 1; child >= 0; child -= 1)
      stack.push([element.children[child], depth + 1]);
  }
  if (collections.length !== 1)
    throw new Error("XML must contain one COLLECTION.");
  if (tooComplex) throw new Error("XML structure is too complex.");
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
