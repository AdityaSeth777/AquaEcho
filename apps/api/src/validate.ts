import type { Context } from 'hono';
import type { z } from 'zod';
import { ApiFailure } from './errors';

export async function parse<S extends z.ZodType>(c: Context, schema: S): Promise<z.output<S>> {
  const body: unknown = await c.req.json().catch(() => {
    throw new ApiFailure('invalid', 'The request body is not valid JSON.');
  });
  const result = schema.safeParse(body);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  throw new ApiFailure('invalid', `${issue?.path.join('.') || 'body'}: ${issue?.message ?? 'invalid'}`);
}
