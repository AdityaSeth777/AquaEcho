import { z } from 'zod';

/** Bump when consent wording changes; users on an older version are asked again. */
export const CONSENT_VERSION = '2026-12';

export const YARD_IN_METRES = 0.9144;

export const Stroke = z.enum(['freestyle', 'backstroke', 'breaststroke', 'butterfly', 'mixed']);
export type Stroke = z.infer<typeof Stroke>;

export const Units = z.enum(['metres', 'yards']);
export type Units = z.infer<typeof Units>;

export const Source = z.enum(['apple-watch', 'wear-os', 'iphone', 'android', 'manual']);
export type Source = z.infer<typeof Source>;

const isoDateTime = z.iso.datetime({ offset: true });
const localDate = z.iso.date();
export const Id = z.uuid();

/** Pool length is stored as the user entered it, so 25 yards never becomes "22.86 m". */
export const Pool = z.object({
  length: z.number().min(10).max(100),
  units: Units,
});
export type Pool = z.infer<typeof Pool>;

export const VeerEvent = z.object({
  /** Seconds from the start of this length. */
  atS: z.number().min(0).max(3600),
  direction: z.enum(['left', 'right']),
  degrees: z.number().min(0).max(180),
});

export const Length = z.object({
  durationS: z.number().positive().max(3600),
  restAfterS: z.number().min(0).max(7200).default(0),
  /** null means "not measured", which is different from zero. */
  strokes: z.number().int().min(0).max(500).nullable(),
  veers: z.array(VeerEvent).max(20).nullable(),
});
export type Length = z.infer<typeof Length>;

/** Slack for rounding when lengths are added up against total time. */
const DURATION_SLACK_S = 5;

export const SessionInput = z
  .object({
    startedAt: isoDateTime,
    /** The swimmer's own calendar date and hour, so weekly totals follow their time zone. */
    localDate,
    localHour: z.number().int().min(0).max(23),
    durationS: z.number().positive().max(43_200),
    pool: Pool,
    stroke: Stroke,
    source: Source,
    appVersion: z.string().min(1).max(32),
    /** null for manual entries, which never ran detection. */
    algorithmVersion: z.string().min(1).max(32).nullable(),
    lengths: z.array(Length).min(1).max(1000),
  })
  .refine(
    (s) =>
      s.lengths.reduce((sum, l) => sum + l.durationS + l.restAfterS, 0) <=
      s.durationS + DURATION_SLACK_S,
    { message: 'Lengths add up to more than the total duration', path: ['lengths'] },
  );
export type SessionInput = z.infer<typeof SessionInput>;

export type Session = SessionInput & {
  id: string;
  distanceM: number;
  createdAt: string;
};

/** Sums only: every field can be reversed exactly when a swim is deleted. */
export type PeriodStats = {
  period: string;
  sessions: number;
  distanceM: number;
  durationS: number;
  lengths: number;
  earlySessions: number;
};

export const AgeBand = z.enum(['adult', '13-17', 'under-13']);
export type AgeBand = z.infer<typeof AgeBand>;

export const CueSettings = z.object({
  vibration: z.boolean(),
  audio: z.boolean(),
  lengthTap: z.boolean(),
  /** Degrees off course before a cue fires. */
  veerThresholdDeg: z.number().min(8).max(45),
});
export type CueSettings = z.infer<typeof CueSettings>;

export const DEFAULT_CUES: CueSettings = {
  vibration: true,
  audio: true,
  lengthTap: false,
  veerThresholdDeg: 15,
};

export const CreateProfile = z.object({
  displayName: z.string().trim().min(1).max(60),
  ageBand: AgeBand,
  units: Units,
  pool: Pool,
  consentVersion: z.literal(CONSENT_VERSION),
  acceptedSafetyNotice: z.literal(true),
});
export type CreateProfile = z.infer<typeof CreateProfile>;

export const UpdateProfile = z
  .object({
    displayName: z.string().trim().min(1).max(60),
    units: Units,
    pool: Pool,
    cues: CueSettings,
    aiInsights: z.boolean(),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
export type UpdateProfile = z.infer<typeof UpdateProfile>;

export type Profile = {
  uid: string;
  displayName: string;
  ageBand: AgeBand;
  units: Units;
  pool: Pool;
  cues: CueSettings;
  aiInsights: boolean;
  consentVersion: string;
  consentAt: string;
  createdAt: string;
  /** Set when a parent or guardian owns this profile. Such swimmers have no sign-in of their own. */
  guardianUid?: string;
};

/** Children have no sign-in of their own. Their ids start with this. */
export const MINOR_PREFIX = 'minor-';

/** A guardian adds a child. There is no other way for an under 18 to have a profile. */
export const CreateMinor = z.object({
  displayName: z.string().trim().min(1).max(60),
  ageBand: z.enum(['13-17', 'under-13']),
  units: Units,
  pool: Pool,
  consentVersion: z.literal(CONSENT_VERSION),
  isGuardian: z.literal(true),
  acceptedSafetyNotice: z.literal(true),
});
export type CreateMinor = z.infer<typeof CreateMinor>;

/** A paired watch. Its token can only read cue settings and upload swims. */
export const DeviceKind = z.enum(['apple-watch', 'wear-os']);
export type DeviceKind = z.infer<typeof DeviceKind>;
export type Device = { id: string; uid: string; ownerUid: string; kind: DeviceKind; createdAt: string };
export const DEVICE_TOKEN_PREFIX = 'aqd_';
/** Sent by an iPhone when the account uses Sign in with Apple. */
export const DeleteAccount = z.object({ appleCode: z.string().min(1).max(1000).optional() });
export const StartPairing = z.object({ kind: DeviceKind });
export const ClaimPairing = z.object({ code: z.string().max(16), secret: z.string().min(32).max(128) });

export const GoalInput = z.object({
  metric: z.enum(['distanceM', 'sessions', 'durationS']),
  period: z.enum(['week', 'month']),
  target: z.number().positive().max(10_000_000),
});
export type GoalInput = z.infer<typeof GoalInput>;
export type Goal = GoalInput & { id: string; createdAt: string };

export const AchievementId = z.enum([
  'first-swim',
  'total-1k',
  'total-10k',
  'total-100k',
  'single-1k',
  'early-bird',
  'straight-line',
]);
export type AchievementId = z.infer<typeof AchievementId>;
export type Achievement = { id: AchievementId; earnedAt: string; sessionId: string };

/** Single-use code a swimmer gives to their coach. */
export type Invite = { code: string; swimmerUid: string; swimmerName: string; expiresAt: string };

/** Stored at links/{swimmerUid}_{coachUid} so security rules can look it up directly. */
export type CoachLink = {
  id: string;
  swimmerUid: string;
  swimmerName: string;
  coachUid: string;
  coachName: string;
  status: 'active' | 'ended';
  createdAt: string;
};
export const linkId = (swimmerUid: string, coachUid: string) => `${swimmerUid}_${coachUid}`;

const Code = z.string().regex(/^[A-HJ-NP-Z2-9]{8}$/, 'Codes are 8 letters and numbers');
export const AcceptLink = z.object({ code: Code });
export const ApprovePairing = AcceptLink;

export type ApiErrorCode =
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'invalid'
  | 'conflict'
  | 'gone'
  | 'minors_unavailable'
  | 'rate_limited'
  | 'internal';
export type ApiError = { error: { code: ApiErrorCode; message: string } };
