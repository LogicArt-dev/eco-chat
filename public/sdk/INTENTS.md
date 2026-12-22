# LogicArt Family Bus — Standard Intents & Envelope Schema

CDN URL:

```text
https://eco-chat.logicart.workers.dev/sdk/logicart-bus.js
```

## Channel Priority (Auto-Select)

1. **BroadcastChannel** (`logicart-family-bus-v1`) — same-origin tabs/iframes, offline-first.
2. **window.postMessage** — parent/child iframes (same or cross-origin).
3. **Capacitor bridge → Dar Hub** (`http://127.0.0.1:8787`) — local LAN/device hub when `window.Capacitor` is present and reachable.
4. **Fetch relay fallback** (`https://eco-gateway.logicart.workers.dev/bus/relay` & `/bus/poll`) — online cross-device fallback.

## Envelope Schema

```json
{
  "id": "uuid-or-unique-id",
  "from": "bari",
  "to": "lamsa",
  "type": "cleanup.request",
  "payload": {},
  "requiresConfirm": false,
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
| `requiresConfirm` | `boolean` | If `true`, target must call `bus.confirm(intentId, true \| false)` before executing (60s timeout). |
| `priority` | `"low" \| "normal" \| "high" \| "critical"` | Dispatch priority hint. |
| `ts` | `number` | Creation timestamp (ms since epoch). |
| `ttl` | `number` | Time-to-live (ms). Dropped if `ts + ttl < Date.now()`. |
| `offlineCapable` | `boolean` | If `true`, persisted in `localStorage("logicart_bus_queue_v1")` when offline and flushed automatically. |

## Reserved System Intents

| Type | Direction | Payload |
| --- | --- | --- |
| `bus.announce` | `app -> *` | `{ app, name, capabilities: [], listensTo: [] }` |
| `bus.ack` | `target -> sender` | `{ replyTo, data }` |
| `bus.error` | `target -> sender` | `{ replyTo, code, message }` |
| `confirm.request` | `target -> source & local target` | `{ intentId, targetType, from, to, payload }` |

## Confirmation Flow (`requiresConfirm: true`)

1. Sender emits or requests an intent with `requiresConfirm: true`.
2. Target receives the envelope, holds it for up to **60s**, and emits `confirm.request` back to the sender and to local target listeners.
3. Target app UI prompts the user and calls `LogicArtBus.confirm(intentId, true)` to execute or `LogicArtBus.confirm(intentId, false)` to decline (which emits `bus.error` with code `DENIED`).
4. If no decision is made within 60s, the target drops the intent and emits `bus.error` with code `CONFIRM_TIMEOUT`.

## Standard Intent Catalog

### Bari ↔ Lamsa (Storage & Cleanup)

| From | To | Type | Payload |
| --- | --- | --- | --- |
| `bari` | `lamsa` | `cleanup.request` | `{ sizeMB, paths }` |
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

## Quick Start

```html
<script>
  window.LOGICART_APP = {
    id: "nasaq",
    name: "نسق Nasaq",
    capabilities: ["missions.create"],
    listensTo: ["note.toMission", "reminder.created"]
  };
</script>
<script src="https://eco-chat.logicart.workers.dev/sdk/logicart-bus.js"></script>
<script>
  const off = LogicArtBus.on("note.toMission", (payload, env) => {
    const missionId = "m-" + Date.now();
    LogicArtBus.emit({
      to: "wamda",
      type: "mission.created",
      payload: { missionId, noteId: payload.noteId, date: payload.date, time: payload.time }
    });
    LogicArtBus.respond(env.id, { missionId });
  });
</script>
```
