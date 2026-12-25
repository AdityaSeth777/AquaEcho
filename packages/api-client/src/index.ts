import {
  MINOR_PREFIX, type ApiError, type ApiErrorCode, type CoachLink, type CreateMinor, type CreateProfile, type DeviceKind, type Goal,
  type GoalInput, type Profile, type Session, type SessionInput, type UpdateProfile,
} from '@aquaecho/schema';

export class ApiRequestError extends Error {
  constructor(readonly code: ApiErrorCode | 'offline', message: string, readonly status = 0) { super(message); }
  /** False when sending the same request again can never work. */
  get retryable() { return this.status === 0 || this.status === 401 || this.status === 429 || this.status >= 500; }
}

export type ExportPage = Record<string, unknown> & { sessions: unknown[]; next: string | null };
type Options = { baseUrl: string; getToken: () => Promise<string | null>; fetch?: typeof fetch };

export function createApiClient({ baseUrl, getToken, fetch: send = (...a) => fetch(...a) }: Options) {
  const requestAs = (swimmer: string | null) => async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    const token = await getToken();
    if (!token) throw new ApiRequestError('unauthenticated', 'Sign in to continue.', 401);
    let res: Response;
    try {
      res = await send(`${baseUrl}/v1${path}`, {
        method,
        headers: { authorization: `Bearer ${token}`, ...(swimmer ? { 'x-swimmer': swimmer } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      throw new ApiRequestError('offline', 'You appear to be offline. Check your connection and try again.');
    }
    if (res.status === 204) return undefined as T;
    const data: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      const e = (data as ApiError | null)?.error;
      throw new ApiRequestError(e?.code ?? 'internal', e?.message ?? 'Something went wrong. Try again.', res.status);
    }
    return data as T;
  };
  return {
    ...methods(requestAs(null)),
    /** The same calls, about a child when `uid` is one. For anyone else they are about the signed-in user. */
    forSwimmer: (uid: string) => methods(requestAs(uid.startsWith(MINOR_PREFIX) ? uid : null)),
  };
}

type Request = <T>(method: string, path: string, body?: unknown) => Promise<T>;
function methods(request: Request) {
  const id = encodeURIComponent;
  return {
    createProfile: (p: CreateProfile) => request<Profile>('PUT', '/me', p),
    updateProfile: (p: UpdateProfile) => request<Profile>('PATCH', '/me', p),
    deleteAccount: (appleCode?: string) => request<{ done: boolean; appleRevoked?: boolean }>('DELETE', '/me', appleCode ? { appleCode } : undefined),
    exportPage: (after?: string) => request<ExportPage>('GET', `/me/export${after ? `?after=${id(after)}` : ''}`),
    saveSession: (sid: string, s: SessionInput) => request<{ session: Session; earned: string[] }>('PUT', `/sessions/${id(sid)}`, s),
    deleteSession: (sid: string) => request<void>('DELETE', `/sessions/${id(sid)}`),
    insight: (sid: string) => request<{ facts: string[]; summary: string | null }>('POST', `/sessions/${id(sid)}/insight`),
    saveGoal: (gid: string, g: GoalInput) => request<Goal>('PUT', `/goals/${id(gid)}`, g),
    deleteGoal: (gid: string) => request<void>('DELETE', `/goals/${id(gid)}`),
    invite: () => request<{ code: string; expiresAt: string }>('POST', '/links/invite'),
    acceptInvite: (code: string) => request<CoachLink>('POST', '/links/accept', { code }),
    addChild: (cid: string, c: CreateMinor) => request<Profile>('PUT', `/minors/${id(cid)}`, c),
    removeChild: (uid: string) => request<{ done: boolean }>('DELETE', `/minors/${id(uid)}`),
    pairWatch: (code: string) => request<{ kind: DeviceKind }>('POST', '/devices/approve', { code }),
    /** For a phone app that hands the token to its own watch. */
    watchToken: (kind: DeviceKind) => request<{ token: string }>('POST', '/devices', { kind }),
    unpairWatch: (did: string) => request<void>('DELETE', `/devices/${id(did)}`),
    endLink: (lid: string) => request<void>('DELETE', `/links/${id(lid)}`),
  };
}
export type ApiClient = ReturnType<typeof createApiClient>;
