/**
 * Typed HTTP errors. Every non-2xx response in the API is one of these, so the
 * wire format stays machine-readable and no pg error text can leak to a client.
 */
export type ErrorCode =
  | 'invalid_request'
  | 'invalid_json'
  | 'unauthorized'
  | 'invalid_credentials'
  | 'org_suspended'
  | 'forbidden'
  | 'insufficient_permission'
  | 'not_found'
  | 'conflict'
  | 'locked'
  | 'rate_limited'
  | 'payload_too_large'
  | 'unsupported_media_type'
  | 'internal_error';

export class HttpError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details?: unknown;
  readonly headers?: Record<string, string>;

  constructor(
    status: number,
    code: ErrorCode,
    message: string,
    options: { details?: unknown; headers?: Record<string, string> } = {},
  ) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = options.details;
    this.headers = options.headers;
  }
}

export const badRequest = (message: string, details?: unknown): HttpError =>
  new HttpError(400, 'invalid_request', message, { details });
export const unauthorized = (message = 'authentication required'): HttpError =>
  new HttpError(401, 'unauthorized', message);
export const invalidCredentials = (): HttpError =>
  new HttpError(401, 'invalid_credentials', 'invalid email or password');
export const forbidden = (message: string, code: ErrorCode = 'forbidden'): HttpError =>
  new HttpError(403, code, message);
export const notFound = (message = 'not found'): HttpError => new HttpError(404, 'not_found', message);
export const conflict = (message: string, details?: unknown): HttpError =>
  new HttpError(409, 'conflict', message, { details });
export const internalError = (): HttpError =>
  new HttpError(500, 'internal_error', 'internal error');
