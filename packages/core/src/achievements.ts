import type { AchievementId, PeriodStats, Session } from '@aquaecho/schema';

type Rule = {
  title: string;
  description: string;
  earned: (allTime: PeriodStats, session: Session) => boolean;
};

export const ACHIEVEMENTS: Record<AchievementId, Rule> = {
  'first-swim': {
    title: 'First swim',
    description: 'Record your first swim',
    earned: (a) => a.sessions >= 1,
  },
  'total-1k': {
    title: 'One kilometre',
    description: 'Swim 1 km in total',
    earned: (a) => a.distanceM >= 1_000,
  },
  'total-10k': {
    title: 'Ten kilometres',
    description: 'Swim 10 km in total',
    earned: (a) => a.distanceM >= 10_000,
  },
  'total-100k': {
    title: 'One hundred kilometres',
    description: 'Swim 100 km in total',
    earned: (a) => a.distanceM >= 100_000,
  },
  'single-1k': {
    title: 'Long haul',
    description: 'Swim 1 km in one session',
    earned: (_, s) => s.distanceM >= 1_000,
  },
  'early-bird': {
    title: 'Early bird',
    description: 'Start 5 swims before 8 am',
    earned: (a) => a.earlySessions >= 5,
  },
  'straight-line': {
    title: 'Straight line',
    description: 'Swim 10 or more lengths with no veering',
    // Every length must have been measured: null veers prove nothing.
    earned: (_, s) =>
      s.lengths.length >= 10 && s.lengths.every((l) => l.veers !== null && l.veers.length === 0),
  },
};

export const newlyEarned = (
  allTime: PeriodStats,
  session: Session,
  already: ReadonlySet<string>,
): AchievementId[] =>
  (Object.keys(ACHIEVEMENTS) as AchievementId[]).filter(
    (id) => !already.has(id) && ACHIEVEMENTS[id].earned(allTime, session),
  );
