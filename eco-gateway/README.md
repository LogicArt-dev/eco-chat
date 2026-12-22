# eco-gateway

Self-contained Cloudflare Worker AI gateway with **zero runtime dependencies**, dynamic model discovery, multi-key rotation, and automatic failover across **7 providers**.

Public Worker URL:

```text
https://eco-gateway.logicart.workers.dev
```

## Provider Priority Order

Unconfigured (empty or missing) providers are skipped automatically.

1. **Gemini** (`GEMINI_KEYS`) — `gemini-2.5-flash-lite` → `gemini-2.0-flash-lite` → `gemini-2.0-flash` → `gemini-1.5-flash-8b` → `gemini-1.5-flash` → remaining non-`pro`/non-`thinking`/non-`latest`/non-`preview` `flash` models. Uses `maxOutputTokens: 800`, maps `assistant` → `model`, adds `thinkingConfig: { thinkingBudget: 0 }` only for `2.5` models, and rotates to the next Gemini model on `503` without cooling down the key.
2. **Groq** (`GROQ_KEYS`) — OpenAI-compatible (`/openai/v1`), prefers `llama-3.3-70b-versatile`, `llama-3.1-8b-instant`, `openai/gpt-oss-20b`, `openai/gpt-oss-120b`, `qwen/qwen3-32b`.
3. **Mistral** (`MISTRAL_KEYS`) — OpenAI-compatible (`/v1`), prefers `mistral-small-latest`, `open-mistral-nemo`, `pixtral-12b-2409`.
4. **SambaNova** (`SAMBANOVA_KEYS`) — OpenAI-compatible (`/v1`), prefers `Meta-Llama-3.1-8B-Instruct`, `Llama-3.3-70B-Instruct`, `Meta-Llama-3.3-70B-Instruct`.
5. **Z.ai** (`ZAI_KEYS`) — OpenAI-compatible (`/api/paas/v4`), prefers `glm-4.5-flash`, `glm-4-flash`, `glm-4-air` (falls back directly to `glm-4.5-flash` → `glm-4-flash` if `/models` is unavailable).
6. **Cohere** (`COHERE_KEYS`) — Cohere v2 API (`/v2/chat`), prefers `command-a-03-2025`, `command-r-plus-08-2024`, `command-r7b-12-2024`, `command-r` (discovered via `/v1/models`).
7. **OpenRouter** (`OPENROUTER_KEYS`) — OpenAI-compatible (`/api/v1`), public free model catalog cached per provider for 6 hours, prefers `deepseek/deepseek-chat-v3-0324:free`, `google/gemma-3-27b-it:free`, `qwen/qwen-2.5-72b-instruct:free`, `meta-llama/llama-3.3-70b-instruct:free`. Sends `HTTP-Referer: https://eco-chat.logicart.workers.dev` and `X-Title: EcoEcosystem`. On `429`, cools down the failed model for 30s and rotates to the next free fallback model.

## Timeout, Cooldown & Security

- Upstream timeout: **25s** (`AbortSignal.timeout(25000)`).
- Model discovery cache: **6 hours** in memory.
- HTTP `503` (high demand) / `504` / timeout: **no cooldown** — fail over immediately within the same request.
- HTTP `429`: cooldown key **20 seconds** (OpenRouter model/key fallback cooldown: **30 seconds**).
- HTTP `401` / `403`: mark key invalid for **1 hour**.
- Rate limits: `100 req/min` per IP (`cf-connecting-ip`), `120 req/min` per `appId`, `50 KB` max body.
- API keys are never logged or returned; diagnostics redact known key prefixes and configured secrets before truncation.

## Endpoints

- `GET /health` — `{ status: "ok", providers: [...configured], totalKeys, validKeys }`
- `GET /test?token=DEBUG_TOKEN` — sends `"قل: تم الاتصال بنجاح"` through full rotation
- `POST /chat` — `{ appId, messages, systemPrompt? }` → `{ reply, provider, model, latencyMs }`
- `GET /admin/status?token=DEBUG_TOKEN` — per-provider key status (last 4 chars only, `active` | `cooldown` | `invalid`)
- `OPTIONS` — `204` with CORS headers (`Access-Control-Allow-Origin: *`)

## LogicArt Family Bus Relay Endpoints

Cross-origin / Android intent relay backed by a built-in SQLite Durable Object (`BUS_HUB` / `BusHub`) for 100% consistent sync across Worker isolates and subdomains with zero KV setup.

- `POST /bus/announce` — body `{ app, name, capabilities: [], listensTo: [], ts? }` (max `10 KB`). Upserts into SQLite `registry` with current timestamp and returns `{ status: "ok" }`.
- `GET /bus/registry` — returns active apps seen in the last 24h: `{ status: "ok", apps: [{ app, name, capabilities, listensTo, lastSeen }] }`.
- `POST /bus/relay` — body `{ id, from, to, type, payload, requiresConfirm, priority, ts, ttl }` (max `10 KB`, non-empty `id`/`from`/`to`/`type`). Inserts into SQLite `intents` (duplicate `id` ignored) and returns `{ status: "queued", intentId }`.
- `GET /bus/poll?app=<id>&since=<ts>&limit=50` — selects non-expired, undelivered intents where `(to_app = app OR to_app = '*') AND ts > since AND (ts + ttl) > now` ordered by `ts ASC`, marks direct intents `delivered = 1`, tracks per-app delivery for `'*'` broadcasts (default `120s` TTL), and returns `{ app, intents, ts }`.
- `POST /bus/confirm` — body `{ intentId, confirmed }` (max `10 KB`). Upserts into SQLite `confirmations`, marks direct intent `delivered = 1`, and returns `{ ok: true, intentId, confirmed }`.

Bus security & limits:
- `Access-Control-Allow-Origin: *` on all `/bus/*` routes (including `OPTIONS` and errors).
- Max body size: `10 KB`.
- Parameterized SQLite queries via Durable Object storage (`this.state.storage.sql`).

Durable Object binding in `wrangler.toml`:

```toml
[[durable_objects.bindings]]
name = "BUS_HUB"
class_name = "BusHub"

[[migrations]]
tag = "v1"
new_sqlite_classes = ["BusHub"]
```

## Local Verification

```bash
npm run typecheck
npm test
npm run build
```

## License

MIT — see [LICENSE](./LICENSE).
