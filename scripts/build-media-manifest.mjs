#!/usr/bin/env node
/**
 * Writes src/content/media-manifest.json: file name → our public path, for every
 * photo under public/media. src/proxy.ts uses it to send old WordPress image URLs
 * (/wp-content/uploads/…, linked from Google Images and other sites) to the same
 * photo here with a 301. Re-run after any snapshot sync (it also runs before build).
 */
import { readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MEDIA = path.join(ROOT, "public/media");
const files = {};
for (const dir of (await readdir(MEDIA, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
  for (const name of (await readdir(path.join(MEDIA, dir))).sort()) {
    if (/\.(jpe?g|png|webp|gif|avif|svg)$/i.test(name)) files[name] ??= `/media/${dir}/${name}`;
  }
}
await writeFile(path.join(ROOT, "src/content/media-manifest.json"), `${JSON.stringify(files, null, 1)}\n`);
console.log(`media manifest: ${Object.keys(files).length} files`);
