// Pure helpers for file screens. No runtime imports, so tests can load it.

/** What the file picker offers; the same types /api/uploads accepts (see UPLOAD_MIME_TYPES in lib/storage). */
export const UPLOAD_ACCEPT = [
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
  ".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.docx,.xlsx,.mp3,.m4a,.webm,.wav",
].join(",");

export type FileKind = "pdf" | "image" | "word" | "excel" | "text" | "audio" | "other";

export function fileKind(mime: string | null | undefined): FileKind {
  const m = (mime ?? "").toLowerCase();
  if (m === "application/pdf") return "pdf";
  if (m.startsWith("image/")) return "image";
  if (m.startsWith("audio/")) return "audio";
  if (m.includes("wordprocessingml") || m === "application/msword") return "word";
  if (m.includes("spreadsheetml") || m === "application/vnd.ms-excel") return "excel";
  if (m.startsWith("text/")) return "text";
  return "other";
}

/** 1536 -> "1.5 KB". Uses the given number formatter for the digits. */
export function formatBytes(bytes: number, format: (n: number) => string = (n) => String(n)): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${format(bytes)} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${format(Math.round(value * 10) / 10)} ${units[unit]}`;
}
