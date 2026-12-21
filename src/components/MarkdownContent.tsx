import { useState, type ReactNode } from "react";
import type { UiCopy } from "../i18n";
import { parseMarkdown, type BlockNode, type InlineNode } from "../utils/markdown";

interface CodeBlockProps {
  lang: string;
  code: string;
  copy: UiCopy;
}

function CodeBlock({ lang, code, copy }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures in restricted iframes
    }
  };

  return (
    <div className="md-codeblock" dir="ltr">
      <div className="md-codeblock-bar">
        <span className="md-codeblock-lang">{lang || "text"}</span>
        <button type="button" className="md-copy-btn" onClick={handleCopy}>
          {copied ? copy.copied : copy.copyCode}
        </button>
      </div>
      <pre className="md-pre">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderInlineNodes(nodes: InlineNode[], keyPrefix: string): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    switch (node.type) {
      case "text":
        return <span key={key}>{node.text}</span>;
      case "strong":
        return <strong key={key}>{renderInlineNodes(node.children, key)}</strong>;
      case "em":
        return <em key={key}>{renderInlineNodes(node.children, key)}</em>;
      case "code":
        return (
          <code key={key} className="md-inline-code" dir="ltr">
            {node.text}
          </code>
        );
      case "link":
        return (
          <a
            key={key}
            className="md-link"
            href={node.href}
            target="_blank"
            rel="noopener noreferrer"
          >
            {renderInlineNodes(node.children, key)}
          </a>
        );
    }
  });
}

function renderBlock(block: BlockNode, index: number, copy: UiCopy): ReactNode {
  const key = `b-${index}`;
  switch (block.type) {
    case "heading": {
      const Tag = `h${block.level}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
      return (
        <Tag key={key} className={`md-heading md-h${block.level}`}>
          {renderInlineNodes(block.children, key)}
        </Tag>
      );
    }
    case "paragraph":
      return (
        <p key={key} className="md-paragraph">
          {renderInlineNodes(block.children, key)}
        </p>
      );
    case "codeblock":
      return <CodeBlock key={key} lang={block.lang} code={block.code} copy={copy} />;
    case "blockquote":
      return (
        <blockquote key={key} className="md-blockquote">
          {block.lines.map((line, li) => (
            <p key={`${key}-q-${li}`} className="md-quote-line">
              {renderInlineNodes(line, `${key}-q-${li}`)}
            </p>
          ))}
        </blockquote>
      );
    case "list": {
      const ListTag = block.ordered ? "ol" : "ul";
      return (
        <ListTag key={key} className={block.ordered ? "md-ol" : "md-ul"}>
          {block.items.map((item, li) => (
            <li key={`${key}-li-${li}`} className="md-li">
              {renderInlineNodes(item, `${key}-li-${li}`)}
            </li>
          ))}
        </ListTag>
      );
    }
  }
}

interface MarkdownContentProps {
  content: string;
  copy: UiCopy;
}

export function MarkdownContent({ content, copy }: MarkdownContentProps) {
  const blocks = parseMarkdown(content);
  return (
    <div className="md-content" dir="auto">
      {blocks.map((block, index) => renderBlock(block, index, copy))}
    </div>
  );
}
