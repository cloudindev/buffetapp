// Not "server-only" so the seed script (tsx) can reuse it; never import from client code.
import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { encode } from "blurhash";
import { randomBytes } from "node:crypto";

/**
 * Object storage: S3-compatible (OVH / MinIO / Supabase Storage S3) when S3_ENDPOINT is set,
 * otherwise local disk under ./uploads served by /api/uploads/* (see docs/DECISIONS.md #9).
 */
const s3 =
  process.env.S3_ENDPOINT && process.env.S3_ACCESS_KEY
    ? new S3Client({
        endpoint: process.env.S3_ENDPOINT,
        region: process.env.S3_REGION ?? "eu-west-1",
        forcePathStyle: true,
        credentials: { accessKeyId: process.env.S3_ACCESS_KEY!, secretAccessKey: process.env.S3_SECRET_KEY! },
      })
    : null;

export const LOCAL_UPLOAD_DIR = path.resolve(process.cwd(), "uploads");

export async function putObject(key: string, body: Buffer, contentType: string): Promise<string> {
  if (s3) {
    await s3.send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET!, Key: key, Body: body, ContentType: contentType, CacheControl: "public, max-age=31536000, immutable" }));
    const base = (process.env.S3_PUBLIC_URL ?? `${process.env.S3_ENDPOINT}/${process.env.S3_BUCKET}`).replace(/\/$/, "");
    return `${base}/${key}`;
  }
  const file = path.join(LOCAL_UPLOAD_DIR, key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, body);
  return `/api/uploads/${key}`;
}

export async function deleteObject(url: string) {
  try {
    if (s3) {
      const base = (process.env.S3_PUBLIC_URL ?? "").replace(/\/$/, "");
      const key = base && url.startsWith(base) ? url.slice(base.length + 1) : null;
      if (key) await s3.send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET!, Key: key }));
    } else if (url.startsWith("/api/uploads/")) {
      await unlink(path.join(LOCAL_UPLOAD_DIR, url.slice("/api/uploads/".length)));
    }
  } catch {
    /* best effort */
  }
}

export const IMAGE_SIZES = { thumb: 320, card: 640, full: 1280 } as const;
export type ImageSet = { thumb: string; card: string; full: string };

/**
 * Processes an uploaded image: optional crop, then WebP at 3 widths (4:3 aspect for products)
 * and a blurhash placeholder.
 */
export async function processImage(
  input: Buffer,
  opts: { prefix: string; aspect?: number; crop?: { x: number; y: number; width: number; height: number } | null },
): Promise<{ images: ImageSet; blurhash: string }> {
  let base = sharp(input, { failOn: "error" }).rotate();
  const meta = await base.metadata();
  if (!meta.width || !meta.height) throw new Error("Imagen no válida");
  if (opts.crop) {
    const c = opts.crop;
    base = base.extract({
      left: Math.max(0, Math.round(c.x)),
      top: Math.max(0, Math.round(c.y)),
      width: Math.min(meta.width, Math.round(c.width)),
      height: Math.min(meta.height, Math.round(c.height)),
    });
  }
  const buf = await base.toBuffer();
  const id = randomBytes(8).toString("hex");
  const aspect = opts.aspect ?? 4 / 3;
  const out = {} as ImageSet;
  for (const [name, w] of Object.entries(IMAGE_SIZES) as [keyof ImageSet, number][]) {
    const webp = await sharp(buf).resize({ width: w, height: Math.round(w / aspect), fit: "cover", position: "attention" }).webp({ quality: 78 }).toBuffer();
    out[name] = await putObject(`${opts.prefix}/${id}-${name}.webp`, webp, "image/webp");
  }
  const { data, info } = await sharp(buf).resize(32, Math.round(32 / aspect), { fit: "cover" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const blurhash = encode(new Uint8ClampedArray(data), info.width, info.height, 4, 3);
  return { images: out, blurhash };
}
