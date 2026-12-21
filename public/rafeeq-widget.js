/**
 * رفيق Rafeeq — Floating Embed Widget (LogicArt)
 * Usage:
 *   <script src="https://eco-chat.logicart.workers.dev/rafeeq-widget.js" data-app="lulu" data-lang="ar" defer></script>
 */
(() => {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (document.getElementById("rafeeq-widget-fab")) return;

  const currentScript = document.currentScript;
  const appAttr = (currentScript && currentScript.getAttribute("data-app")) || "logicart";
  const langAttr = (currentScript && currentScript.getAttribute("data-lang")) === "en" ? "en" : "ar";
  const baseAttr =
    (currentScript && currentScript.getAttribute("data-base")) ||
    "https://eco-chat.logicart.workers.dev";
  const BASE = baseAttr.replace(/\/+$/, "");

  const labelOpen = langAttr === "en" ? "Open Rafeeq Chat" : "فتح مساعد رفيق Rafeeq";
  const labelClose = langAttr === "en" ? "Close" : "إغلاق";
  const titleText = langAttr === "en" ? "رفيق Rafeeq" : "رفيق Rafeeq";

  const style = document.createElement("style");
  style.textContent = [
    ".rfq-fab{position:fixed;bottom:20px;left:20px;width:58px;height:58px;border-radius:50%;border:2px solid #00E5FF;background:#0B0F14;padding:6px;cursor:pointer;box-shadow:0 10px 30px rgba(0,229,255,.28);display:grid;place-items:center;z-index:9999;transition:transform .16s ease,box-shadow .16s ease}",
    ".rfq-fab:hover{transform:scale(1.05);box-shadow:0 12px 34px rgba(0,229,255,.38)}",
    ".rfq-fab img{width:100%;height:100%;display:block;border-radius:50%;object-fit:cover}",
    ".rfq-backdrop{position:fixed;inset:0;background:rgba(5,8,13,.65);backdrop-filter:blur(4px);display:none;align-items:flex-end;justify-content:center;z-index:9998}",
    ".rfq-backdrop.is-open{display:flex}",
    ".rfq-sheet{width:min(100%,460px);height:min(82dvh,700px);background:#0B0F14;border:1px solid rgba(0,229,255,.45);border-bottom:0;border-radius:22px 22px 0 0;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 -12px 48px rgba(0,0,0,.55)}",
    ".rfq-bar{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;background:#111827;border-bottom:1px solid #1F2937;color:#F9FAFB;font:600 14px system-ui,-apple-system,sans-serif}",
    ".rfq-close{background:transparent;border:1px solid rgba(255,255,255,.16);color:#F9FAFB;border-radius:999px;padding:4px 12px;font:500 12px system-ui,-apple-system,sans-serif;cursor:pointer}",
    ".rfq-close:hover{border-color:#00E5FF;color:#00E5FF}",
    ".rfq-frame{flex:1;width:100%;border:0;background:#0B0F14}",
  ].join("");
  document.head.appendChild(style);

  const fab = document.createElement("button");
  fab.id = "rafeeq-widget-fab";
  fab.type = "button";
  fab.className = "rfq-fab";
  fab.setAttribute("aria-label", labelOpen);

  const avatar = document.createElement("img");
  avatar.src = BASE + "/bot-avatar.png";
  avatar.alt = titleText;
  avatar.onerror = () => {
    if (avatar.src !== BASE + "/bot-avatar.svg") {
      avatar.src = BASE + "/bot-avatar.svg";
    }
  };
  fab.appendChild(avatar);

  const backdrop = document.createElement("div");
  backdrop.className = "rfq-backdrop";
  backdrop.setAttribute("role", "dialog");
  backdrop.setAttribute("aria-modal", "true");
  backdrop.setAttribute("aria-label", titleText);

  const sheet = document.createElement("div");
  sheet.className = "rfq-sheet";

  const bar = document.createElement("div");
  bar.className = "rfq-bar";
  bar.dir = langAttr === "en" ? "ltr" : "rtl";

  const heading = document.createElement("span");
  heading.textContent = titleText;

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "rfq-close";
  closeBtn.textContent = labelClose;

  bar.appendChild(heading);
  bar.appendChild(closeBtn);

  const frame = document.createElement("iframe");
  frame.className = "rfq-frame";
  frame.title = titleText;
  frame.setAttribute("allow", "microphone");
  frame.loading = "lazy";

  const chatUrl =
    BASE +
    "/?app=" +
    encodeURIComponent(appAttr) +
    "&lang=" +
    encodeURIComponent(langAttr);

  sheet.appendChild(bar);
  sheet.appendChild(frame);
  backdrop.appendChild(sheet);

  const openWidget = () => {
    if (!frame.src) {
      frame.src = chatUrl;
    }
    backdrop.classList.add("is-open");
  };

  const closeWidget = () => {
    backdrop.classList.remove("is-open");
  };

  fab.addEventListener("click", openWidget);
  closeBtn.addEventListener("click", closeWidget);
  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) closeWidget();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && backdrop.classList.contains("is-open")) {
      closeWidget();
    }
  });

  const mount = () => {
    document.body.appendChild(fab);
    document.body.appendChild(backdrop);
  };

  if (document.body) {
    mount();
  } else {
    document.addEventListener("DOMContentLoaded", mount, { once: true });
  }
})();
