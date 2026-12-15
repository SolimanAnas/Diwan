import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import { parseBlocks, type Block, type Inline } from '@/lib/rich-text';

function renderInline(nodes: Inline[]): ReactNode {
  return nodes.map((node, index) => {
    if (node.type === 'text') return <Fragment key={index}>{node.text}</Fragment>;
    if (node.type === 'mention') {
      return (
        <Link
          key={index}
          href={`/u/${node.handle}`}
          dir="ltr"
          className="font-medium text-rubric hover:underline"
        >
          @{node.handle}
        </Link>
      );
    }
    if (node.type === 'bold') return <strong key={index}>{renderInline(node.children)}</strong>;
    if (node.type === 'italic') return <em key={index}>{renderInline(node.children)}</em>;
    return <s key={index}>{renderInline(node.children)}</s>;
  });
}

function renderBlock(block: Block, index: number): ReactNode {
  switch (block.type) {
    case 'heading':
      return (
        <p key={index} className="font-verse text-xl font-bold leading-snug text-ink">
          {renderInline(block.children)}
        </p>
      );
    case 'quote':
      return (
        <blockquote key={index} className="border-s-2 border-gilt/70 ps-3 text-ink-soft">
          {block.lines.map((line, lineIndex) => (
            <p key={lineIndex}>{renderInline(line)}</p>
          ))}
        </blockquote>
      );
    case 'bullets':
      return (
        <ul key={index} className="list-disc space-y-0.5 ps-6 marker:text-gilt">
          {block.items.map((item, itemIndex) => (
            <li key={itemIndex}>{renderInline(item)}</li>
          ))}
        </ul>
      );
    case 'numbers':
      return (
        <ol key={index} className="list-decimal space-y-0.5 ps-6 marker:text-gilt">
          {block.items.map((item, itemIndex) => (
            <li key={itemIndex}>{renderInline(item)}</li>
          ))}
        </ol>
      );
    default:
      return (
        <p key={index} className="whitespace-pre-line">
          {renderInline(block.children)}
        </p>
      );
  }
}

/** Post text with the allowed formatting (see `lib/rich-text`), rendered without any raw HTML. */
export function RichText({ text, className = '' }: { text: string; className?: string }) {
  return <div className={`space-y-2 ${className}`}>{parseBlocks(text).map(renderBlock)}</div>;
}
