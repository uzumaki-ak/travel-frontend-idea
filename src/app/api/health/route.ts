import { connection } from "next/server";
import { connectDb } from "@/server/db/mongodb";
import { ApiError } from "@/server/utils/api-error";
import { apiSuccess } from "@/server/utils/api-response";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/**
 * GET /api/health/ — checks the server is up and MongoDB answers.
 * Open http://localhost:3000/api/health/ in the browser to test the connection.
 */
export const GET = withErrorHandler(async () => {
  await connection(); // run on every request, never prerendered at build time

  try {
    const mongoose = await connectDb();
    const db = mongoose.connection.db;
    if (!db) throw new Error("Mongoose is connected but has no database");
    await db.admin().ping();
    return apiSuccess({ database: "connected" }, "Server is healthy");
  } catch (error) {
    console.error("[health] MongoDB connection failed:", error);
    throw ApiError.serviceUnavailable("Database not connected");
  }
});