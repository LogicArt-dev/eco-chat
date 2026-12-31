import { detectFaces, initFaceApi } from "./detector";
import { compareDescriptorToList, ensureOwnerDescriptors, OWNER_MATCH_THRESHOLD } from "./ownerMatcher";
import type { FaceMatchResult } from "./tags";

export type { FaceMatchResult, FaceMatchTag } from "./tags";
export {
  FACE_MATCH_PREFIX_RE,
  prependFaceMatchTag,
  resolveAttachmentFaceMatchTag,
  stripFaceMatchMetadata,
} from "./tags";

export interface FaceAnalysisOutput {
  hasFace: boolean;
  faceCount: number;
  faceMatch: FaceMatchResult;
  distances: number[];
}

function loadImageElement(src: File | Blob | string): Promise<{ img: HTMLImageElement; revoke?: () => void }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    let objectUrl: string | undefined;
    if (typeof src === "string") {
      img.src = src;
    } else {
      objectUrl = URL.createObjectURL(src);
      img.src = objectUrl;
    }
    img.onload = () => {
      resolve({
        img,
        revoke: objectUrl ? () => URL.revokeObjectURL(objectUrl!) : undefined,
      });
    };
    img.onerror = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      reject(new Error("Failed to decode image for face analysis."));
    };
  });
}

/**
 * Analyzes an image for human faces and compares detected descriptors against cached owner descriptors.
 * Never throws: returns empty no-face result on failure so chat stays uninterrupted.
 */
export async function analyzeImageForFaces(
  fileOrDataUrl: File | Blob | string
): Promise<FaceAnalysisOutput> {
  let revoke: (() => void) | undefined;
  try {
    await initFaceApi();
    const ownerDescriptors = await ensureOwnerDescriptors();
    const loaded = await loadImageElement(fileOrDataUrl);
    revoke = loaded.revoke;

    const faces = await detectFaces(loaded.img);
    if (faces.length === 0) {
      return {
        hasFace: false,
        faceCount: 0,
        faceMatch: null,
        distances: [],
      };
    }

    const distances: number[] = [];
    let matchedOwner = false;

    for (const face of faces) {
      const cmp = compareDescriptorToList(face.descriptor, ownerDescriptors, OWNER_MATCH_THRESHOLD);
      distances.push(Number(cmp.minDistance.toFixed(4)));
      if (cmp.isOwner) matchedOwner = true;
    }

    return {
      hasFace: true,
      faceCount: faces.length,
      faceMatch: matchedOwner ? "owner" : "unknown",
      distances,
    };
  } catch (err) {
    console.warn("[FaceID] analyzeImageForFaces failed:", err);
    return {
      hasFace: false,
      faceCount: 0,
      faceMatch: null,
      distances: [],
    };
  } finally {
    revoke?.();
  }
}

export { initFaceApi } from "./detector";
export { ensureOwnerDescriptors, compareOwner, STORAGE_KEY, OWNER_MATCH_THRESHOLD } from "./ownerMatcher";
export { MODEL_URL, OWNER_FACE_URLS } from "./models";
