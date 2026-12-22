# LogicArt Family Bus — Standard Intents & Envelope Schema (v2.1.0)

CDN URL:

```text
https://eco-chat.logicart.workers.dev/sdk/logicart-bus.js
```

Relay Gateway:

```text
https://eco-gateway.logicart.workers.dev
```

## Transport & Routing Architecture

1. **Cross-Origin Durable Object Relay (Primary for different subdomains/origins)**
   - Apps on separate origins (e.g. `bari.logicart.workers.dev` ↔ `lamsa.logicart.workers.dev`) **always** communicate through `GATEWAY`:
     - `POST /bus/announce` — registers `{ app, name, capabilities, listensTo, origin, ts }` on `bus.init(manifest)` and `bus.announce()`.
     - `POST /bus/relay` — delivers cross-origin, unknown-target, and broadcast (`"*"`) envelopes.
     - `GET /bus/poll?app=<id>&since=<lastTs>&_t=<random>` — polls every **2000ms**; pauses when `document.hidden` is `true`, polls immediately and resets the interval when visible again.
     - `GET /bus/intent?id=<intentId>` — fetches a single intent directly (used by deep-link launches and `bus.fetchIntent(intentId)`).
     - `POST /bus/confirm` — records `{ intentId, confirmed, from, to, ts }` for confirmation handshakes.
   - `lastTs` is cached in memory and `sessionStorage` (`logicart_bus_last_ts_v1:<app>`) so page refreshes do not miss recent intents.
   - All fetches retry once on HTTP `5xx` or network error. Service workers **never** cache `/bus/*`.
2. **Same-Origin Offline BroadcastChannel (`logicart_bus_v1`)**
   - Used for same-origin tabs/windows and any target known to be same-origin (populated automatically when peers announce via BroadcastChannel or via `manifest.sameOriginApps`).
   - Broadcast (`to: "*"`) intents emit on **both** `BroadcastChannel` and `POST /bus/relay`.
3. **Iframe `window.postMessage` Bridge**
   - Automatically enabled when `window.parent !== window` (or when child frames exist), bridging embedded apps with their parent hub or child iframes using a versioned packet marker (`__logicartBusV2`).
   - Safe for same-origin or same-hub embedding; cross-origin standalone tabs rely on the Durable Object relay instead.
4. **Offline Queue**
   - Failed cross-origin relay emits with `offlineCapable: true` are stored in `localStorage("logicart_bus_queue_v1")` and flushed automatically on the next poll, `online` event, or `visibilitychange` visible event.

## Envelope Schema

```json
{
  "id": "uuid-or-unique-id",
  "from": "bari",
  "to": "lamsa",
  "type": "cleanup.request",
  "payload": {},
  "requiresConfirm": true,
  "priority": "normal",
  "ts": 1734825600000,
  "ttl": 60000,
  "offlineCapable": true
}
```

| Field | Type | Description |
| --- | --- | --- |
| `id` | `string` | Unique intent ID (LRU deduplicated across last 500 IDs). |
| `from` | `string` | Sender app ID. |
| `to` | `string \| "*"` | Target app ID or `"*"` broadcast. |
| `type` | `string` | Namespaced intent type. |
| `payload` | `object` | Structured JSON payload. |
| `requiresConfirm` | `boolean` | If `true`, receiving app must call `bus.confirm(intent.id, true \| false)` before acting. |
| `priority` | `"low" \| "normal" \| "high" \| "critical"` | Dispatch priority hint. |
| `ts` | `number` | Creation timestamp (ms since epoch). |
| `ttl` | `number` | Time-to-live (ms). Dropped if `ts + ttl < Date.now()`. |
| `offlineCapable` | `boolean` | If `true`, queued in `localStorage("logicart_bus_queue_v1")` when offline/relay fails. |

## Reserved System Intents

| Type | Direction | Payload |
| --- | --- | --- |
| `bus.announce` | `app -> *` | `{ app, name, capabilities: [], listensTo: [], origin, ts }` |
| `bus.response` | `target -> sender` | `{ replyTo, data }` |
| `bus.ack` | `target -> sender` | `{ replyTo, data }` (legacy alias accepted by `bus.request`) |
| `bus.confirm` | `target -> sender` | `{ intentId, replyTo, confirmed: boolean, from }` |
| `bus.error` | `target -> sender` | `{ replyTo, code, message }` |
| `confirm.request` | `target -> source & local UI` | `{ intentId, targetType, from, to, payload }` |

## Full Cleanup Handshake Sequence (`bari` ↔ `lamsa`)

```text
bari.logicart.workers.dev              eco-gateway (DO)              lamsa.logicart.workers.dev
         |                                     |                                 |
         |-- POST /bus/relay ----------------->|                                 |
         |   cleanup.request (requiresConfirm) |                                 |
         |                                     |<-- GET /bus/poll?app=lamsa -----|
         |                                     |--- cleanup.request ------------>|
         |                                     |                                 | [User approves/declines]
         |                                     |<-- POST /bus/confirm -----------|
         |                                     |    { intentId, confirmed }      |
         |                                     |<-- POST /bus/relay -------------|
         |                                     |    bus.confirm -> bari          |
         |<-- GET /bus/poll?app=bari ----------|                                 |
         |--- bus.confirm (confirmed: true)    |                                 |
         |                                     |                                 | [Executes cleanup]
         |                                     |<-- POST /bus/relay -------------|
         |                                     |    cleanup.done -> bari         |
         |<-- GET /bus/poll?app=bari ----------|                                 |
         |--- cleanup.done ({ freedMB, ... })  |                                 |
```

Step-by-step:

1. **Bari** emits `cleanup.request` to `"lamsa"` with `requiresConfirm: true` and `{ sizeMB, paths }`.
2. **Lamsa** receives it via `/bus/poll` (or `BroadcastChannel`/`postMessage` when same-origin/embedded).
   - If Lamsa listens to `confirm.request`, the SDK holds `cleanup.request` until `bus.confirm(intentId, true)` is called.
   - If Lamsa listens directly to `cleanup.request`, the handler receives `(payload, env)` and **must** call `bus.confirm(env.id, true | false)` before acting.
3. Calling `bus.confirm(id, true | false)` executes **both**:
   - `POST /bus/confirm` with `{ intentId: id, confirmed, from: appId, to, ts }`.
   - Relay (and local) event `bus.confirm` sent to the source app (`bari`) with `{ intentId, replyTo: intentId, confirmed, from: appId }`.
4. **Bari** receives `bus.confirm` via `bus.on("bus.confirm", ...)` (or resolves/rejects `bus.request()`).
5. When `confirmed === true`, **Lamsa** runs the cleanup and emits `cleanup.done` back to `"bari"` with `{ freedMB, paths }`.
6. If `confirmed === false`, **Lamsa** skips cleanup; **Bari** receives `bus.confirm` with `confirmed: false` (and `bus.request()` rejects with `code: "denied"`). Confirmation waits **do not auto-expire** in the receiving app—the receiving app's UI controls when the user confirms or declines.

## Deep-Link Flow (`?from=<app>&intent=<id>`)

When a sender opens a target app directly via URL (for example, `bari` launches `https://lamsa.logicart.workers.dev/?from=bari&intent=<id>`):

```text
bari.logicart.workers.dev              eco-gateway (DO)              lamsa.logicart.workers.dev/?from=bari&intent=<id>
         |                                     |                                 |
         |-- POST /bus/relay ----------------->|                                 |
         |   cleanup.request (id = <id>)       |                                 |
         |-- opens lamsa/?from=bari&intent=<id> -------------------------------->|
         |                                     |                                 | [bus.init() parses ?intent=<id>]
         |                                     |<-- GET /bus/intent?id=<id> -----|
         |                                     |--- intent object -------------->|
         |                                     |                                 | [Triggers bus.on("cleanup.request")]
         |                                     |                                 | (even if already delivered/polled;
         |                                     |                                 |  no auto-expiry timeout)
         |                                     |                                 | [User confirms/declines in UI]
         |                                     |<-- POST /bus/confirm -----------|
         |                                     |<-- POST /bus/relay -------------|
         |                                     |    bus.confirm -> bari          |
         |                                     |<-- POST /bus/relay -------------|
         |                                     |    cleanup.done -> bari         |
         |<-- GET /bus/poll?app=bari ----------|                                 |
         |--- bus.confirm + cleanup.done       |                                 |
```

1. **Bari** emits `cleanup.request` (obtaining `intentId`) and opens `https://lamsa.logicart.workers.dev/?from=bari&intent=<id>`.
2. On `bus.init(manifest)`, **Lamsa** detects `?intent=<id>` (and optional `?from=`), immediately calls `bus.fetchIntent(id)` against `GET /bus/intent?id=<id>`, and keeps polling `/bus/poll` every 2000ms for any new intents.
3. If the intent is found, **Lamsa** dispatches it directly to `bus.on("cleanup.request", ...)` listeners **even if it was already delivered or polled** earlier, storing it in `pendingConfirms` without auto-expiring.
4. Once the user acts in Lamsa's UI, **Lamsa** calls `bus.confirm(id, true | false)` (POSTs `/bus/confirm` and relays `bus.confirm` back to `bari`) and, if approved, executes cleanup and emits `cleanup.done` to `bari`.

## PostMessage & Iframe Bridge Notes

- When an app runs inside an `<iframe>` (`window.parent !== window`), the SDK automatically forwards intents via `window.postMessage` to its parent window and any child frames.
- Messages are wrapped with `{ __logicartBusV2: 1, envelope }` so unrelated `postMessage` traffic is ignored.
- Cross-origin apps running in **separate browser tabs** do not share `window.parent` or `BroadcastChannel`; they rely entirely on the `eco-gateway` Durable Object relay (`/bus/relay` + `/bus/poll`).

## Public API

- `bus.init(manifest)` — initializes channels, registers `POST /bus/announce`, restores `lastTs` from `sessionStorage`, flushes offline queue, and starts 2000ms polling.
- `bus.announce(info)` — announces capabilities locally and to `POST /bus/announce`.
- `bus.emit(intent)` — returns `intentId`; routes via BroadcastChannel (same-origin), `postMessage` (iframe), and/or `POST /bus/relay` (cross-origin/broadcast).
- `bus.on(type, handler)` — returns unsubscribe function.
- `bus.off(type, handler)` — removes handler.
- `bus.request(intent, timeoutMs = 10000)` — waits for matching `bus.response`, `bus.ack`, `bus.confirm`, or `bus.error`; rejects with `err.code === "timeout"` on timeout.
- `bus.respond(intentId, payload, toApp?)` — sends `bus.response` reply.
- `bus.confirm(intentId, bool)` — sends `POST /bus/confirm` and relays `bus.confirm` back to the source app (receiving app confirmation waits do not auto-expire).
- `bus.fetchIntent(intentId)` — fetches a single intent from `GET /bus/intent?id=<intentId>` and returns the parsed intent object or `null`.
- `bus.capabilities()` — returns discovered app capability registry.
- `bus.status()` — returns `{ app, channel, online, lastTs, queueLength, iframeBridge, sameOriginApps }`.
- `bus.debug(enable?)` — toggles `[LogicArtBus]` `console.debug` logs (when boolean passed) and returns diagnostic snapshot.
- `bus.clearQueue()` — clears persisted offline outbound queue.

## Standard Intent Catalog

### Bari ↔ Lamsa (Storage & Cleanup)

| From | To | Type | Payload |
| --- | --- | --- | --- |
| `bari` | `lamsa` | `cleanup.request` | `{ sizeMB, paths }` |
| `lamsa` | `bari` | `bus.confirm` | `{ intentId, replyTo, confirmed, from }` |
| `lamsa` | `bari` | `cleanup.done` | `{ freedMB, paths }` |
| `bari` | `lamsa` | `storage.stats.request` | `{}` |
| `lamsa` | `bari` | `storage.stats.response` | `{ totalMB, tempMB, freeMB }` |

### Wamda ↔ Nasaq ↔ Mawqiz (Notes, Missions & Reminders)

| From | To | Type | Payload |
| --- | --- | --- | --- |
| `wamda` | `nasaq` | `note.toMission` | `{ noteId, title, date, time, notes }` |
| `nasaq` | `wamda` | `mission.created` | `{ missionId, noteId, date, time }` |
| `nasaq` | `mawqiz` | `mission.reminder.create` | `{ missionId, title, whenISO }` |
| `mawqiz` | `nasaq` | `reminder.created` | `{ reminderId, missionId, whenISO }` |
