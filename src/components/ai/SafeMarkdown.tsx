'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

function isSafeInternalHref(href: string): boolean {
  const trimmed = href.trim();
  if (!trimmed.startsWith('/')) return false;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return false;
  return true;
}

const INLINE_TOKEN_RE = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*|\[[^\]]+\]\([^)]+\))/g;

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let matchIndex = 0;

  INLINE_TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = INLINE_TOKEN_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${matchIndex++}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="px-1 py-0.5 rounded bg-surface-subtle font-mono text-[12px] text-on-surface"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-on-surface">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith('[')) {
      const split = token.indexOf('](');
      const label = token.slice(1, split);
      const rawHref = token.slice(split + 2, -1);
      // Reject image embeds (![...](...)) and any non-internal URL (javascript:, data:, https://, etc.).
      const precededByBang = match.index > 0 && text[match.index - 1] === '!';
      if (!precededByBang && isSafeInternalHref(rawHref)) {
        nodes.push(
          <Link
            key={key}
            href={rawHref.trim()}
            className="text-primary underline underline-offset-2 hover:opacity-80"
          >
            {label}
          </Link>
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

/**
 * Safe subset Markdown renderer:
 * - Zero raw HTML, zero dangerouslySetInnerHTML, zero images.
 * - Links allowed only for internal app routes starting with `/`.
 */
export function SafeMarkdown({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trimStart().startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trimStart().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1; // skip closing fence
      blocks.push(
        <pre
          key={`code-${i}`}
          className="p-2.5 rounded border border-border bg-surface-subtle overflow-x-auto font-mono text-[12px] text-on-surface whitespace-pre-wrap break-words"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Heading (#, ##, ###)
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const cls =
        level === 1
          ? 'font-title text-title-sm text-on-surface font-semibold'
          : 'font-label text-label-md text-on-surface font-semibold';
      blocks.push(
        <p key={`h-${i}`} className={cls}>
          {renderInline(headingMatch[2], `h-${i}`)}
        </p>
      );
      i += 1;
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(line.trimStart())) {
      const items: ReactNode[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trimStart())) {
        const text = lines[i].trimStart().replace(/^[-*]\s+/, '');
        items.push(<li key={`ul-${i}`}>{renderInline(text, `ul-${i}`)}</li>);
        i += 1;
      }
      blocks.push(
        <ul key={`ulwrap-${i}`} className="list-disc pl-5 space-y-1">
          {items}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(line.trimStart())) {
      const items: ReactNode[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trimStart())) {
        const text = lines[i].trimStart().replace(/^\d+\.\s+/, '');
        items.push(<li key={`ol-${i}`}>{renderInline(text, `ol-${i}`)}</li>);
        i += 1;
      }
      blocks.push(
        <ol key={`olwrap-${i}`} className="list-decimal pl-5 space-y-1">
          {items}
        </ol>
      );
      continue;
    }

    // Paragraph (coalesce consecutive non-special lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trimStart().startsWith('```') &&
      !/^(#{1,3})\s+/.test(lines[i]) &&
      !/^[-*]\s+/.test(lines[i].trimStart()) &&
      !/^\d+\.\s+/.test(lines[i].trimStart())
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }
    blocks.push(
      <p key={`p-${i}`} className="whitespace-pre-wrap break-words leading-relaxed">
        {paraLines.map((pl, idx) => (
          <span key={`pl-${i}-${idx}`}>
            {idx > 0 && <br />}
            {renderInline(pl, `pl-${i}-${idx}`)}
          </span>
        ))}
      </p>
    );
  }

  return <div className="space-y-2 text-body-sm text-on-surface">{blocks}</div>;
}
