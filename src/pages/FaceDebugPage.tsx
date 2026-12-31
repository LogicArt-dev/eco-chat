import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { MODEL_URL, OWNER_FACE_URLS } from "../lib/faceId/models";
import {
  OWNER_MATCH_THRESHOLD,
  STORAGE_KEY,
  compareDescriptorToList,
} from "../lib/faceId/ownerMatcher";

type ModelKey = "tinyFaceDetector" | "faceLandmark68" | "faceRecognition";

interface ModelStatus {
  loaded: boolean;
  error?: string;
}

interface OwnerPhotoCheck {
  url: string;
  imageLoaded: boolean;
  facesDetected: number;
  descriptorLength: number;
  error?: string;
}

interface TestFaceRow {
  index: number;
  score: number;
  minDistance: number;
  isOwner: boolean;
}

interface TestUploadResult {
  fileName: string;
  previewUrl: string;
  detectedFacesCount: number;
  faceMatch: "owner" | "unknown" | "none";
  minDistance: number | null;
  faces: TestFaceRow[];
  error?: string;
}

interface LogEntry {
  time: string;
  level: "log" | "error";
  message: string;
}

type FaceApiModule = typeof import("face-api.js");

const FACE_API_VERSION =
  typeof __FACE_API_VERSION__ !== "undefined" ? __FACE_API_VERSION__ : "unknown";

const INITIAL_MODELS: Record<ModelKey, ModelStatus> = {
  tinyFaceDetector: { loaded: false },
  faceLandmark68: { loaded: false },
  faceRecognition: { loaded: false },
};

function formatError(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

function nowTime(): string {
  return new Date().toISOString().split("T")[1]?.slice(0, 12) ?? "";
}

export default function FaceDebugPage() {
  const [running, setRunning] = useState(false);
  const [faceApiLoaded, setFaceApiLoaded] = useState(false);
  const [faceApiError, setFaceApiError] = useState<string | null>(null);
  const [models, setModels] = useState<Record<ModelKey, ModelStatus>>(INITIAL_MODELS);
  const [ownerPhotos, setOwnerPhotos] = useState<OwnerPhotoCheck[]>([]);
  const [cachedDescriptorCount, setCachedDescriptorCount] = useState(0);
  const [testRunning, setTestRunning] = useState(false);
  const [testResult, setTestResult] = useState<TestUploadResult | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);

  const faceApiRef = useRef<FaceApiModule | null>(null);
  const ownerDescriptorsRef = useRef<Float32Array[]>([]);
  const startedRef = useRef(false);
  const previewUrlRef = useRef<string | null>(null);

  const pushLog = useCallback((message: string, level: "log" | "error" = "log", detail?: unknown) => {
    if (level === "error") {
      if (detail !== undefined) console.error("[FaceDebug]", message, detail);
      else console.error("[FaceDebug]", message);
    } else {
      if (detail !== undefined) console.log("[FaceDebug]", message, detail);
      else console.log("[FaceDebug]", message);
    }
    const suffix =
      detail !== undefined
        ? ` ${typeof detail === "string" ? detail : JSON.stringify(detail)}`
        : "";
    setLogs((prev) => [
      ...prev,
      { time: nowTime(), level, message: `${message}${suffix}` },
    ]);
  }, []);

  const readCacheCount = useCallback((): number => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return 0;
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.length : 0;
    } catch {
      return 0;
    }
  }, []);

  const runDiagnostics = useCallback(async () => {
    setRunning(true);
    setLogs([]);
    setFaceApiError(null);
    setFaceApiLoaded(false);
    setModels(INITIAL_MODELS);
    setOwnerPhotos([]);
    setCachedDescriptorCount(readCacheCount());
    ownerDescriptorsRef.current = [];

    pushLog("Starting /face-debug diagnostics", "log", {
      versionFromPackageJson: FACE_API_VERSION,
      modelUrl: MODEL_URL,
      ownerFaceUrls: OWNER_FACE_URLS,
      threshold: OWNER_MATCH_THRESHOLD,
    });

    // Step 1: Load face-api.js module
    let faceapi: FaceApiModule;
    try {
      pushLog("Step 1: Importing face-api.js...");
      faceapi = await import("face-api.js");
      faceApiRef.current = faceapi;
      setFaceApiLoaded(true);
      pushLog("Step 1 OK: face-api.js loaded", "log", {
        loaded: true,
        version: FACE_API_VERSION,
        hasNets: Boolean(faceapi.nets),
      });
    } catch (err) {
      const msg = formatError(err);
      setFaceApiLoaded(false);
      setFaceApiError(msg);
      pushLog("Step 1 FAIL: face-api.js import failed", "error", msg);
      setRunning(false);
      return;
    }

    // Step 2: Load each model independently and record exact { loaded, error? }
    const nextModels: Record<ModelKey, ModelStatus> = {
      tinyFaceDetector: { loaded: false },
      faceLandmark68: { loaded: false },
      faceRecognition: { loaded: false },
    };

    const modelJobs: Array<{ key: ModelKey; label: string; load: () => Promise<void> }> = [
      {
        key: "tinyFaceDetector",
        label: "tinyFaceDetector",
        load: () => faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
      },
      {
        key: "faceLandmark68",
        label: "faceLandmark68",
        load: () => faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      },
      {
        key: "faceRecognition",
        label: "faceRecognition",
        load: () => faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      },
    ];

    for (const job of modelJobs) {
      try {
        pushLog(`Step 2: Loading model ${job.label} from ${MODEL_URL}...`);
        const t0 = performance.now();
        await job.load();
        const ms = Math.round(performance.now() - t0);
        nextModels[job.key] = { loaded: true };
        setModels({ ...nextModels });
        pushLog(`Step 2 OK: ${job.label} loaded in ${ms}ms`, "log", { loaded: true });
      } catch (err) {
        const msg = formatError(err);
        nextModels[job.key] = { loaded: false, error: msg };
        setModels({ ...nextModels });
        pushLog(`Step 2 FAIL: ${job.label}`, "error", { loaded: false, error: msg });
      }
    }

    const allModelsLoaded =
      nextModels.tinyFaceDetector.loaded &&
      nextModels.faceLandmark68.loaded &&
      nextModels.faceRecognition.loaded;

    if (!allModelsLoaded) {
      pushLog("Step 3 skipped/limited: Not all models loaded", "error", nextModels);
    }

    // Step 3: Load owner reference photos (/owner-faces/*.jpg) and compute descriptors
    pushLog("Step 3: Checking owner reference photos...", "log", {
      count: OWNER_FACE_URLS.length,
    });
    const checks: OwnerPhotoCheck[] = [];
    const collectedDescriptors: Float32Array[] = [];

    for (const url of OWNER_FACE_URLS) {
      try {
        pushLog(`Step 3: Loading ${url}...`);
        const img = await loadImage(url);
        if (!allModelsLoaded) {
          const item: OwnerPhotoCheck = {
            url,
            imageLoaded: true,
            facesDetected: 0,
            descriptorLength: 0,
            error: "Skipped descriptor extraction because models did not all load.",
          };
          checks.push(item);
          setOwnerPhotos([...checks]);
          continue;
        }

        const options = new faceapi.TinyFaceDetectorOptions({
          inputSize: 416,
          scoreThreshold: 0.45,
        });
        const detections = await faceapi
          .detectAllFaces(img, options)
          .withFaceLandmarks()
          .withFaceDescriptors();

        if (detections.length === 0) {
          const item: OwnerPhotoCheck = {
            url,
            imageLoaded: true,
            facesDetected: 0,
            descriptorLength: 0,
            error: "No face detected in reference photo.",
          };
          checks.push(item);
          setOwnerPhotos([...checks]);
          pushLog(`Step 3 WARN: ${url} loaded but 0 faces detected`, "error", item);
          continue;
        }

        detections.sort((a, b) => b.detection.score - a.detection.score);
        const best = detections[0];
        collectedDescriptors.push(best.descriptor);

        const item: OwnerPhotoCheck = {
          url,
          imageLoaded: true,
          facesDetected: detections.length,
          descriptorLength: best.descriptor.length,
        };
        checks.push(item);
        setOwnerPhotos([...checks]);
        pushLog(`Step 3 OK: ${url}`, "log", item);
      } catch (err) {
        const msg = formatError(err);
        const item: OwnerPhotoCheck = {
          url,
          imageLoaded: false,
          facesDetected: 0,
          descriptorLength: 0,
          error: msg,
        };
        checks.push(item);
        setOwnerPhotos([...checks]);
        pushLog(`Step 3 FAIL: ${url}`, "error", msg);
      }
    }

    ownerDescriptorsRef.current = collectedDescriptors;
    if (collectedDescriptors.length > 0) {
      try {
        window.localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(collectedDescriptors.map((d) => Array.from(d)))
        );
        setCachedDescriptorCount(collectedDescriptors.length);
        pushLog("Step 3 DONE: Cached owner descriptors to localStorage", "log", {
          storageKey: STORAGE_KEY,
          count: collectedDescriptors.length,
        });
      } catch (err) {
        pushLog("Step 3 WARN: Could not write localStorage cache", "error", formatError(err));
      }
    } else {
      pushLog("Step 3 DONE: No owner descriptors extracted", "error");
    }

    setRunning(false);
  }, [pushLog, readCacheCount]);

  useEffect(() => {
    document.title = "Face ID Debug · رفيق Rafeeq";
    document.documentElement.dir = "ltr";
    document.documentElement.lang = "en";
    if (!startedRef.current) {
      startedRef.current = true;
      void runDiagnostics();
    }
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, [runDiagnostics]);

  const handleClearCache = () => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      setCachedDescriptorCount(0);
      pushLog(`Cleared localStorage key "${STORAGE_KEY}"`);
    } catch (err) {
      pushLog("Failed to clear localStorage cache", "error", formatError(err));
    }
  };

  const handleTestUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    const previewUrl = URL.createObjectURL(file);
    previewUrlRef.current = previewUrl;

    setTestRunning(true);
    setTestResult({
      fileName: file.name,
      previewUrl,
      detectedFacesCount: 0,
      faceMatch: "none",
      minDistance: null,
      faces: [],
    });

    try {
      pushLog(`Step 4: Testing upload "${file.name}" (${file.type || "unknown"}, ${file.size} bytes)`);
      const faceapi = faceApiRef.current;
      if (!faceapi) {
        throw new Error("face-api.js is not loaded yet.");
      }

      if (
        !models.tinyFaceDetector.loaded ||
        !models.faceLandmark68.loaded ||
        !models.faceRecognition.loaded
      ) {
        throw new Error("Models are not all loaded yet.");
      }

      const img = await loadImage(previewUrl);
      const options = new faceapi.TinyFaceDetectorOptions({
        inputSize: 416,
        scoreThreshold: 0.45,
      });
      const t0 = performance.now();
      const detections = await faceapi
        .detectAllFaces(img, options)
        .withFaceLandmarks()
        .withFaceDescriptors();
      const ms = Math.round(performance.now() - t0);

      pushLog(`Step 4: Detection finished in ${ms}ms`, "log", {
        detectedFacesCount: detections.length,
      });

      const references = ownerDescriptorsRef.current;
      if (detections.length === 0) {
        const res: TestUploadResult = {
          fileName: file.name,
          previewUrl,
          detectedFacesCount: 0,
          faceMatch: "none",
          minDistance: null,
          faces: [],
        };
        setTestResult(res);
        pushLog("Step 4 DONE: No faces detected", "log", {
          detectedFacesCount: 0,
          faceMatch: "none",
          minDistance: null,
        });
        return;
      }

      const faceRows: TestFaceRow[] = [];
      let overallMin = Infinity;
      let anyOwner = false;

      detections.forEach((det, idx) => {
        const cmp = compareDescriptorToList(det.descriptor, references, OWNER_MATCH_THRESHOLD);
        const rounded = Number.isFinite(cmp.minDistance)
          ? Number(cmp.minDistance.toFixed(4))
          : Infinity;
        if (rounded < overallMin) overallMin = rounded;
        if (cmp.isOwner) anyOwner = true;
        faceRows.push({
          index: idx + 1,
          score: Number(det.detection.score.toFixed(3)),
          minDistance: rounded,
          isOwner: cmp.isOwner,
        });
      });

      const finalResult: TestUploadResult = {
        fileName: file.name,
        previewUrl,
        detectedFacesCount: detections.length,
        faceMatch: anyOwner ? "owner" : "unknown",
        minDistance: Number.isFinite(overallMin) ? overallMin : null,
        faces: faceRows,
      };
      setTestResult(finalResult);
      pushLog("Step 4 DONE: Test upload result", "log", {
        detectedFacesCount: finalResult.detectedFacesCount,
        faceMatch: finalResult.faceMatch,
        minDistance: finalResult.minDistance,
        threshold: OWNER_MATCH_THRESHOLD,
        faces: faceRows,
      });
    } catch (err) {
      const msg = formatError(err);
      setTestResult({
        fileName: file.name,
        previewUrl,
        detectedFacesCount: 0,
        faceMatch: "none",
        minDistance: null,
        faces: [],
        error: msg,
      });
      pushLog("Step 4 FAIL: Test upload error", "error", msg);
    } finally {
      setTestRunning(false);
    }
  };

  const loadedPhotosCount = ownerPhotos.filter((p) => p.imageLoaded).length;
  const descriptorPhotosCount = ownerPhotos.filter((p) => p.descriptorLength > 0).length;

  return (
    <div className="face-debug-page">
      <div className="face-debug-shell">
        <header className="face-debug-header">
          <div>
            <p className="face-debug-kicker">LogicArt · Biometric Diagnostics</p>
            <h1 className="face-debug-title">/face-debug</h1>
          </div>
          <div className="face-debug-actions">
            <a href="/" className="face-debug-btn">
              Back to Chat
            </a>
            <button
              type="button"
              className="face-debug-btn"
              onClick={handleClearCache}
              disabled={running}
            >
              Clear Cache
            </button>
            <button
              type="button"
              className="face-debug-btn is-primary"
              onClick={() => void runDiagnostics()}
              disabled={running}
            >
              {running ? "Running..." : "Re-run"}
            </button>
          </div>
        </header>

        <section className="face-debug-card">
          <h2>1. face-api.js Module</h2>
          <div className="face-debug-kv-grid">
            <div className="face-debug-kv">
              <span className="face-debug-label">Loaded</span>
              <span className={`face-debug-pill ${faceApiLoaded ? "is-ok" : "is-fail"}`}>
                {String(faceApiLoaded)}
              </span>
            </div>
            <div className="face-debug-kv">
              <span className="face-debug-label">Version (package.json)</span>
              <code className="face-debug-code">{FACE_API_VERSION}</code>
            </div>
            <div className="face-debug-kv">
              <span className="face-debug-label">Threshold</span>
              <code className="face-debug-code">{OWNER_MATCH_THRESHOLD}</code>
            </div>
            <div className="face-debug-kv">
              <span className="face-debug-label">Cached Descriptors</span>
              <code className="face-debug-code">{cachedDescriptorCount}</code>
            </div>
          </div>
          {faceApiError && <p className="face-debug-error">{faceApiError}</p>}
        </section>

        <section className="face-debug-card">
          <h2>2. Models Load Status ({MODEL_URL})</h2>
          <div className="face-debug-list">
            {(["tinyFaceDetector", "faceLandmark68", "faceRecognition"] as ModelKey[]).map(
              (key) => {
                const st = models[key];
                return (
                  <div key={key} className="face-debug-row">
                    <code className="face-debug-code">{key}</code>
                    <div className="face-debug-row-meta">
                      <span className={`face-debug-pill ${st.loaded ? "is-ok" : st.error ? "is-fail" : "is-wait"}`}>
                        {JSON.stringify(st)}
                      </span>
                    </div>
                  </div>
                );
              }
            )}
          </div>
        </section>

        <section className="face-debug-card">
          <h2>
            3. Owner Reference Photos ({loadedPhotosCount}/{OWNER_FACE_URLS.length} loaded ·{" "}
            {descriptorPhotosCount} descriptors)
          </h2>
          <div className="face-debug-list">
            {OWNER_FACE_URLS.map((url) => {
              const row = ownerPhotos.find((p) => p.url === url);
              return (
                <div key={url} className="face-debug-row face-debug-photo-row">
                  <div className="face-debug-photo-left">
                    <img src={url} alt={url} className="face-debug-thumb" />
                    <code className="face-debug-code">{url}</code>
                  </div>
                  <div className="face-debug-row-meta">
                    {!row ? (
                      <span className="face-debug-pill is-wait">pending</span>
                    ) : (
                      <>
                        <span
                          className={`face-debug-pill ${row.descriptorLength > 0 ? "is-ok" : "is-fail"}`}
                        >
                          loaded: {String(row.imageLoaded)}
                        </span>
                        <code className="face-debug-code">
                          faces: {row.facesDetected} · descriptorLen: {row.descriptorLength}
                        </code>
                        {row.error && <span className="face-debug-error-inline">{row.error}</span>}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="face-debug-card">
          <h2>4. Test Upload</h2>
          <label className="face-debug-upload-label">
            <span>Select an image to test face detection &amp; owner matching:</span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => void handleTestUpload(e)}
              disabled={running || testRunning}
              className="face-debug-file-input"
            />
          </label>

          {testRunning && <p className="face-debug-muted">Analyzing uploaded image...</p>}

          {testResult && (
            <div className="face-debug-test-result">
              <img
                src={testResult.previewUrl}
                alt={testResult.fileName}
                className="face-debug-test-img"
              />
              <div className="face-debug-kv-grid">
                <div className="face-debug-kv">
                  <span className="face-debug-label">File</span>
                  <code className="face-debug-code">{testResult.fileName}</code>
                </div>
                <div className="face-debug-kv">
                  <span className="face-debug-label">Detected Faces</span>
                  <code className="face-debug-code">{testResult.detectedFacesCount}</code>
                </div>
                <div className="face-debug-kv">
                  <span className="face-debug-label">faceMatch</span>
                  <span
                    className={`face-debug-pill ${
                      testResult.faceMatch === "owner"
                        ? "is-ok"
                        : testResult.faceMatch === "unknown"
                          ? "is-warn"
                          : "is-wait"
                    }`}
                  >
                    {testResult.faceMatch}
                  </span>
                </div>
                <div className="face-debug-kv">
                  <span className="face-debug-label">minDistance</span>
                  <code className="face-debug-code">
                    {testResult.minDistance !== null ? String(testResult.minDistance) : "N/A"}
                  </code>
                </div>
              </div>
              {testResult.error && <p className="face-debug-error">{testResult.error}</p>}
              {testResult.faces.length > 0 && (
                <div className="face-debug-list">
                  {testResult.faces.map((f) => (
                    <div key={f.index} className="face-debug-row">
                      <code className="face-debug-code">Face #{f.index}</code>
                      <code className="face-debug-code">
                        score: {f.score} · minDistance: {Number.isFinite(f.minDistance) ? f.minDistance : "Infinity"} · {f.isOwner ? "owner" : "unknown"}
                      </code>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        <section className="face-debug-card">
          <h2>5. Console Log ([FaceDebug])</h2>
          <pre className="face-debug-logs">
            {logs.length === 0
              ? "Waiting for diagnostics..."
              : logs
                  .map((entry) => `[${entry.time}] [FaceDebug] ${entry.level.toUpperCase()} ${entry.message}`)
                  .join("\n")}
          </pre>
        </section>
      </div>
    </div>
  );
}
