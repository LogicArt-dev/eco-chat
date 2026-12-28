# رفيق Rafeeq — LogicArt (`eco-chat`)

The official standalone **رفيق Rafeeq** Progressive Web App and Capacitor Android hybrid app — **LogicArt — هندسة الفن.. وإبداع التكنولوجيا**.

- Dark-first soft glass interface (`#0B0F14` / `#111827`) with **Logic Mode** (`#00E5FF`) and **Art Mode** (`#FF2DAA → #7C3AED`).
- Pure frontend static build (`./dist`) — zero API keys, zero `dangerouslySetInnerHTML`.
- Local `@fontsource` fonts only (`Cairo`, `IBM Plex Sans Arabic`, `Space Grotesk`, `Plus Jakarta Sans`).
- Compatible with Cloudflare Workers static assets (`wrangler.toml` untouched) and Capacitor Android debug APK CI.

## URL Parameters

| Parameter | Values | Default | Behavior |
| --- | --- | --- | --- |
| `app` | `logicart`, `rafeeq`, `bayan`, `nasaq`, `nsour`, `default` | `logicart` | Defaults to **رفيق Rafeeq** when omitted. Unknown values fall back to `default` with a subtle notice. |
| `lang` | `ar`, `en` | `ar` | Language & direction (`rtl` for `ar`, `ltr` for `en`). |

## Gateway Contract

Configured in `src/config.ts`:

```ts
export const GATEWAY_URL = "https://eco-gateway.logicart.workers.dev";
```

Requests go to `POST ${GATEWAY_URL}/chat` with `{ appId, messages, systemPrompt }` (last 20 messages sent; up to 50 persisted per chat in `logicart_chats_index` and `logicart_chat_<id>`). The service worker explicitly skips caching gateway requests.

## Local Development

```bash
npm install
npm run dev
npm test
npm run typecheck
npm run build
```

## PWA & Android APK (Capacitor)

- **Manifest**: `public/manifest.webmanifest`
- **Service Worker**: `public/service-worker.js` (registered in production only)
- **Icons**: `public/logo.svg`, `public/bot-avatar.svg`, `public/icon-192.png`, `public/icon-512.png`, `public/icon-maskable-512.png`, `public/apple-touch-icon.png` (optional `/logo.png` upload automatically overrides `/logo.svg`)
- **Capacitor Sync**: `npm run cap:sync`
- **GitHub Actions APK**: `.github/workflows/android-apk.yml` builds an unsigned `app-debug.apk` on every push to `main` and manual dispatch (zero signing secrets required).

## Floating Embed Snippet (Public LogicArt Apps)

Open `/embed-snippet.html` for a live preview and ready-to-copy floating action button (`bot-avatar.svg`, `#00E5FF` Logic Cyan border) + responsive bottom-sheet iframe pointing to:

```text
https://eco-chat.logicart.workers.dev/?app=nasaq|bayan|nsour&theme=dark&lang=ar
```

## Deploy to Cloudflare Workers & Pages

`wrangler.toml` is already configured at the repository root (`name = "eco-chat"`, `[assets] directory = "./dist"`, `not_found_handling = "single-page-application"`).

1. Connect `LogicArt-dev/eco-chat` in **Cloudflare Dashboard → Workers & Pages**.
2. Build command: `npm run build`
3. Assets directory: `./dist` (auto-detected from `wrangler.toml`).

## License

MIT — see [LICENSE](./LICENSE).
