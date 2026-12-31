import { MODEL_URL } from "./models";

export interface DetectedFace {
  descriptor: Float32Array;
  box: { x: number; y: number; width: number; height: number };
  score: number;
}

type FaceApiModule = typeof import("face-api.js");

let faceApiModule: FaceApiModule | null = null;
let initPromise: Promise<FaceApiModule> | null = null;

async function loadFaceApiModule(): Promise<FaceApiModule> {
  if (faceApiModule) return faceApiModule;
  const mod = await import("face-api.js");
  faceApiModule = mod;
  return mod;
}

/**
 * Lazily loads face-api.js and local weights from /models once (idempotent).
 */
export async function initFaceApi(): Promise<FaceApiModule> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const faceapi = await loadFaceApiModule();
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
    ]);
    return faceapi;
  })().catch((err) => {
    initPromise = null;
    throw err;
  });
  return initPromise;
}

function toDrawableElement(
  input: HTMLImageElement | HTMLCanvasElement | ImageBitmap
): HTMLImageElement | HTMLCanvasElement {
  if (typeof ImageBitmap !== "undefined" && input instanceof ImageBitmap) {
    const canvas = document.createElement("canvas");
    canvas.width = input.width;
    canvas.height = input.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Unable to create 2D canvas context for face detection.");
    ctx.drawImage(input, 0, 0);
    return canvas;
  }
  return input as HTMLImageElement | HTMLCanvasElement;
}

export async function detectFaces(
  imageElOrBitmap: HTMLImageElement | HTMLCanvasElement | ImageBitmap
): Promise<DetectedFace[]> {
  const faceapi = await initFaceApi();
  const drawable = toDrawableElement(imageElOrBitmap);
  const options = new faceapi.TinyFaceDetectorOptions({
    inputSize: 416,
    scoreThreshold: 0.45,
  });

  const results = await faceapi
    .detectAllFaces(drawable, options)
    .withFaceLandmarks()
    .withFaceDescriptors();

  return results.map((res) => ({
    descriptor: res.descriptor,
    box: {
      x: res.detection.box.x,
      y: res.detection.box.y,
      width: res.detection.box.width,
      height: res.detection.box.height,
    },
    score: res.detection.score,
  }));
}
