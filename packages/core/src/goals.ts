import type { GoalInput, PeriodStats } from '@aquaecho/schema';

/** Progress is always derived from totals, never stored, so it cannot drift. */
export function goalProgress(goal: GoalInput, stats: PeriodStats | null) {
  const value = stats?.[goal.metric] ?? 0;
  return { value, fraction: Math.min(1, value / goal.target), met: value >= goal.target };
}
