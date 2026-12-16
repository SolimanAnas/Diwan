import type { PostView } from '@/lib/posts';
import type { ReplyNode } from '@/lib/reply-tree';
import { PostCard } from './post-card';

/** Replies deeper than this line up under the last level, each still naming its parent. */
const MAX_DEPTH = 3;

interface ReplyThreadProps {
  nodes: ReplyNode<PostView>[];
  signedIn: boolean;
  canModerate: boolean;
  depth?: number;
}

function flatten(nodes: ReplyNode<PostView>[]): ReplyNode<PostView>[] {
  return nodes.flatMap((node) => [{ post: node.post, children: [] }, ...flatten(node.children)]);
}

/** A thread of replies, each answer indented under the post it answers. */
export function ReplyThread({ nodes, signedIn, canModerate, depth = 1 }: ReplyThreadProps) {
  return (
    <ol
      className={
        depth === 1
          ? 'divide-y divide-line/70'
          : // A rail on the start side ties the answers to the reply above them.
            'ms-2 border-s-2 border-line/50 ps-1.5 sm:ms-4 sm:ps-3'
      }
      data-testid={depth === 1 ? undefined : 'nested-replies'}
    >
      {nodes.map((node) => {
        const children = depth >= MAX_DEPTH ? flatten(node.children) : node.children;
        return (
          <li key={node.post.id} className={depth === 1 ? 'py-1' : undefined}>
            <PostCard canModerate={canModerate} post={node.post} signedIn={signedIn} />
            {children.length > 0 ? (
              depth >= MAX_DEPTH ? (
                <ol className="divide-y divide-line/50">
                  {children.map((child) => (
                    <li key={child.post.id}>
                      <PostCard canModerate={canModerate} post={child.post} signedIn={signedIn} />
                    </li>
                  ))}
                </ol>
              ) : (
                <ReplyThread
                  nodes={children}
                  signedIn={signedIn}
                  canModerate={canModerate}
                  depth={depth + 1}
                />
              )
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
