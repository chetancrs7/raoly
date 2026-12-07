import { Fragment, type ReactNode } from 'react';

/**
 * Comment bodies: **bold**, *italic*, `code`, [text](https://…), bare
 * https:// links, and lists (`- ` or `1. ` lines). Everything else is plain
 * text. The output is React elements only (never HTML strings), so nothing
 * in a comment can inject markup; links must be http or https.
 */
export function MarkdownLite({ text }: { text: string }) {
  return <div className="flex flex-col gap-2">{blocks(text)}</div>;
}

type Block =
  | { type: 'p'; lines: string[] }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[]; start: number };

const BULLET = /^\s*[-*]\s+(.*)$/;
const NUMBERED = /^\s*(\d{1,9})[.)]\s+(.*)$/;

function blocks(text: string): ReactNode[] {
  const out: Block[] = [];
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const last = out.at(-1);
    const bullet = BULLET.exec(line);
    const numbered = NUMBERED.exec(line);
    if (bullet) {
      if (last?.type === 'ul') last.items.push(bullet[1]);
      else out.push({ type: 'ul', items: [bullet[1]] });
    } else if (numbered) {
      if (last?.type === 'ol') last.items.push(numbered[2]);
      else out.push({ type: 'ol', items: [numbered[2]], start: Number(numbered[1]) });
    } else if (line.trim() === '') {
      // A blank line ends the paragraph or list.
      if (last && !(last.type === 'p' && last.lines.length === 0))
        out.push({ type: 'p', lines: [] });
    } else if (last?.type === 'p') {
      last.lines.push(line);
    } else {
      out.push({ type: 'p', lines: [line] });
    }
  }

  return out.flatMap((b, i) => {
    switch (b.type) {
      case 'p':
        if (b.lines.length === 0) return [];
        return [
          <p key={i}>
            {b.lines.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {inline(l)}
              </Fragment>
            ))}
          </p>,
        ];
      case 'ul':
        return [
          <ul key={i} className="flex list-disc flex-col gap-1 pl-5 marker:text-ink-faint">
            {b.items.map((item, j) => (
              <li key={j}>{inline(item)}</li>
            ))}
          </ul>,
        ];
      case 'ol':
        return [
          <ol
            key={i}
            start={b.start}
            className="flex list-decimal flex-col gap-1 pl-5 marker:text-ink-faint"
          >
            {b.items.map((item, j) => (
              <li key={j}>{inline(item)}</li>
            ))}
          </ol>,
        ];
    }
  });
}

// One of: `code`, [text](url), **bold**, *italic*, a bare http(s) URL.
const TOKEN =
  /`([^`\n]+)`|\[([^\]\n]+)\]\(([^)\s]+)\)|\*\*([^\n]+?)\*\*|\*([^*\n]+?)\*|(https?:\/\/[^\s<]*[^\s<.,;:!?)\]'"])/;

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let rest = text;
  let key = 0;
  while (rest) {
    const m = TOKEN.exec(rest);
    if (!m) {
      out.push(rest);
      break;
    }
    if (m.index > 0) out.push(rest.slice(0, m.index));
    const whole = m[0];
    // Groups that didn't take part are undefined at runtime.
    const [, code, linkText, linkUrl, bold, italic, bare] = [...m] as (string | undefined)[];
    const k = key++;
    if (code !== undefined) {
      out.push(
        <code key={k} className="rounded-[5px] bg-raised px-1 py-px font-mono text-[0.9em]">
          {code}
        </code>,
      );
    } else if (linkText !== undefined && linkUrl !== undefined) {
      out.push(
        safeHref(linkUrl) ? (
          <ExternalLink key={k} href={linkUrl}>
            {inline(linkText)}
          </ExternalLink>
        ) : (
          whole
        ),
      );
    } else if (bold !== undefined) {
      out.push(
        <strong key={k} className="font-semibold text-ink">
          {inline(bold)}
        </strong>,
      );
    } else if (italic !== undefined) {
      out.push(<em key={k}>{inline(italic)}</em>);
    } else if (bare !== undefined) {
      out.push(
        safeHref(bare) ? (
          <ExternalLink key={k} href={bare}>
            {bare}
          </ExternalLink>
        ) : (
          bare
        ),
      );
    }
    rest = rest.slice(m.index + whole.length);
  }
  return out;
}

/** Only http and https: no javascript:, data: or the like. */
function safeHref(url: string): boolean {
  try {
    const { protocol } = new URL(url);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="text-lilac underline decoration-lilac/40 underline-offset-2 hover:decoration-lilac"
    >
      {children}
    </a>
  );
}
