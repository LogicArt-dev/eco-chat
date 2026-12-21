export type InlineNode =
  | { type: "text"; text: string }
  | { type: "strong"; children: InlineNode[] }
  | { type: "em"; children: InlineNode[] }
  | { type: "code"; text: string }
  | { type: "link"; href: string; children: InlineNode[] };

export type BlockNode =
  | { type: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6; children: InlineNode[] }
  | { type: "paragraph"; children: InlineNode[] }
  | { type: "codeblock"; lang: string; code: string }
  | { type: "blockquote"; lines: InlineNode[][] }
  | { type: "list"; ordered: boolean; items: InlineNode[][] };

export function isSafeUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  if (trimmed.startsWith("#")) return true;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "mailto:"
    );
  } catch {
    return false;
  }
}

export function parseInline(text: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let i = 0;
  let buffer = "";

  const flush = () => {
    if (buffer) {
      nodes.push({ type: "text", text: buffer });
      buffer = "";
    }
  };

  while (i < text.length) {
    // Inline code: `...`
    if (text[i] === "`") {
      const end = text.indexOf("`", i + 1);
      if (end > i + 1) {
        flush();
        nodes.push({ type: "code", text: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // Link: [label](url)
    if (text[i] === "[") {
      const closeBracket = text.indexOf("]", i + 1);
      if (closeBracket > i + 1 && text[closeBracket + 1] === "(") {
        const closeParen = text.indexOf(")", closeBracket + 2);
        if (closeParen > closeBracket + 2) {
          const label = text.slice(i + 1, closeBracket);
          const rawUrl = text.slice(closeBracket + 2, closeParen).trim();
          flush();
          if (isSafeUrl(rawUrl)) {
            nodes.push({
              type: "link",
              href: rawUrl,
              children: parseInline(label),
            });
          } else {
            nodes.push({ type: "text", text: label });
          }
          i = closeParen + 1;
          continue;
        }
      }
    }

    // Bold: **text** or __text__
    if (
      (text[i] === "*" && text[i + 1] === "*") ||
      (text[i] === "_" && text[i + 1] === "_")
    ) {
      const marker = text.slice(i, i + 2);
      const end = text.indexOf(marker, i + 2);
      if (end > i + 2) {
        flush();
        nodes.push({
          type: "strong",
          children: parseInline(text.slice(i + 2, end)),
        });
        i = end + 2;
        continue;
      }
    }

    // Italic: *text* or _text_
    if (text[i] === "*" || text[i] === "_") {
      const marker = text[i];
      const prev = i > 0 ? text[i - 1] : " ";
      const next = i + 1 < text.length ? text[i + 1] : " ";
      const validOpen = marker === "*" ? next !== " " : /\s|[(\[{'"«]/.test(prev) && next !== " ";
      if (validOpen) {
        const end = text.indexOf(marker, i + 1);
        if (end > i + 1 && text[end - 1] !== " ") {
          const after = end + 1 < text.length ? text[end + 1] : " ";
          const validClose = marker === "*" || /[\s.,!?:;)\]'"»]/.test(after);
          if (validClose) {
            flush();
            nodes.push({
              type: "em",
              children: parseInline(text.slice(i + 1, end)),
            });
            i = end + 1;
            continue;
          }
        }
      }
    }

    buffer += text[i];
    i += 1;
  }

  flush();
  return nodes;
}

const HEADING_RE = /^(#{1,6})\s+(.*)$/;
const FENCE_RE = /^```([\w+-]*)\s*$/;
const UNORDERED_RE = /^\s*[-*•]\s+(.*)$/;
const ORDERED_RE = /^\s*\d+[.)]\s+(.*)$/;
const BLOCKQUOTE_RE = /^\s*>\s?(.*)$/;

export function parseMarkdown(input: string): BlockNode[] {
  const lines = input.replace(/\r\n/g, "\n").split("\n");
  const blocks: BlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Skip empty lines
    if (line.trim() === "") {
      i += 1;
      continue;
    }

    // Fenced code block
    const fenceMatch = FENCE_RE.exec(line.trim());
    if (fenceMatch) {
      const lang = fenceMatch[1] || "";
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1; // consume closing ```
      blocks.push({
        type: "codeblock",
        lang,
        code: codeLines.join("\n"),
      });
      continue;
    }

    // Heading
    const headingMatch = HEADING_RE.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4 | 5 | 6;
      blocks.push({
        type: "heading",
        level,
        children: parseInline(headingMatch[2].trim()),
      });
      i += 1;
      continue;
    }

    // Blockquote
    if (BLOCKQUOTE_RE.test(line)) {
      const quoteLines: InlineNode[][] = [];
      while (i < lines.length) {
        const qm = BLOCKQUOTE_RE.exec(lines[i]);
        if (!qm) break;
        quoteLines.push(parseInline(qm[1]));
        i += 1;
      }
      blocks.push({ type: "blockquote", lines: quoteLines });
      continue;
    }

    // Unordered list
    if (UNORDERED_RE.test(line)) {
      const items: InlineNode[][] = [];
      while (i < lines.length) {
        const lm = UNORDERED_RE.exec(lines[i]);
        if (!lm) break;
        items.push(parseInline(lm[1]));
        i += 1;
      }
      blocks.push({ type: "list", ordered: false, items });
      continue;
    }

    // Ordered list
    if (ORDERED_RE.test(line)) {
      const items: InlineNode[][] = [];
      while (i < lines.length) {
        const lm = ORDERED_RE.exec(lines[i]);
        if (!lm) break;
        items.push(parseInline(lm[1]));
        i += 1;
      }
      blocks.push({ type: "list", ordered: true, items });
      continue;
    }

    // Paragraph (collect consecutive non-special lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const current = lines[i];
      if (
        current.trim() === "" ||
        FENCE_RE.test(current.trim()) ||
        HEADING_RE.test(current) ||
        BLOCKQUOTE_RE.test(current) ||
        UNORDERED_RE.test(current) ||
        ORDERED_RE.test(current)
      ) {
        break;
      }
      paraLines.push(current);
      i += 1;
    }
    blocks.push({
      type: "paragraph",
      children: parseInline(paraLines.join("\n")),
    });
  }

  return blocks;
}
