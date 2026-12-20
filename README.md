# eco-chat

A lightweight, pure static React + Vite chat interface (MIT licensed) designed to embed inside any mobile or desktop iframe. It ships with **zero external fonts, zero CDNs, zero backend code, and zero API keys**.

## URL Parameters

Load the app with query parameters:

| Parameter | Values | Default | Behavior |
| --- | --- | --- | --- |
| `app` | `lulu`, `sakina`, `hasem`, `default` | *(required)* | Missing shows `يرجى تحديد التطبيق عبر ?app=`. Unknown falls back to `default` with a subtle notice. |
| `theme` | `dark`, `light` | `dark` | Initial color theme (users can toggle live from the header). |
| `lang` | `ar`, `en` | `ar` | UI language and direction (`rtl` for `ar`, `ltr` for `en`). |

Example:

```text
https://your-site.pages.dev/?app=sakina&theme=dark&lang=ar
```

## Gateway Connection

Configured in `src/config.ts`:

```ts
export const GATEWAY_URL = "https://eco-gateway.logicart.workers.dev";
```

Requests are sent via `POST ${GATEWAY_URL}/chat`:

```json
{
  "appId": "lulu",
  "messages": [{ "role": "user", "content": "مرحباً" }],
  "systemPrompt": "..."
}
```

- Only the last 20 messages are sent to keep requests small.
- Up to 50 messages per `appId` are persisted in `localStorage` under `eco_chat_<appId>`.
- All assistant output is rendered strictly as plain text (never `dangerouslySetInnerHTML`).

## Adding New Apps

Add an entry to `APP_CONFIG` in `src/appConfig.ts`:

```ts
myApp: {
  name: "My App",
  welcome: "Welcome! How can I help?",
  systemPrompt: "You are a concise, helpful assistant.",
  accent: "#2563eb",
}
```

## Local Development

```bash
npm install
npm run dev
npm test
npm run typecheck
npm run build
```

## Deploy to Cloudflare Workers & Pages (via GitHub)

This repository is configured with `wrangler.toml` to deploy `./dist` as static assets with SPA fallback (`not_found_handling = "single-page-application"`).

1. Push this repository to GitHub (`LogicArt-dev/eco-chat`).
2. In the **Cloudflare Dashboard**, go to **Workers & Pages → Create → Import a repository**.
3. Select `LogicArt-dev/eco-chat`.
4. Cloudflare will detect `wrangler.toml` automatically:
   - **Build command**: `npm run build`
   - **Output directory**: `./dist` (configured in `wrangler.toml`)

No backend code, environment variables, or secrets are required.

## License

MIT — see [LICENSE](./LICENSE).
