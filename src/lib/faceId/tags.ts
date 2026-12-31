export type FaceMatchResult = "owner" | "unknown" | null;
export type FaceMatchTag = "OWNER" | "UNKNOWN" | "NONE";

export const FACE_MATCH_PREFIX_RE = /^\s*\[FACE_MATCH:\s*(?:OWNER|UNKNOWN|NONE)\]\s*\n?/;

export function stripFaceMatchMetadata(text: string): string {
  if (!text) return "";
  return text.replace(FACE_MATCH_PREFIX_RE, "");
}

export function resolveAttachmentFaceMatchTag(
  attachments: ReadonlyArray<{ type: string; faceMatch?: FaceMatchResult }>
): FaceMatchTag | null {
  const hasImage = attachments.some((a) => a.type === "image");
  if (!hasImage) return null;
  if (attachments.some((a) => a.type === "image" && a.faceMatch === "owner")) {
    return "OWNER";
  }
  if (attachments.some((a) => a.type === "image" && a.faceMatch === "unknown")) {
    return "UNKNOWN";
  }
  return "NONE";
}

export function prependFaceMatchTag(
  text: string,
  tag: FaceMatchTag | null | undefined
): string {
  if (!tag) return text;
  const clean = stripFaceMatchMetadata(text);
  return `[FACE_MATCH: ${tag}]\n${clean}`;
}
