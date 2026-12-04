import "server-only";
import type { Model } from "mongoose";
import { escapeRegex, PAGE_SIZE, type ListQuery, type Paged } from "@/server/utils/list-query";

/**
 * One page of an admin list (enquiries, cab enquiries…): filter by status,
 * search a few text fields, newest first, plus a count per status for the tabs.
 * Callers check permissions first; this only reads.
 */
export async function pagedAdminList<Doc, Item, S extends string>(
  model: Model<Doc>,
  {
    query,
    statuses,
    searchFields,
    toItem,
  }: {
    query: ListQuery<S>;
    statuses: readonly S[];
    /** Fields the search box looks in (case-insensitive "contains"). */
    searchFields: string[];
    toItem: (doc: Doc & { _id: unknown }) => Item;
  },
): Promise<Paged<Item>> {
  const filter: Record<string, unknown> = {};
  if (query.status !== "all") filter.status = query.status;
  if (query.q) {
    const contains = new RegExp(escapeRegex(query.q), "i");
    filter.$or = searchFields.map((field) => ({ [field]: contains }));
  }

  const [docs, total, grouped] = await Promise.all([
    model
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((query.page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
    model.countDocuments(filter),
    model.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
  ]);

  const counts: Record<string, number> = { all: 0 };
  for (const s of statuses) counts[s] = 0;
  for (const g of grouped) {
    counts[g._id] = g.n;
    counts.all += g.n;
  }

  return {
    items: (docs as (Doc & { _id: unknown })[]).map(toItem),
    total,
    page: query.page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    counts,
  };
}
