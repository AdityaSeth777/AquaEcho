import { applySession, emptyStats, insightsFor, newlyEarned, periodsFor, toSession } from '@aquaecho/core';
import { Id, SessionInput, type Achievement, type PeriodStats, type Profile, type Session } from '@aquaecho/schema';
import { Hono } from 'hono';
import { wordInsights } from '../ai';
import type { AppEnv } from '../env';
import { ApiFailure } from '../errors';
import { parse } from '../validate';

const paths = (uid: string, id: string) => {
  const base = `users/${uid}`;
  return {
    profile: base,
    session: `${base}/sessions/${id}`,
    tombstone: `${base}/deletedSessions/${id}`,
    achievements: `${base}/meta/achievements`,
    insight: `${base}/insights/${id}`,
    stats: (period: string) => `${base}/stats/${period}`,
  };
};

const sessionId = (raw: string) => {
  const id = Id.safeParse(raw);
  if (!id.success) throw new ApiFailure('invalid', 'Invalid swim id.');
  return id.data.toLowerCase();
};

export const sessions = new Hono<AppEnv>()
  /** Safe to repeat: the device chooses the id and the first upload wins. */
  .put('/:id', async (c) => {
    const id = sessionId(c.req.param('id'));
    const input = await parse(c, SessionInput);
    const now = c.var.services.now().toISOString();
    const p = paths(c.var.user.uid, id);
    const { week, month, all } = periodsFor(input.localDate);
    const periods = [week, month, all];

    const result = await c.var.services.store.transaction(async (tx) => {
      const [profile, existing, tombstone, earnedDoc, ...stats] = await tx.getAll([
        p.profile, p.session, p.tombstone, p.achievements, ...periods.map(p.stats),
      ]);
      if (!profile) throw new ApiFailure('not_found', 'Finish setting up your profile.');
      if (tombstone) throw new ApiFailure('gone', 'This swim was deleted.');
      if (existing) return { session: existing as Session, earned: [] as string[], created: false };

      const session = toSession(id, input, now);
      const next = periods.map((period, i) =>
        applySession((stats[i] as PeriodStats | null) ?? emptyStats(period), session, 1));
      const items = { ...((earnedDoc?.items as Record<string, Achievement> | undefined) ?? {}) };
      const earned = newlyEarned(next[2]!, session, new Set(Object.keys(items)));

      tx.set(p.session, session);
      next.forEach((s) => tx.set(p.stats(s.period), s));
      if (earned.length) {
        for (const a of earned) items[a] = { id: a, earnedAt: now, sessionId: id };
        tx.set(p.achievements, { items });
      }
      return { session, earned: earned as string[], created: true };
    });
    return c.json({ session: result.session, earned: result.earned }, result.created ? 201 : 200);
  })
  .delete('/:id', async (c) => {
    const id = sessionId(c.req.param('id'));
    const p = paths(c.var.user.uid, id);
    await c.var.services.store.transaction(async (tx) => {
      const session = (await tx.getAll([p.session]))[0] as Session | null;
      if (!session) return;
      const { week, month, all } = periodsFor(session.localDate);
      const periods = [week, month, all];
      const stats = await tx.getAll(periods.map(p.stats));
      periods.forEach((period, i) =>
        tx.set(p.stats(period), applySession((stats[i] as PeriodStats | null) ?? emptyStats(period), session, -1)));
      tx.delete(p.session);
      tx.delete(p.insight);
      // Stops an offline device from bringing the swim back on its next sync.
      tx.set(p.tombstone, { deletedAt: c.var.services.now().toISOString() });
    });
    return c.body(null, 204);
  })
  .post('/:id/insight', async (c) => {
    const id = sessionId(c.req.param('id'));
    const p = paths(c.var.user.uid, id);
    const { store } = c.var.services;
    const [profile, session, saved] = await Promise.all([store.get(p.profile), store.get(p.session), store.get(p.insight)]);
    if (!profile || !session) throw new ApiFailure('not_found', 'Swim not found.');
    const { aiInsights, ageBand } = profile as Profile;
    const allowed = aiInsights && ageBand === 'adult';
    if (saved && allowed) return c.json(saved);
    const facts = insightsFor(session as Session).map((f) => f.text);
    const summary = allowed && facts.length ? await wordInsights(c.env, facts) : null;
    const insight = { facts, summary };
    if (summary) await store.transaction(async (tx) => tx.set(p.insight, insight));
    return c.json(insight);
  });
