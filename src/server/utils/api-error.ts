import "server-only"
 
/** Machine-readable error codes. The frontend switches on these, never on message text. */

export type ApiErrorCode =
  | "BAD_REQUEST"
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "SERVICE_UNAVAILABLE"
  | "INTERNAL_ERROR";

/**
 * Throw this anywhere in server code (services, repositories, routes).
 * `withErrorHandler` catches it and turns it into the standard error response.
 *
 *   throw ApiError.notFound("Tour not found");
 *   throw new ApiError(409, "CONFLICT", "This booking already exists");
 */
export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: ApiErrorCode,
    message = "Something went wrong",
    /** Field name → message, for form validation errors. */
    public readonly fields?: Record<string, string>,
    /** Seconds to wait before trying again. Sent as the `Retry-After` header. */
    public readonly retryAfterSec?: number,
  ) {
    super(message);
    this.name = "ApiError";
    // Note: the real stack trace is kept automatically by `super()` — don't overwrite it.
  }

  static badRequest(message = "Bad request") {
    return new ApiError(400, "BAD_REQUEST", message);
  }
  static validation(fields: Record<string, string>, message = "Please check the highlighted fields.") {
    return new ApiError(422, "VALIDATION_ERROR", message, fields);
  }
  static unauthorized(message = "Please sign in") {
    return new ApiError(401, "UNAUTHORIZED", message);
  }
  static forbidden(message = "You don't have access to this") {
    return new ApiError(403, "FORBIDDEN", message);
  }
  static notFound(message = "Not found") {
    return new ApiError(404, "NOT_FOUND", message);
  }
  static conflict(message = "Already exists") {
    return new ApiError(409, "CONFLICT", message);
  }
  static rateLimited(retryAfterSec: number, message = "Too many requests. Please try again later.") {
    return new ApiError(429, "RATE_LIMITED", message, undefined, retryAfterSec);
  }
  static serviceUnavailable(message = "Service is temporarily unavailable. Please try again.") {
    return new ApiError(503, "SERVICE_UNAVAILABLE", message);
  }
}