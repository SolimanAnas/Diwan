/**
 * The small formatting language allowed in posts. Plain text stays plain; these marks add emphasis:
 *
 *   **bold**   *italic*   ~~struck~~
 *   ## heading (also # and ###)
 *   - bullet   (or •)
 *   1. numbered
 *   > quotation
 *   @handle    (a link to that reader; see `lib/mentions`)
 *
 * It is parsed into a tree and rendered as React elements, never as HTML, so nothing a writer types
 * can inject markup.
 */

import { splitMentions } from './mentions';

export type Inline =
  | { type: 'text'; text: string }
  | { type: 'mention'; handle: string }
  | { type: 'bold' | 'italic' | 'strike'; children: Inline[] };

export type Block =
  | { type: 'paragraph'; children: Inline[] }
  | { type: 'heading'; children: Inline[] }
  | { type: 'quote'; lines: Inline[][] }
  | { type: 'bullets' | 'numbers'; items: Inline[][] };

const INLINE_RE = /(\*\*[^*\n]+?\*\*|~~[^~\n]+?~~|\*[^*\s][^*\n]*?\*)/u;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  for (const part of text.split(INLINE_RE)) {
    if (part === '') continue;
    if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) {
      out.push({ type: 'bold', children: parseInline(part.slice(2, -2)) });
    } else if (part.length > 4 && part.startsWith('~~') && part.endsWith('~~')) {
      out.push({ type: 'strike', children: parseInline(part.slice(2, -2)) });
    } else if (part.length > 2 && part.startsWith('*') && part.endsWith('*')) {
      out.push({ type: 'italic', children: parseInline(part.slice(1, -1)) });
    } else {
      out.push(...splitMentions(part));
    }
  }
  return out;
}

const HEADING = /^#{1,3}\s+(.+)$/u;
const QUOTE = /^>\s?(.*)$/u;
const BULLET = /^[-•]\s+(.+)$/u;
const NUMBER = /^\d{1,3}[.)]\s+(.+)$/u;

export function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length > 0) {
      blocks.push({ type: 'paragraph', children: parseInline(paragraph.join('\n')) });
      paragraph = [];
    }
  };
  for (const line of text.replace(/\r\n/gu, '\n').split('\n')) {
    const heading = HEADING.exec(line);
    const quote = QUOTE.exec(line);
    const bullet = BULLET.exec(line);
    const number = NUMBER.exec(line);
    const last = blocks[blocks.length - 1];
    if (heading) {
      flush();
      blocks.push({ type: 'heading', children: parseInline(heading[1] ?? '') });
    } else if (quote) {
      flush();
      const inline = parseInline(quote[1] ?? '');
      if (last?.type === 'quote') last.lines.push(inline);
      else blocks.push({ type: 'quote', lines: [inline] });
    } else if (bullet) {
      flush();
      const inline = parseInline(bullet[1] ?? '');
      if (last?.type === 'bullets') last.items.push(inline);
      else blocks.push({ type: 'bullets', items: [inline] });
    } else if (number) {
      flush();
      const inline = parseInline(number[1] ?? '');
      if (last?.type === 'numbers') last.items.push(inline);
      else blocks.push({ type: 'numbers', items: [inline] });
    } else if (line.trim() === '') {
      flush();
    } else {
      paragraph.push(line);
    }
  }
  flush();
  return blocks;
}

/** The text without its marks, for page descriptions and previews. */
export function stripFormatting(text: string): string {
  return text
    .replace(/^(#{1,3}\s+|>\s?|[-•]\s+|\d{1,3}[.)]\s+)/gmu, '')
    .replace(/\*\*([^*\n]+?)\*\*/gu, '$1')
    .replace(/~~([^~\n]+?)~~/gu, '$1')
    .replace(/\*([^*\s][^*\n]*?)\*/gu, '$1');
}
