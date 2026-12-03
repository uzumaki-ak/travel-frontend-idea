import "server-only";
import type { ApiErrorCode } from "./api-error";

/**
 * The one response shape every API route returns. It matches what the
 * existing forms already read (see EnquiryResponse in enquiry.schema.ts).
 *
 *   success: { ok: true,  message, data? }
 *   failure: { ok: false, error: { code, message, fields? } }
 */

export type ApiSuccessBody<T> = { ok: true; message: string; data?: T };

export type ApiErrorBody = {
  ok: false;
  error: { code: ApiErrorCode; message: string; fields?: Record<string, string> };
};

export type ApiBody<T = unknown> = ApiSuccessBody<T> | ApiErrorBody;

const NO_STORE = { "cache-control": "no-store" };

// 200 OK (or another 2xx) with optional data.
export function apiSuccess<T>(data?: T, message = "Success", status = 200): Response {
  const body: ApiSuccessBody<T> = data === undefined ? { ok: true, message } : { ok: true, message, data };
  return Response.json(body, { status, headers: NO_STORE });
}

// 201 Created — use after inserting a document.
export function apiCreated<T>(data?: T, message = "Created"): Response {
  return apiSuccess(data, message, 201);
}

export function apiFailure(
  status: number,
  code: ApiErrorCode,
  message: string,
  fields?: Record<string, string>,
  retryAfterSec?: number,
): Response {
  const body: ApiErrorBody = { ok: false, error: fields ? { code, message, fields } : { code, message } };
  const headers = retryAfterSec === undefined ? NO_STORE : { ...NO_STORE, "retry-after": String(Math.ceil(retryAfterSec)) };
  return Response.json(body, { status, headers });
}