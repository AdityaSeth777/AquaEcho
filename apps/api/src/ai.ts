import type { Env } from './env';

const numbers = (s: string): string[] => s.match(/\d+(?:\.\d+)?/g) ?? [];

/** Rejects any wording that contains a number the facts did not. */
export const isGrounded = (summary: string, facts: string[]) => {
  const known = new Set(numbers(facts.join(' ')));
  return numbers(summary).every((n) => known.has(n));
};

/** Only the calculated facts are sent: no name, account id, date or heart rate. null means "show the facts". */
export async function wordInsights(env: Env, facts: string[]): Promise<string | null> {
  if (!env.AI || !env.AI_MODEL) return null;
  try {
    const out = (await env.AI.run(env.AI_MODEL, {
      max_tokens: 160,
      messages: [
        {
          role: 'system',
          content:
            'Rewrite these swimming facts as two or three short, friendly sentences for a swimmer using a screen reader. Use only the facts given. Do not add numbers, causes, medical advice or safety advice. Plain text only.',
        },
        { role: 'user', content: facts.join('\n') },
      ],
    })) as { response?: unknown };
    const text = typeof out.response === 'string' ? out.response.trim() : '';
    return text && text.length <= 800 && isGrounded(text, facts) ? text : null;
  } catch (e) {
    console.error('AI wording failed', e instanceof Error ? e.message : e);
    return null;
  }
}
