import { describe, expect, it } from 'vitest';
import {
  assignableGroupRoles,
  canActOnMember,
  canModerateGroup,
  canPinGroupPosts,
  groupRoleLabel,
} from './group-rules';

describe('group roles', () => {
  it('lets the founder, admins and moderators moderate, and only the first two pin', () => {
    expect(
      [null, 'member', 'moderator', 'admin', 'owner'].map((r) => canModerateGroup(r as never)),
    ).toEqual([false, false, true, true, true]);
    expect(
      [null, 'member', 'moderator', 'admin', 'owner'].map((r) => canPinGroupPosts(r as never)),
    ).toEqual([false, false, false, true, true]);
  });

  it('acts only on lower ranks and never on the founder', () => {
    expect(canActOnMember('moderator', 'member')).toBe(true);
    expect(canActOnMember('moderator', 'moderator')).toBe(false);
    expect(canActOnMember('admin', 'moderator')).toBe(true);
    expect(canActOnMember('admin', 'admin')).toBe(false);
    expect(canActOnMember('owner', 'admin')).toBe(true);
    expect(canActOnMember('owner', 'owner')).toBe(false);
    expect(canActOnMember('member', 'member')).toBe(false);
    expect(canActOnMember(null, 'member')).toBe(false);
  });

  it('offers each role only what it may give', () => {
    expect(assignableGroupRoles('owner', 'member')).toEqual(['admin', 'moderator']);
    expect(assignableGroupRoles('owner', 'admin')).toEqual(['moderator', 'member']);
    expect(assignableGroupRoles('admin', 'member')).toEqual(['moderator']);
    expect(assignableGroupRoles('admin', 'moderator')).toEqual(['member']);
    expect(assignableGroupRoles('admin', 'admin')).toEqual([]);
    expect(assignableGroupRoles('moderator', 'member')).toEqual([]);
  });

  it('names roles in the right gender', () => {
    expect(groupRoleLabel('admin')).toBe('مشرف');
    expect(groupRoleLabel('admin', true)).toBe('مشرفة');
    expect(groupRoleLabel('owner', true)).toBe('مؤسّستها');
  });
});
