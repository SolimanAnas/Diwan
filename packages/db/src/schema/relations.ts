import { relations } from 'drizzle-orm';
import { users } from './auth';
import { eras, meters, poems, poets, sources, verses } from './corpus';
import { profiles } from './identity';

export const usersRelations = relations(users, ({ one }) => ({
  profile: one(profiles, { fields: [users.id], references: [profiles.userId] }),
}));

export const profilesRelations = relations(profiles, ({ one }) => ({
  user: one(users, { fields: [profiles.userId], references: [users.id] }),
}));

export const poetsRelations = relations(poets, ({ one, many }) => ({
  era: one(eras, { fields: [poets.eraSlug], references: [eras.slug] }),
  poems: many(poems),
}));

export const poemsRelations = relations(poems, ({ one, many }) => ({
  poet: one(poets, { fields: [poems.poetId], references: [poets.id] }),
  source: one(sources, { fields: [poems.sourceId], references: [sources.id] }),
  meter: one(meters, { fields: [poems.meterSlug], references: [meters.slug] }),
  verses: many(verses),
}));

export const versesRelations = relations(verses, ({ one }) => ({
  poem: one(poems, { fields: [verses.poemId], references: [poems.id] }),
}));
