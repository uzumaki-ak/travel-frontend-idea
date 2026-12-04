import "server-only";
import mongoose, { type Model, type Mongoose } from "mongoose";
import { serverEnv } from "@/config/server-env";

/**
 * The one MongoDB connection (Mongoose) for the whole app. Repository files
 * call `await connectDb()` before using a model.
 *
 * It connects on first use, so pages that don't need the database still build
 * and load without it. `next dev` reloads this file after each edit, so the
 * connection is kept on `globalThis` to avoid opening a new one every time.
 */
const store = globalThis as typeof globalThis & { __kajaawaMongoose?: Promise<Mongoose> };

export function connectDb(): Promise<Mongoose> {

    if (store.__kajaawaMongoose) return store.__kajaawaMongoose;

    const { MONGODB_URI: uri, MONGODB_DB_NAME: dbName } = serverEnv;
    if (!uri || !dbName) {
        return Promise.reject(new Error("MONGODB_URI and MONGODB_DB_NAME must be set in .env.local in the project root."));
    }

    const connecting = open(uri, dbName);
    store.__kajaawaMongoose = connecting;
    // A failed attempt is forgotten, so the next request can try again.
    connecting.catch(() => {
        if (store.__kajaawaMongoose === connecting) store.__kajaawaMongoose = undefined;
    });
    return connecting;
}

async function open(uri: string, dbName: string): Promise<Mongoose> {

    try {
        return await mongoose.connect(uri, {
        dbName,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5_000,
        bufferCommands: false,
        });
    } catch (err) {
        await mongoose.disconnect().catch(() => {});
        throw err;
    }
}

/**
 * Makes sure a model's indexes exist (for example the unique `submissionId` that stops
 * a form being saved twice). Call it after `connectDb()`, before saving.
 *
 * Mongoose builds indexes once, when the model is first loaded, and never tries again.
 * If the database was down at that moment, the indexes were missing until a restart.
 * This builds them once per server start and tries again on the next request if that
 * fails. A failure is logged but does not stop the save: losing a customer's form
 * would be worse than a rare duplicate.
 */
const indexed = new Map<string, Promise<void>>();

export function ensureIndexes(model: Pick<Model<unknown>, "modelName" | "createIndexes">): Promise<void> {
    const known = indexed.get(model.modelName);
    if (known) return known;

    const building = model.createIndexes().then(
        () => undefined,
        (err: unknown) => {
            indexed.delete(model.modelName);
            console.error(`[db] Could not build indexes for ${model.modelName}; will try again:`, err);
        },
    );
    indexed.set(model.modelName, building);
    return building;
}
