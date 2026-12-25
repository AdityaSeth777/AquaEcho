import type { ApiErrorCode } from '@aquaecho/schema';

const STATUS = {
  unauthenticated: 401, forbidden: 403, minors_unavailable: 403, not_found: 404,
  conflict: 409, gone: 410, invalid: 422, rate_limited: 429, internal: 500,
} as const satisfies Record<ApiErrorCode, number>;

export class ApiFailure extends Error {
  readonly status: (typeof STATUS)[ApiErrorCode];
  constructor(readonly code: ApiErrorCode, message: string) {
    super(message);
    this.status = STATUS[code];
  }
}
