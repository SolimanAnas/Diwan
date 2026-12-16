import { describe, expect, it } from 'vitest';
import { ancestorsOf, buildReplyTree, countReplies } from './reply-tree';

const reply = (id: string, parent: string) => ({ id, replyTo: { postId: parent } });

const replies = [
  reply('a', 'root'),
  reply('b', 'root'),
  reply('a1', 'a'),
  reply('a1x', 'a1'),
  reply('a2', 'a'),
  reply('orphan', 'gone'),
];

const ids = (nodes: ReturnType<typeof buildReplyTree<(typeof replies)[number]>>): unknown =>
  nodes.map((node) => (node.children.length ? [node.post.id, ids(node.children)] : node.post.id));

describe('buildReplyTree', () => {
  it('nests replies under their parents in the order they were written', () => {
    expect(ids(buildReplyTree('root', replies))).toEqual([
      ['a', [['a1', ['a1x']], 'a2']],
      'b',
      'orphan',
    ]);
  });

  it('returns the replies below one reply of the thread', () => {
    expect(ids(buildReplyTree('root', replies, 'a'))).toEqual([['a1', ['a1x']], 'a2']);
    expect(buildReplyTree('root', replies, 'b')).toEqual([]);
  });

  it('counts replies at every depth', () => {
    expect(countReplies(buildReplyTree('root', replies))).toBe(6);
    expect(countReplies(buildReplyTree('root', replies, 'a'))).toBe(3);
  });
});

describe('ancestorsOf', () => {
  it('lists the replies above a reply, oldest first, without the root', () => {
    expect(ancestorsOf('a1x', replies).map((post) => post.id)).toEqual(['a', 'a1']);
    expect(ancestorsOf('a', replies)).toEqual([]);
  });

  it('stops at a parent it cannot see and survives a loop', () => {
    expect(ancestorsOf('orphan', replies)).toEqual([]);
    const loop = [reply('x', 'y'), reply('y', 'x')];
    expect(ancestorsOf('x', loop).map((post) => post.id)).toEqual(['y']);
  });
});
