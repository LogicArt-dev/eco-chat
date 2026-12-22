const EXT_MAP: Record<string, string> = {
  javascript: "js",
  js: "js",
  mjs: "mjs",
  cjs: "cjs",
  typescript: "ts",
  ts: "ts",
  tsx: "tsx",
  jsx: "jsx",
  html: "html",
  htm: "html",
  css: "css",
  scss: "scss",
  json: "json",
  python: "py",
  py: "py",
  bash: "sh",
  sh: "sh",
  shell: "sh",
  zsh: "sh",
  sql: "sql",
  markdown: "md",
  md: "md",
  yaml: "yml",
  yml: "yml",
  xml: "xml",
  svg: "svg",
  php: "php",
  go: "go",
  rust: "rs",
  rs: "rs",
  java: "java",
  kotlin: "kt",
  swift: "swift",
  c: "c",
  cpp: "cpp",
  csharp: "cs",
  cs: "cs",
  txt: "txt",
  text: "txt",
};

export function normalizeCodeLang(rawLang: string): string {
  const token = rawLang.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  return token || "text";
}

export function getFileExtension(lang: string): string {
  const norm = normalizeCodeLang(lang);
  return EXT_MAP[norm] ?? "txt";
}

export function isRunnableLang(lang: string): boolean {
  const norm = normalizeCodeLang(lang);
  return norm === "html" || norm === "htm" || norm === "css" || norm === "js" || norm === "javascript";
}

export function buildSandboxSrcDoc(lang: string, code: string): string {
  const norm = normalizeCodeLang(lang);
  if (norm === "html" || norm === "htm") {
    return code;
  }

  if (norm === "css") {
    return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:;" />
<style>body{font-family:system-ui,sans-serif;padding:16px;margin:0;background:#0b0f14;color:#f9fafb;}
${code}
</style>
</head>
<body>
  <div class="card demo-box">
    <h3>معاينة CSS</h3>
    <p>مثال نصي لتجربة التنسيق داخل رفيق.</p>
    <button type="button">زر تجريبي</button>
  </div>
</body>
</html>`;
  }

  // JS runner using a CSP-restricted inline Web Worker without eval() or new Function()
  const safeCodeJson = JSON.stringify(code).replace(/</g, "\\u003c");
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; worker-src blob:;" />
<style>
  body{margin:0;padding:12px;background:#070a10;color:#e5e7eb;font:12.5px/1.6 ui-monospace,Menlo,Consolas,monospace;}
  .line{padding:2px 0;border-bottom:1px solid rgba(255,255,255,.05);white-space:pre-wrap;word-break:break-word;}
  .err{color:#ff77aa;}
  .warn{color:#facc15;}
  .dim{color:#9ca3af;}
</style>
</head>
<body>
<div id="out"></div>
<script>
(function(){
  const out = document.getElementById('out');
  function add(text, cls){
    const d = document.createElement('div');
    d.className = 'line ' + (cls || '');
    d.setAttribute('dir', 'auto');
    d.textContent = text;
    out.appendChild(d);
  }
  const userCode = ${safeCodeJson};
  const workerSource = [
    'const fmt = (v) => { try { return typeof v === "object" ? JSON.stringify(v) : String(v); } catch { return String(v); } };',
    'const send = (level, args) => self.postMessage({ level, text: args.map(fmt).join(" ") });',
    'console.log = (...a) => send("log", a);',
    'console.info = (...a) => send("log", a);',
    'console.warn = (...a) => send("warn", a);',
    'console.error = (...a) => send("err", a);',
    'try {',
    userCode,
    '} catch (e) { send("err", [e && e.stack ? e.stack : String(e)]); }',
    'self.postMessage({ level: "done" });'
  ].join("\\n");
  try {
    const blob = new Blob([workerSource], { type: 'text/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    const timer = setTimeout(() => { worker.terminate(); URL.revokeObjectURL(url); add('Stopped (3s timeout)', 'warn'); }, 3000);
    worker.onmessage = (e) => {
      if (e.data.level === 'done') {
        clearTimeout(timer);
        worker.terminate();
        URL.revokeObjectURL(url);
        if (!out.children.length) add('✓ Done (no console output)', 'dim');
        return;
      }
      add(e.data.text, e.data.level === 'err' ? 'err' : e.data.level === 'warn' ? 'warn' : '');
    };
    worker.onerror = (e) => {
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      add(e.message || 'Runtime error', 'err');
    };
  } catch (e) {
    add(String(e), 'err');
  }
})();
</script>
</body>
</html>`;
}

export function downloadCodeFile(lang: string, code: string): void {
  const ext = getFileExtension(lang);
  const blob = new Blob([code], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `rafeeq-snippet.${ext}`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
