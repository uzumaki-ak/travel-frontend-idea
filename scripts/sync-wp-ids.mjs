#!/usr/bin/env node
/**
 * Writes src/content/wp-ids.json: WordPress post ID → page path, for every public
 * page, post, tour, cab page and place on the live site. WordPress shortlinks
 * (/?p=37, /?page_id=37) 301 to these paths; src/proxy.ts keeps that working.
 */
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = "https://www.kajaawa.com";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ids = {};
for (const type of ["pages", "posts", "tours", "cab", "places"]) {
  for (let page = 1; ; page++) {
    const res = await fetch(`${SITE}/wp-json/wp/v2/${type}?per_page=100&page=${page}&_fields=id,link`, { headers: { "user-agent": "Mozilla/5.0 (compatible; site-snapshot/1.0)" } });
    if (!res.ok) break;
    const items = await res.json();
    for (const item of items) ids[item.id] = new URL(item.link).pathname;
    if (items.length < 100) break;
  }
}
await writeFile(path.join(ROOT, "src/content/wp-ids.json"), `${JSON.stringify(ids, null, 1)}\n`);
console.log(`wp ids: ${Object.keys(ids).length}`);
