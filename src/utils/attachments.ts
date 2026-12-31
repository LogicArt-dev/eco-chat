import {
  IMAGE_RECOMPRESS_THRESHOLD_BYTES,
  MAX_IMAGE_BASE64_BYTES,
  MAX_TOTAL_ATTACHMENTS_BYTES,
} from "../config";
import { createId } from "./chat";

export type AttachmentType = "image" | "audio" | "pdf" | "video_frame" | "doc";

export interface ChatAttachment {
  id: string;
  type: AttachmentType;
  name: string;
  mimeType: string;
  sizeBytes: number; // compressed pure base64 length for binary attachments (or text length for doc)
  origSizeBytes?: number;
  dataBase64: string; // pure standard base64 WITHOUT data:...;base64, prefix
  previewUrl?: string; // local UI preview URL only
  textContent?: string; // extracted text for .txt/.md/.json/.csv/.docx
  metaNote?: string; // e.g. video metadata line
  error?: string; // inline per-attachment error blocking send
  faceMatch?: "owner" | "unknown" | null;
  faceChecking?: boolean;
}

export interface GatewayAttachment {
  type: AttachmentType;
  mime: string; // ALWAYS "image/jpeg" for images
  data: string; // pure standard base64 without prefix or URL-safe chars
  filename: string;
}

export interface StoredAttachmentPreview {
  id: string;
  type: AttachmentType;
  name: string;
  mimeType: string;
  sizeBytes: number;
  previewUrl?: string;
}

const IMAGE_MAX_EDGE_PASS1 = 1024;
const IMAGE_QUALITY_PASS1 = 0.7;
const IMAGE_MAX_EDGE_PASS2 = 768;
const IMAGE_QUALITY_PASS2 = 0.6;
const MIN_BASE64_LENGTH = 100;
const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
const MAX_PDF_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 20 * 1024 * 1024;
const VIDEO_FRAME_COUNT = 5;

export const UNSUPPORTED_IMAGE_FORMAT_AR =
  "صيغة الصورة غير مدعومة. حوّلها إلى JPG أولًا.";
export const IMAGE_TOO_LARGE_AFTER_COMPRESS_AR =
  "الصورة كبيرة جدًا بعد الضغط. اختر صورة أصغر.";
export const ATTACHMENTS_OVER_4MB_AR = "المرفقات أكبر من 4MB";
export const INVALID_BASE64_AR =
  "بيانات المرفق غير صالحة للإرسال. احذفه وأعد المحاولة بصورة أو ملف آخر.";

const HEIC_EXT_RE = /\.(heic|heif|avif|raw|cr2|nef|dng)$/i;
const HEIC_MIME_RE = /^image\/(heic|heif|heic-sequence|heif-sequence)$/i;

/**
 * Converts a data URL or base64url string into pure standard base64:
 * - Strips any `data:...;base64,` prefix via split(",")[1]
 * - Removes whitespace/newlines
 * - Converts URL-safe `-`/`_` to `+`/`/` and re-pads with `=`
 */
export function stripDataUrlPrefix(dataUrl: string): string {
  let out = dataUrl;
  while (out.startsWith("data:") && out.includes(",")) {
    out = out.split(",").slice(1).join(",");
  }
  out = out.replace(/\s+/g, "");
  if (out.includes("-") || out.includes("_")) {
    out = out.replace(/-/g, "+").replace(/_/g, "/");
    const remainder = out.length % 4;
    if (remainder > 0) {
      out += "=".repeat(4 - remainder);
    }
  }
  return out;
}

/**
 * Strict validator for pure standard base64:
 * - No `data:` prefix
 * - No URL-safe `-` or `_`
 * - Length >= 100
 * - `atob(pure)` succeeds
 */
export function isValidBase64(data: string): boolean {
  if (!data || data.length < MIN_BASE64_LENGTH) return false;
  if (data.startsWith("data:") || data.includes("-") || data.includes("_")) return false;
  if (!/^[A-Za-z0-9+/=]+$/.test(data)) return false;
  try {
    atob(data);
    return true;
  } catch {
    return false;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatMB(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)}MB`;
}

/**
 * Tracks total attachment payload size by summing all binary attachment pure base64 lengths.
 */
export function calcTotalAttachmentBytes(attachments: readonly ChatAttachment[]): number {
  return attachments.reduce((sum, a) => {
    if (a.type === "doc") return sum;
    const len = a.dataBase64 ? stripDataUrlPrefix(a.dataBase64).length : a.sizeBytes;
    return sum + (Number.isFinite(len) ? len : 0);
  }, 0);
}

export function exceedsTotalAttachmentLimit(attachments: readonly ChatAttachment[]): boolean {
  return calcTotalAttachmentBytes(attachments) > MAX_TOTAL_ATTACHMENTS_BYTES;
}

/**
 * Client-side pre-send validator per attachment.
 * Returns null if valid, or a clear Arabic error message if invalid.
 */
export function validateAttachment(att: ChatAttachment): string | null {
  if (att.error) return att.error;
  if (att.type === "doc") return null;

  const mime = (att.mimeType || "").toLowerCase();
  const isAllowedMime =
    mime.startsWith("image/") ||
    mime.startsWith("audio/") ||
    mime === "application/pdf" ||
    (att.type === "video_frame" && mime === "image/jpeg");

  if (!isAllowedMime) {
    return `نوع المرفق «${att.name}» (${mime || "غير معروف"}) غير مدعوم.`;
  }

  const pure = stripDataUrlPrefix(att.dataBase64);
  if (!isValidBase64(pure)) {
    return INVALID_BASE64_AR;
  }

  if (att.type === "image" && pure.length > MAX_IMAGE_BASE64_BYTES) {
    return IMAGE_TOO_LARGE_AFTER_COMPRESS_AR;
  }

  return null;
}

export function hasInvalidAttachments(attachments: readonly ChatAttachment[]): boolean {
  return attachments.some((a) => validateAttachment(a) !== null);
}

/**
 * Logs per-attachment standard base64 info before POST /chat.
 */
export function logAttachmentSendStats(attachments: readonly ChatAttachment[]): void {
  for (const att of attachments) {
    if (att.type === "doc") continue;
    const pure = stripDataUrlPrefix(att.dataBase64);
    const sizeMB = (pure.length / (1024 * 1024)).toFixed(2);
    if (att.type === "image" || att.type === "video_frame") {
      console.log(`[Image] original=${att.name} newMime=image/jpeg finalMB=${sizeMB}`);
    } else {
      console.log("[Attach]", {
        mime: att.mimeType,
        pureLength: pure.length,
        prefixStripped: true,
      });
    }
  }
}

export function sanitizeAttachmentsForGateway(
  attachments: readonly ChatAttachment[]
): GatewayAttachment[] {
  return attachments
    .filter((a) => a.type !== "doc" && Boolean(a.dataBase64) && !a.error)
    .map((a) => {
      const data = stripDataUrlPrefix(a.dataBase64);
      const mime = a.type === "image" || a.type === "video_frame" ? "image/jpeg" : a.mimeType;
      return {
        type: a.type,
        mime,
        data,
        filename: a.name,
      };
    })
    .filter((a) => isValidBase64(a.data));
}

export function toStoredAttachmentPreviews(
  attachments: readonly ChatAttachment[]
): StoredAttachmentPreview[] {
  return attachments.map((a) => ({
    id: a.id,
    type: a.type,
    name: a.name,
    mimeType: a.mimeType,
    sizeBytes: a.sizeBytes,
    previewUrl:
      (a.type === "image" || a.type === "video_frame") && a.previewUrl && a.previewUrl.length < 350_000
        ? a.previewUrl
        : undefined,
  }));
}

export function composeMessageWithAttachments(
  userText: string,
  attachments: readonly ChatAttachment[]
): string {
  const parts: string[] = [];
  if (userText.trim()) parts.push(userText.trim());

  const seenVideoNotes = new Set<string>();
  for (const att of attachments) {
    if (att.type === "doc" && att.textContent) {
      parts.push(`📄 ${att.name}:\n${att.textContent.trim()}`);
    } else if (att.metaNote && !seenVideoNotes.has(att.metaNote)) {
      seenVideoNotes.add(att.metaNote);
      parts.push(att.metaNote);
    }
  }
  return parts.join("\n\n");
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("read_failed"));
    reader.readAsDataURL(file);
  });
}

type DecodedDrawable = {
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  cleanup: () => void;
};

async function decodeImageSource(file: File): Promise<DecodedDrawable> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fall through to HTMLImageElement fallback
    }
  }

  return new Promise((resolve, reject) => {
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      reject(new Error(UNSUPPORTED_IMAGE_FORMAT_AR));
    };
    img.src = objUrl;
  });
}

function renderToJpegDataUrl(
  drawable: DecodedDrawable,
  maxEdge: number,
  quality: number
): string {
  let { width, height } = drawable;
  if (!width || !height) {
    throw new Error(UNSUPPORTED_IMAGE_FORMAT_AR);
  }
  if (width > maxEdge || height > maxEdge) {
    const ratio = Math.min(maxEdge / width, maxEdge / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("canvas_unavailable");
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(drawable.source, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", quality);
}

/**
 * Aggressive client-side compression:
 * - HEIC/HEIF or createImageBitmap failure throws UNSUPPORTED_IMAGE_FORMAT_AR
 * - Pass 1: longest edge <= 1024px, JPEG quality 0.7
 * - Pass 2 (if pure base64 > 1.2MB): longest edge <= 768px, JPEG quality 0.6
 * - Final cap: 1.5MB pure base64 (attaches inline error blocking send)
 */
async function compressImageAggressive(file: File): Promise<{
  dataBase64: string;
  previewUrl: string;
  mimeType: string;
  sizeBytes: number;
  origSizeBytes: number;
  error?: string;
}> {
  if (HEIC_MIME_RE.test(file.type || "") || HEIC_EXT_RE.test(file.name || "")) {
    throw new Error(UNSUPPORTED_IMAGE_FORMAT_AR);
  }

  let drawable: DecodedDrawable;
  try {
    drawable = await decodeImageSource(file);
  } catch {
    throw new Error(UNSUPPORTED_IMAGE_FORMAT_AR);
  }

  try {
    let dataUrl = renderToJpegDataUrl(drawable, IMAGE_MAX_EDGE_PASS1, IMAGE_QUALITY_PASS1);
    let pure = stripDataUrlPrefix(dataUrl);

    if (pure.length > IMAGE_RECOMPRESS_THRESHOLD_BYTES) {
      dataUrl = renderToJpegDataUrl(drawable, IMAGE_MAX_EDGE_PASS2, IMAGE_QUALITY_PASS2);
      pure = stripDataUrlPrefix(dataUrl);
    }

    const tooBig = pure.length > MAX_IMAGE_BASE64_BYTES;
    return {
      dataBase64: pure,
      previewUrl: dataUrl,
      mimeType: "image/jpeg",
      sizeBytes: pure.length,
      origSizeBytes: file.size,
      ...(tooBig ? { error: IMAGE_TOO_LARGE_AFTER_COMPRESS_AR } : {}),
    };
  } finally {
    drawable.cleanup();
  }
}

async function extractVideoFrames(file: File): Promise<ChatAttachment[]> {
  if (file.size > MAX_VIDEO_BYTES) {
    throw new Error(`حجم الفيديو يتجاوز الحد الأقصى (20 MB).`);
  }

  return new Promise((resolve, reject) => {
    const objUrl = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;

    const cleanup = () => {
      video.src = "";
      URL.revokeObjectURL(objUrl);
    };

    video.onerror = () => {
      cleanup();
      reject(new Error("تعذّر قراءة ملف الفيديو على هذا المتصفح."));
    };

    video.onloadedmetadata = async () => {
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
      const w = video.videoWidth || 640;
      const h = video.videoHeight || 360;
      const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
      const metaNote = `🎬 فيديو (${duration.toFixed(1)}s, ${w}x${h}, ${sizeMB}MB)`;

      const maxDim = 768;
      const scale = Math.min(1, maxDim / Math.max(w, h));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        cleanup();
        reject(new Error("Canvas غير مدعوم لاستخراج لقطات الفيديو."));
        return;
      }

      const frames: ChatAttachment[] = [];
      try {
        for (let i = 0; i < VIDEO_FRAME_COUNT; i++) {
          const targetTime = Math.min(
            Math.max(0.05, ((i + 0.5) / VIDEO_FRAME_COUNT) * duration),
            Math.max(0.05, duration - 0.05)
          );
          await new Promise<void>((resSeek) => {
            const onSeeked = () => {
              video.removeEventListener("seeked", onSeeked);
              resSeek();
            };
            video.addEventListener("seeked", onSeeked, { once: true });
            video.currentTime = targetTime;
            window.setTimeout(() => {
              video.removeEventListener("seeked", onSeeked);
              resSeek();
            }, 1500);
          });
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.65);
          const pure = stripDataUrlPrefix(dataUrl);
          frames.push({
            id: createId(),
            type: "video_frame",
            name: `${file.name} #${i + 1}`,
            mimeType: "image/jpeg",
            sizeBytes: pure.length,
            origSizeBytes: Math.round(file.size / VIDEO_FRAME_COUNT),
            dataBase64: pure,
            previewUrl: dataUrl,
            metaNote,
          });
        }
        cleanup();
        resolve(frames);
      } catch (err) {
        cleanup();
        reject(err);
      }
    };

    video.src = objUrl;
  });
}

async function extractDocText(file: File): Promise<string> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".docx")) {
    try {
      const mammothModule = await import("mammoth");
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammothModule.extractRawText({ arrayBuffer });
      return (result.value || "").trim().slice(0, 20000);
    } catch {
      return (await file.text()).trim().slice(0, 20000);
    }
  }
  return (await file.text()).trim().slice(0, 20000);
}

export async function processUploadedFile(file: File): Promise<ChatAttachment[]> {
  const mime = (file.type || "").toLowerCase();
  const lower = file.name.toLowerCase();

  if (HEIC_MIME_RE.test(mime) || HEIC_EXT_RE.test(lower)) {
    throw new Error(UNSUPPORTED_IMAGE_FORMAT_AR);
  }

  // Images
  if (mime.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp)$/i.test(lower)) {
    const compressed = await compressImageAggressive(file);
    return [
      {
        id: createId(),
        type: "image",
        name: file.name,
        mimeType: compressed.mimeType,
        sizeBytes: compressed.sizeBytes,
        origSizeBytes: compressed.origSizeBytes,
        dataBase64: compressed.dataBase64,
        previewUrl: compressed.previewUrl,
        ...(compressed.error ? { error: compressed.error } : {}),
      },
    ];
  }

  // Audio
  if (mime.startsWith("audio/") || /\.(webm|mp3|m4a|wav)$/i.test(lower)) {
    if (file.size > MAX_AUDIO_BYTES) {
      throw new Error(`الملف الصوتي «${file.name}» يتجاوز الحد الأقصى (8 MB).`);
    }
    const dataUrl = await readAsDataUrl(file);
    const pure = stripDataUrlPrefix(dataUrl);
    return [
      {
        id: createId(),
        type: "audio",
        name: file.name,
        mimeType: file.type || "audio/webm",
        sizeBytes: pure.length,
        origSizeBytes: file.size,
        dataBase64: pure,
      },
    ];
  }

  // PDF
  if (mime === "application/pdf" || lower.endsWith(".pdf")) {
    if (file.size > MAX_PDF_BYTES) {
      throw new Error(`ملف PDF «${file.name}» يتجاوز الحد الأقصى (10 MB).`);
    }
    const dataUrl = await readAsDataUrl(file);
    const pure = stripDataUrlPrefix(dataUrl);
    return [
      {
        id: createId(),
        type: "pdf",
        name: file.name,
        mimeType: "application/pdf",
        sizeBytes: pure.length,
        origSizeBytes: file.size,
        dataBase64: pure,
      },
    ];
  }

  // Videos
  if (mime.startsWith("video/") || /\.(mp4|mov|webm)$/i.test(lower)) {
    return extractVideoFrames(file);
  }

  // Documents (.txt/.md/.json/.csv/.docx)
  if (/\.(txt|md|json|csv|docx)$/i.test(lower) || mime.startsWith("text/")) {
    const textContent = await extractDocText(file);
    return [
      {
        id: createId(),
        type: "doc",
        name: file.name,
        mimeType: file.type || "text/plain",
        sizeBytes: textContent.length,
        origSizeBytes: file.size,
        dataBase64: "",
        textContent,
      },
    ];
  }

  throw new Error(`نوع الملف «${file.name}» غير مدعوم حالياً.`);
}

export async function blobToAudioAttachment(blob: Blob, filename = "voice-note.webm"): Promise<ChatAttachment> {
  if (blob.size > MAX_AUDIO_BYTES) {
    throw new Error("التسجيل الصوتي يتجاوز الحد الأقصى (8 MB).");
  }
  const dataUrl = await readAsDataUrl(blob);
  const pure = stripDataUrlPrefix(dataUrl);
  return {
    id: createId(),
    type: "audio",
    name: filename,
    mimeType: blob.type || "audio/webm",
    sizeBytes: pure.length,
    origSizeBytes: blob.size,
    dataBase64: pure,
  };
}
