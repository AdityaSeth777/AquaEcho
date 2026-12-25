import { GoalInput, Id, type Goal } from '@aquaecho/schema';
import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { ApiFailure } from '../errors';
import { parse } from '../validate';

const MAX_GOALS = 10;

export const goals = new Hono<AppEnv>()
  .put('/:id', async (c) => {
    const id = Id.safeParse(c.req.param('id'));
    if (!id.success) throw new ApiFailure('invalid', 'Invalid goal id.');
    const input = await parse(c, GoalInput);
    const { store, now } = c.var.services;
    const base = `users/${c.var.user.uid}`;
    const path = `${base}/goals/${id.data}`;
    const current = await store.list(`${base}/goals`, MAX_GOALS + 1);
    if (current.length >= MAX_GOALS && !current.some((g) => g.id === id.data)) {
      throw new ApiFailure('conflict', `You can have up to ${MAX_GOALS} goals.`);
    }
    const goal = await store.transaction(async (tx) => {
      const [profile, existing] = await tx.getAll([base, path]);
      if (!profile) throw new ApiFailure('not_found', 'Finish setting up your profile.');
      const next: Goal = { ...input, id: id.data, createdAt: (existing as Goal | null)?.createdAt ?? now().toISOString() };
      tx.set(path, next);
      return next;
    });
    return c.json(goal);
  })
  .delete('/:id', async (c) => {
    const id = Id.safeParse(c.req.param('id'));
    if (!id.success) throw new ApiFailure('invalid', 'Invalid goal id.');
    await c.var.services.store.deleteMany([`users/${c.var.user.uid}/goals/${id.data}`]);
    return c.body(null, 204);
  });
