/** Shapes a thread's flat list of replies into the tree the post page shows. */

export type ReplyLike = { id: string; replyTo: { postId: string } | null };

export type ReplyNode<T extends ReplyLike> = { post: T; children: ReplyNode<T>[] };

/**
 * Builds the replies under `parentId` (the thread's root or one of its replies), keeping
 * the given oldest-first order. A reply whose parent is not in the list, because that
 * post was hidden or deleted, hangs from the root, so nothing visible goes missing.
 */
export function buildReplyTree<T extends ReplyLike>(
  rootId: string,
  replies: readonly T[],
  parentId: string = rootId,
): ReplyNode<T>[] {
  const nodes = new Map<string, ReplyNode<T>>(
    replies.map((reply) => [reply.id, { post: reply, children: [] }]),
  );
  const top: ReplyNode<T>[] = [];
  for (const reply of replies) {
    const parent = reply.replyTo?.postId;
    const holder = parent && parent !== reply.id ? nodes.get(parent) : undefined;
    if (holder) holder.children.push(nodes.get(reply.id)!);
    else top.push(nodes.get(reply.id)!);
  }
  if (parentId === rootId) return top;
  return nodes.get(parentId)?.children ?? [];
}

/** Every reply below these nodes, at any depth. */
export function countReplies<T extends ReplyLike>(nodes: readonly ReplyNode<T>[]): number {
  return nodes.reduce((sum, node) => sum + 1 + countReplies(node.children), 0);
}

/** The posts above `id` in the thread, oldest first, without the root itself. */
export function ancestorsOf<T extends ReplyLike>(id: string, replies: readonly T[]): T[] {
  const byId = new Map(replies.map((reply) => [reply.id, reply]));
  const chain: T[] = [];
  const seen = new Set<string>([id]);
  let next = byId.get(id)?.replyTo?.postId;
  while (next && byId.has(next) && !seen.has(next)) {
    seen.add(next);
    const post = byId.get(next)!;
    chain.unshift(post);
    next = post.replyTo?.postId;
  }
  return chain;
}
