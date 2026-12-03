import "server-only";
import mongoose from "mongoose";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { ApiError } from "./api-error";
import { apiFailure } from "./api-response";

/**
 * Next.js version of Express's asyncHandler. There is no `next(err)` in
 * Next.js route handlers, so this wrapper catches the error itself and
 * returns the standard error response.
 *
 *   export const GET = withErrorHandler(async (request, { params }) => {
 *     const tour = await getTour((await params).slug); // may throw ApiError.notFound()
 *     return apiSuccess(tour);
 *   });
 */

export function withErrorHandler<Ctx>(
  handler: (request: Request, context: Ctx) => Promise<Response>,
): (request: Request, context: Ctx) => Promise<Response> {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      unstable_rethrow(error); // redirect() and notFound() work by throwing; let Next.js handle them
      return toErrorResponse(error, request);
    }
  };
}

/** Turns any thrown value into the standard error response. */
export function toErrorResponse(error: unknown, request?: Request): Response {
  // 1. Errors we threw on purpose.
  if (error instanceof ApiError) {
    return apiFailure(error.statusCode, error.code, error.message, error.fields, error.retryAfterSec);
  }

  // 2. zod validation (works for both `zod` and `zod/mini` schemas).
  if (error instanceof z.core.$ZodError) {
    return apiFailure(422, "VALIDATION_ERROR", "Please check the highlighted fields.", zodFields(error));
  }

  // 3. Mongoose schema validation, e.g. a required field is missing.
  if (error instanceof mongoose.Error.ValidationError) {
    const fields = Object.fromEntries(Object.entries(error.errors).map(([path, e]) => [path, e.message]));
    return apiFailure(422, "VALIDATION_ERROR", "Please check the highlighted fields.", fields);
  }

  // 4. Invalid ObjectId in a URL, e.g. /api/tours/not-an-id/.
  if (error instanceof mongoose.Error.CastError) {
    return apiFailure(400, "BAD_REQUEST", `Invalid ${error.path}`);
  }

  // 5. Unique index violated (MongoDB duplicate key error).
  if (isDuplicateKeyError(error)) {
    const field = Object.keys(error.keyValue ?? {})[0];
    return apiFailure(409, "CONFLICT", field ? `${field} already exists` : "Already exists");
  }

  // 6. Malformed JSON body from `await request.json()`.
  if (error instanceof SyntaxError) {
    return apiFailure(400, "BAD_REQUEST", "Request body is not valid JSON");
  }

  // Everything below is logged; the details are never sent to the client.
  console.error(`[api] ${request?.method ?? ""} ${request ? new URL(request.url).pathname : ""}`, error);

  // 7. MongoDB cannot be reached.
  if (isDatabaseDown(error)) {
    const down = ApiError.serviceUnavailable();
    return apiFailure(down.statusCode, down.code, down.message);
  }

  // 8. Anything else is a bug.
  return apiFailure(500, "INTERNAL_ERROR", "Something went wrong. Please try again.");
}

function zodFields(error: z.core.$ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_root";
    if (!(key in fields)) fields[key] = issue.message; // first message per field wins
  }
  return fields;
}

export function isDatabaseDown(error: unknown): boolean {
  return (
    error instanceof mongoose.Error.MongooseServerSelectionError ||
    error instanceof mongoose.mongo.MongoServerSelectionError ||
    error instanceof mongoose.mongo.MongoNetworkError ||
    // The Atlas address (mongodb+srv://) could not be looked up.
    (error instanceof Error && ["querySrv", "queryTxt"].includes(String((error as NodeJS.ErrnoException).syscall)))
  );
}

export function isDuplicateKeyError(error: unknown): error is { code: 11000; keyValue?: Record<string, unknown> } {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === 11000;
}
