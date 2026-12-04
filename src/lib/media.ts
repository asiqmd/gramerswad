/**
 * Image storage on the local disk (a Docker volume in production), served by /media/[...path].
 * Every upload is re-encoded with sharp: strips metadata, caps the size, stores WebP.
 */
import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";

export function uploadRoot() {
  return path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR || "./uploads");
}

const SAFE = /^[a-z0-9][a-z0-9-]{0,60}$/;

export async function saveImage(
  input: Buffer | string,
  folder: "products" | "banners" | "categories" | "brands" | "landing",
  opts: { name?: string; maxWidth?: number; quality?: number } = {},
): Promise<string> {
  const base = opts.name && SAFE.test(opts.name) ? opts.name : crypto.randomBytes(8).toString("hex");
  const file = `${base}-${crypto.randomBytes(3).toString("hex")}.webp`;
  const dir = path.join(/*turbopackIgnore: true*/ uploadRoot(), folder);
  await mkdir(dir, { recursive: true });
  const out = await sharp(typeof input === "string" ? Buffer.from(input) : input, { failOn: "error" })
    .rotate()
    .resize({ width: opts.maxWidth ?? 1600, withoutEnlargement: true })
    .webp({ quality: opts.quality ?? 82 })
    .toBuffer();
  await writeFile(path.join(/*turbopackIgnore: true*/ dir, file), out);
  return `/media/${folder}/${file}`;
}

export async function deleteImage(url: string) {
  if (!url.startsWith("/media/")) return;
  const rel = url.slice("/media/".length);
  const full = path.resolve(/*turbopackIgnore: true*/ uploadRoot(), rel);
  if (!full.startsWith(uploadRoot() + path.sep)) return;
  try {
    await unlink(full);
  } catch {}
}
