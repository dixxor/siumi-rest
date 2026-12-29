import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

type StorageConfig = { url?: string; key?: string; bucket?: string; worker?: boolean };
export class PhotoStorageError extends Error {}
let config: StorageConfig | undefined;
export function setPhotoStorage(value: StorageConfig) { config = value; }
const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const localDirectory = path.resolve(process.cwd(), "public", "photos", "uploads");

export async function savePhoto(data: Buffer, contentType: string) {
  const extension = extensions[contentType];
  if (!extension) throw new Error("Choose a JPEG, PNG or WebP image.");
  const name = `${randomUUID()}.${extension}`;
  const url = (config?.url ?? process.env.SUPABASE_URL)?.replace(/\/+$/, "");
  const key = config?.key ?? process.env.SUPABASE_STORAGE_KEY;
  const bucket = config?.bucket ?? process.env.SUPABASE_PHOTO_BUCKET ?? "hotel-photos";
  if (url && key) {
    const headers: Record<string, string> = { apikey: key, "Content-Type": contentType };
    if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`;
    let result: Response;
    try {
      result = await fetch(`${url}/storage/v1/object/${encodeURIComponent(bucket)}/${name}`, {
        method: "POST", headers, body: Uint8Array.from(data),
      });
    } catch { throw new PhotoStorageError("Could not reach Supabase Storage."); }
    if (!result.ok) {
      const detail = await result.text().catch(() => "");
      if (/bucket.*not found|not found.*bucket/i.test(detail)) throw new PhotoStorageError("The Supabase photo bucket was not found.");
      throw new PhotoStorageError(`Supabase Storage could not save the photo (HTTP ${result.status}).`);
    }
    return `${url}/storage/v1/object/public/${encodeURIComponent(bucket)}/${name}`;
  }
  if (config?.worker || url || key) throw new PhotoStorageError("Supabase photo storage settings are missing from the running server.");
  await mkdir(localDirectory, { recursive: true });
  await writeFile(path.join(localDirectory, name), data);
  return `/api/photos/${name}`;
}

export async function readPhoto(name: string) {
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(name)) return null;
  const contentType = Object.entries(extensions).find(([, ext]) => name.endsWith(`.${ext}`))?.[0];
  if (!contentType || config?.worker) return null;
  try { return { contentType, data: await readFile(path.join(localDirectory, name)) }; }
  catch { return null; }
}
