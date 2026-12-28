/**
 * رفيق Rafeeq — Embeddable Floating Chat Widget (Shadow DOM)
 * Usage:
 *   <script src="https://eco-chat.logicart.workers.dev/rafeeq-widget.js" data-app="logicart" data-lang="ar" defer></script>
 */
(() => {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (document.getElementById("rafeeq-widget-host")) return;

  const currentScript = document.currentScript;
  const appAttr = ((currentScript && currentScript.getAttribute("data-app")) || "logicart").trim();
  const langAttr =
    currentScript && currentScript.getAttribute("data-lang") === "en" ? "en" : "ar";
  const themeAttr =
    (currentScript && currentScript.getAttribute("data-theme")) || "dark";
  const baseAttr =
    (currentScript && currentScript.getAttribute("data-base")) ||
    "https://eco-chat.logicart.workers.dev";
  const BASE = baseAttr.replace(/\/+$/, "");

  const labelOpen = langAttr === "en" ? "Open Rafeeq Chat" : "فتح مساعد رفيق Rafeeq";
  const labelClose = langAttr === "en" ? "Close" : "إغلاق";
  const titleText = "رفيق Rafeeq";

  const host = document.createElement("div");
  host.id = "rafeeq-widget-host";
  const shadow = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = [
    ":host{all:initial;font-family:system-ui,-apple-system,'Segoe UI',Tahoma,sans-serif}",
    ".rfq-fab{position:fixed;bottom:20px;left:20px;width:58px;height:58px;border-radius:50%;border:2px solid #00E5FF;background:#0B0F14;padding:6px;cursor:pointer;box-shadow:0 10px 30px rgba(0,229,255,.3);display:grid;place-items:center;z-index:2147483000;transition:transform .16s ease,box-shadow .16s ease}",
    ".rfq-fab:hover{transform:scale(1.06);box-shadow:0 14px 36px rgba(0,229,255,.42)}",
    ".rfq-fab:focus-visible{outline:2px solid #FF2DAA;outline-offset:3px}",
    ".rfq-fab img{width:100%;height:100%;display:block;border-radius:50%;object-fit:cover}",
    ".rfq-backdrop{position:fixed;inset:0;background:rgba(5,8,13,.66);backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px);display:none;align-items:flex-end;justify-content:center;padding:0;z-index:2147483001}",
    ".rfq-backdrop.is-open{display:flex}",
    ".rfq-sheet{width:min(100%,460px);height:min(84dvh,720px);background:#0B0F14;border:1px solid rgba(0,229,255,.42);border-bottom:0;border-radius:22px 22px 0 0;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 -14px 52px rgba(0,0,0,.58)}",
    ".rfq-bar{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;background:#111827;border-bottom:1px solid #1F2937;color:#F9FAFB;font-size:14px;font-weight:600}",
    ".rfq-brand{display:inline-flex;align-items:center;gap:8px}",
    ".rfq-brand img{width:24px;height:24px;border-radius:6px;object-fit:cover;display:block}",
    ".rfq-close{background:transparent;border:1px solid rgba(255,255,255,.18);color:#F9FAFB;border-radius:999px;padding:4px 12px;font:500 12px system-ui,-apple-system,sans-serif;cursor:pointer}",
    ".rfq-close:hover{border-color:#00E5FF;color:#00E5FF}",
    ".rfq-frame{flex:1;width:100%;border:0;background:#0B0F14}",
    "@media (min-width:640px){.rfq-backdrop{align-items:center;padding:20px}.rfq-sheet{border-bottom:1px solid rgba(0,229,255,.42);border-radius:22px;height:min(82dvh,680px)}}",
  ].join("");
  shadow.appendChild(style);

  const makeAvatar = () => {
    const img = document.createElement("img");
    img.src = BASE + "/bot-avatar.png";
    img.alt = titleText;
    img.onerror = () => {
      if (img.src !== BASE + "/bot-avatar.svg") {
        img.src = BASE + "/bot-avatar.svg";
      }
    };
    return img;
  };

  const fab = document.createElement("button");
  fab.type = "button";
  fab.className = "rfq-fab";
  fab.setAttribute("aria-label", labelOpen);
  fab.appendChild(makeAvatar());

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

  const brand = document.createElement("span");
  brand.className = "rfq-brand";
  brand.appendChild(makeAvatar());
  const heading = document.createElement("span");
  heading.textContent = titleText;
  brand.appendChild(heading);

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "rfq-close";
  closeBtn.textContent = labelClose;

  bar.appendChild(brand);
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
    "&embed=1&theme=" +
    encodeURIComponent(themeAttr) +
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

  shadow.appendChild(fab);
  shadow.appendChild(backdrop);

  const mount = () => {
    document.body.appendChild(host);
  };

  if (document.body) {
    mount();
  } else {
    document.addEventListener("DOMContentLoaded", mount, { once: true });
  }
})();
