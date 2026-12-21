import test from "node:test";
import assert from "node:assert/strict";
import { isSafeUrl, parseInline, parseMarkdown } from "./markdown";

test("isSafeUrl allows only safe schemes and relative paths", () => {
  assert.equal(isSafeUrl("https://logicart.dev"), true);
  assert.equal(isSafeUrl("http://example.com/path"), true);
  assert.equal(isSafeUrl("mailto:hi@logicart.dev"), true);
  assert.equal(isSafeUrl("/embed-snippet.html"), true);
  assert.equal(isSafeUrl("#section"), true);

  assert.equal(isSafeUrl("javascript:alert(1)"), false);
  assert.equal(isSafeUrl("data:text/html,<script>alert(1)</script>"), false);
  assert.equal(isSafeUrl("//evil.example/x"), false);
  assert.equal(isSafeUrl(""), false);
});

test("parseInline handles bold, italic, code, safe links, and neutralizes unsafe links", () => {
  const nodes = parseInline(
    "مرحباً **عالم** و*نور* و`code` و[موقع](https://logicart.dev) و[خطر](javascript:alert(1))"
  );
  assert.equal(nodes.some((n) => n.type === "strong"), true);
  assert.equal(nodes.some((n) => n.type === "em"), true);
  assert.equal(nodes.some((n) => n.type === "code" && n.text === "code"), true);
  assert.equal(
    nodes.some((n) => n.type === "link" && n.href === "https://logicart.dev"),
    true
  );
  // Unsafe link downgraded to plain text node
  assert.equal(
    nodes.some((n) => n.type === "link" && n.href.includes("javascript")),
    false
  );
  assert.equal(
    nodes.some((n) => n.type === "text" && n.text === "خطر"),
    true
  );
});

test("parseMarkdown parses headings, fenced code blocks, lists, blockquotes, and paragraphs", () => {
  const md = [
    "# Title",
    "",
    "Paragraph line 1",
    "Paragraph line 2",
    "",
    "```ts",
    "const x = 1;",
    "console.log(x);",
    "```",
    "",
    "> Quote line",
    "",
    "- Item A",
    "- Item B",
    "",
    "1. First",
    "2. Second",
  ].join("\n");

  const blocks = parseMarkdown(md);
  assert.equal(blocks[0].type, "heading");
  assert.equal(blocks[1].type, "paragraph");
  assert.equal(blocks[2].type, "codeblock");
  if (blocks[2].type === "codeblock") {
    assert.equal(blocks[2].lang, "ts");
    assert.equal(blocks[2].code, "const x = 1;\nconsole.log(x);");
  }
  assert.equal(blocks[3].type, "blockquote");
  assert.equal(blocks[4].type, "list");
  if (blocks[4].type === "list") {
    assert.equal(blocks[4].ordered, false);
    assert.equal(blocks[4].items.length, 2);
  }
  assert.equal(blocks[5].type, "list");
  if (blocks[5].type === "list") {
    assert.equal(blocks[5].ordered, true);
    assert.equal(blocks[5].items.length, 2);
  }
});
