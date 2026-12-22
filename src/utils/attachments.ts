import { MAX_TOTAL_ATTACHMENTS_BYTES } from "../config";
import { createId } from "./chat";

export type AttachmentType = "image" | "audio" | "pdf" | "video_frame" | "doc";

export interface ChatAttachment {
  id: string;
  type: AttachmentType;
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataBase64: string; // raw base64 WITHOUT data:...;base64, prefix
  previewUrl?: string; // local UI preview URL only
  textContent?: string; // extracted text for .txt/.md/.json/.csv/.docx
  metaNote?: string; // e.g. video metadata line
}

export interface GatewayAttachment {
  type: AttachmentType;
  name: string;
  mimeType: string;
  sizeBytes: number;
  data: string; // raw base64 without prefix
}

export interface StoredAttachmentPreview {
  id: string;
  type: AttachmentType;
  name: string;
  mimeType: string;
  sizeBytes: number;
  previewUrl?: string;
}

const MAX_IMAGE_RAW_COMPRESS_BYTES = 4 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 2048;
const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
const MAX_PDF_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 20 * 1024 * 1024;
const VIDEO_FRAME_COUNT = 5;

export function stripDataUrlPrefix(dataUrl: string): string {
  const idx = dataUrl.indexOf(";base64,");
  if (idx !== -1) {
    return dataUrl.slice(idx + 8);
  }
  const comma = dataUrl.indexOf(",");
  if (dataUrl.startsWith("data:") && comma !== -1) {
    return dataUrl.slice(comma + 1);
  }
  return dataUrl;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function calcTotalAttachmentBytes(attachments: readonly ChatAttachment[]): number {
  return attachments.reduce((sum, a) => sum + (Number.isFinite(a.sizeBytes) ? a.sizeBytes : 0), 0);
}

export function sanitizeAttachmentsForGateway(
  attachments: readonly ChatAttachment[]
): GatewayAttachment[] {
  return attachments
    .filter((a) => a.type !== "doc" && Boolean(a.dataBase64))
    .map((a) => ({
      type: a.type,
      name: a.name,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
      data: stripDataUrlPrefix(a.dataBase64),
    }));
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

function estimateBase64Bytes(base64: string): number {
  return Math.floor((base64.length * 3) / 4);
}

async function compressImageIfNeeded(file: File): Promise<{
  dataBase64: string;
  previewUrl: string;
  mimeType: string;
  sizeBytes: number;
}> {
  if (file.size <= MAX_IMAGE_RAW_COMPRESS_BYTES) {
    const dataUrl = await readAsDataUrl(file);
    return {
      dataBase64: stripDataUrlPrefix(dataUrl),
      previewUrl: dataUrl,
      mimeType: file.type || "image/jpeg",
      sizeBytes: file.size,
    };
  }

  return new Promise((resolve, reject) => {
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
          const ratio = Math.min(MAX_IMAGE_DIMENSION / width, MAX_IMAGE_DIMENSION / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objUrl);
          reject(new Error("canvas_unavailable"));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressedUrl = canvas.toDataURL("image/jpeg", 0.85);
        const rawB64 = stripDataUrlPrefix(compressedUrl);
        URL.revokeObjectURL(objUrl);
        resolve({
          dataBase64: rawB64,
          previewUrl: compressedUrl,
          mimeType: "image/jpeg",
          sizeBytes: estimateBase64Bytes(rawB64),
        });
      } catch (e) {
        URL.revokeObjectURL(objUrl);
        reject(e);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      reject(new Error("image_decode_failed"));
    };
    img.src = objUrl;
  });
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

      const maxDim = 960;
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
          const dataUrl = canvas.toDataURL("image/jpeg", 0.75);
          const rawB64 = stripDataUrlPrefix(dataUrl);
          frames.push({
            id: createId(),
            type: "video_frame",
            name: `${file.name} #${i + 1}`,
            mimeType: "image/jpeg",
            sizeBytes: estimateBase64Bytes(rawB64),
            dataBase64: rawB64,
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

  // Images
  if (mime.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(lower)) {
    const compressed = await compressImageIfNeeded(file);
    return [
      {
        id: createId(),
        type: "image",
        name: file.name,
        mimeType: compressed.mimeType,
        sizeBytes: compressed.sizeBytes,
        dataBase64: compressed.dataBase64,
        previewUrl: compressed.previewUrl,
      },
    ];
  }

  // Audio
  if (mime.startsWith("audio/") || /\.(webm|mp3|m4a|wav)$/i.test(lower)) {
    if (file.size > MAX_AUDIO_BYTES) {
      throw new Error(`الملف الصوتي «${file.name}» يتجاوز الحد الأقصى (8 MB).`);
    }
    const dataUrl = await readAsDataUrl(file);
    return [
      {
        id: createId(),
        type: "audio",
        name: file.name,
        mimeType: file.type || "audio/webm",
        sizeBytes: file.size,
        dataBase64: stripDataUrlPrefix(dataUrl),
      },
    ];
  }

  // PDF
  if (mime === "application/pdf" || lower.endsWith(".pdf")) {
    if (file.size > MAX_PDF_BYTES) {
      throw new Error(`ملف PDF «${file.name}» يتجاوز الحد الأقصى (10 MB).`);
    }
    const dataUrl = await readAsDataUrl(file);
    return [
      {
        id: createId(),
        type: "pdf",
        name: file.name,
        mimeType: "application/pdf",
        sizeBytes: file.size,
        dataBase64: stripDataUrlPrefix(dataUrl),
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
  return {
    id: createId(),
    type: "audio",
    name: filename,
    mimeType: blob.type || "audio/webm",
    sizeBytes: blob.size,
    dataBase64: stripDataUrlPrefix(dataUrl),
  };
}

export function exceedsTotalAttachmentLimit(attachments: readonly ChatAttachment[]): boolean {
  return calcTotalAttachmentBytes(attachments) > MAX_TOTAL_ATTACHMENTS_BYTES;
}
