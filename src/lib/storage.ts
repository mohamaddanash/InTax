import type { AdminClient } from "@/lib/supabase/admin";
import { ApiError, badRequest } from "@/lib/api/validation";

/** Private buckets (see supabase/migrations). Only the server touches them, with the service role. */
export const UPLOADS_BUCKET = process.env.SUPABASE_UPLOADS_BUCKET || "uploads";
export const DOCUMENTS_BUCKET = process.env.SUPABASE_DOCUMENTS_BUCKET || "documents";

export const UPLOAD_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
  "text/csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "audio/mpeg",
  "audio/mp4",
  "audio/webm",
  "audio/wav",
] as const;

export function maxUploadBytes(): number {
  const mb = Number(process.env.MAX_UPLOAD_MB ?? 10);
  return (Number.isFinite(mb) && mb > 0 ? mb : 10) * 1024 * 1024;
}

export function uploadTtlMs(): number {
  const hours = Number(process.env.UPLOAD_TTL_HOURS ?? 24 * 7);
  return (Number.isFinite(hours) && hours > 0 ? hours : 24 * 7) * 3600 * 1000;
}

/** Keeps letters, digits, dots, dashes and underscores. */
export function safeFileName(name: string): string {
  const cleaned = name.normalize("NFKD").replace(/[^\w.-]+/g, "_").replace(/_+/g, "_");
  return cleaned.slice(-120) || "file";
}

/** Reads the `file` field from a multipart request. */
export async function readFileField(req: Request, field = "file"): Promise<{ file: File; form: FormData }> {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw badRequest("Send the file as multipart/form-data.");
  }
  const file = form.get(field);
  if (!file || typeof file === "string") throw badRequest(`Attach a file in the "${field}" field.`);
  return { file, form };
}

export async function putObject(admin: AdminClient, bucket: string, path: string, file: File) {
  const { error } = await admin.storage.from(bucket).upload(path, file, {
    contentType: file.type || "application/octet-stream",
    upsert: false,
  });
  if (error) {
    console.error("[storage] upload failed", error);
    throw new ApiError(
      500,
      "storage_error",
      `Storing the file failed. Check that the "${bucket}" storage bucket exists.`,
    );
  }
}

export async function signedUrl(admin: AdminClient, bucket: string, path: string, seconds = 600) {
  const { data, error } = await admin.storage.from(bucket).createSignedUrl(path, seconds);
  if (error || !data) return null;
  return data.signedUrl;
}

export async function removeObjects(admin: AdminClient, bucket: string, paths: string[]) {
  if (paths.length === 0) return;
  const { error } = await admin.storage.from(bucket).remove(paths);
  if (error) console.error("[storage] remove failed", error);
}
