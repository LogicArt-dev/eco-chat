import { detectFaces } from "./detector";
import { OWNER_FACE_URLS } from "./models";

export const STORAGE_KEY = "logicart_owner_descriptors";
export const OWNER_MATCH_THRESHOLD = 0.55;

let memoryDescriptors: Float32Array[] | null = null;
let computePromise: Promise<Float32Array[]> | null = null;

export function euclideanDistance(
  a: ArrayLike<number>,
  b: ArrayLike<number>
): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return Infinity;
  let sum = 0;
  for (let i = 0; i < len; i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

export function compareDescriptorToList(
  descriptor: ArrayLike<number>,
  references: readonly ArrayLike<number>[],
  threshold = OWNER_MATCH_THRESHOLD
): { isOwner: boolean; minDistance: number } {
  if (references.length === 0) {
    return { isOwner: false, minDistance: Infinity };
  }
  let minDistance = Infinity;
  for (const ref of references) {
    const d = euclideanDistance(descriptor, ref);
    if (d < minDistance) minDistance = d;
  }
  return {
    isOwner: Number.isFinite(minDistance) && minDistance <= threshold,
    minDistance,
  };
}

function readCachedDescriptors(): Float32Array[] | null {
  if (memoryDescriptors && memoryDescriptors.length > 0) {
    return memoryDescriptors;
  }
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    const list: Float32Array[] = [];
    for (const item of parsed) {
      if (Array.isArray(item) && item.length === 128 && item.every((n) => typeof n === "number" && Number.isFinite(n))) {
        list.push(new Float32Array(item));
      }
    }
    if (list.length === 0) return null;
    memoryDescriptors = list;
    return list;
  } catch {
    return null;
  }
}

function writeCachedDescriptors(descriptors: Float32Array[]): void {
  memoryDescriptors = descriptors;
  if (typeof window === "undefined") return;
  try {
    const serializable = descriptors.map((d) => Array.from(d));
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
  } catch {
    // Ignore storage quota errors
  }
}

function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
    img.src = url;
  });
}

/**
 * Ensures owner biometric face descriptors are loaded from localStorage or computed once from /owner-faces/*.jpg.
 */
export async function ensureOwnerDescriptors(): Promise<Float32Array[]> {
  const cached = readCachedDescriptors();
  if (cached) return cached;

  if (computePromise) return computePromise;

  computePromise = (async () => {
    const descriptors: Float32Array[] = [];
    for (const url of OWNER_FACE_URLS) {
      try {
        const img = await loadImageFromUrl(url);
        const faces = await detectFaces(img);
        if (faces.length === 0) continue;
        // Keep the strongest-confidence face descriptor per reference photo
        faces.sort((a, b) => b.score - a.score);
        descriptors.push(faces[0].descriptor);
      } catch (err) {
        console.warn("[FaceID] Skipping reference image:", url, err);
      }
    }

    if (descriptors.length > 0) {
      writeCachedDescriptors(descriptors);
    }
    return descriptors;
  })().finally(() => {
    computePromise = null;
  });

  return computePromise;
}

export async function compareOwner(
  descriptor: Float32Array
): Promise<{ isOwner: boolean; minDistance: number }> {
  const refs = await ensureOwnerDescriptors();
  return compareDescriptorToList(descriptor, refs, OWNER_MATCH_THRESHOLD);
}
