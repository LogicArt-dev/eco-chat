/*!
 * LogicArt Family Bus SDK v1.1.0
 * Offline-first cross-app intent bus for LogicArt apps.
 * License: MIT
 * Zero dependencies.
 */
(function (root) {
  "use strict";

  var QUEUE_KEY = "logicart_bus_queue_v1";
  var BC_NAME = "logicart-family-bus-v1";
  var HUB_URL = "http://127.0.0.1:8787";
  var RELAY_BASE = "https://eco-gateway.logicart.workers.dev/bus";
  var MARKER = "__logicartBus";
  var MAX_LRU = 500;
  var MAX_QUEUE = 200;
  var DEFAULT_TTL = 60000;
  var CONFIRM_TIMEOUT = 60000;
  var POLL_INTERVAL = 3000;
  var VALID_PRIORITIES = { low: 1, normal: 1, high: 1, critical: 1 };

  var manifest = { id: "anonymous", app: "anonymous", name: "Anonymous App", capabilities: [], listensTo: [] };
  var initialized = false;
  var activeChannel = "relay";
  var bc = null;
  var msgListenerBound = false;
  var visibilityListenerBound = false;
  var hubAvailable = false;
  var hubProbePromise = null;
  var pollTimer = null;
  var flushTimer = null;
  var lastPollTs = 0;

  var seenIds = new Map(); // LRU of 500 intent IDs
  var handlers = new Map(); // type -> Set<fn>
  var pendingRequests = new Map(); // intentId -> { resolve, reject, timer, to }
  var pendingConfirms = new Map(); // intentId -> { envelope, timer, source }
  var registry = Object.create(null); // appId -> { app, name, capabilities, listensTo, lastSeen }

  function genId() {
    if (root.crypto && typeof root.crypto.randomUUID === "function") {
      return root.crypto.randomUUID();
    }
    return "lb-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  function isOnline() {
    if (typeof root.navigator !== "undefined" && typeof root.navigator.onLine === "boolean") {
      return root.navigator.onLine;
    }
    return true;
  }

  function markSeen(id) {
    if (!id) return false;
    if (seenIds.has(id)) {
      seenIds.delete(id);
      seenIds.set(id, 1);
      return true;
    }
    seenIds.set(id, 1);
    if (seenIds.size > MAX_LRU) {
      var oldest = seenIds.keys().next().value;
      seenIds.delete(oldest);
    }
    return false;
  }

  function isExpired(env) {
    if (!env || typeof env.ts !== "number" || typeof env.ttl !== "number") return false;
    return env.ts + env.ttl < Date.now();
  }

  function readQueue() {
    try {
      if (!root.localStorage) return [];
      var raw = root.localStorage.getItem(QUEUE_KEY);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function writeQueue(arr) {
    try {
      if (!root.localStorage) return;
      var trimmed = arr.length > MAX_QUEUE ? arr.slice(arr.length - MAX_QUEUE) : arr;
      root.localStorage.setItem(QUEUE_KEY, JSON.stringify(trimmed));
    } catch (_) {
      // Ignore storage quota errors
    }
  }

  function enqueue(env) {
    if (!env.offlineCapable) return;
    var q = readQueue();
    for (var i = 0; i < q.length; i++) {
      if (q[i] && q[i].id === env.id) return;
    }
    q.push(env);
    writeQueue(q);
  }

  function clearQueue() {
    try {
      if (root.localStorage) root.localStorage.removeItem(QUEUE_KEY);
    } catch (_) {
      // Ignore
    }
  }

  function normalizeManifest(m) {
    m = m || {};
    var id = String(m.id || m.app || "anonymous").trim() || "anonymous";
    return {
      id: id,
      app: id,
      name: String(m.name || id).trim(),
      capabilities: Array.isArray(m.capabilities) ? m.capabilities.slice() : [],
      listensTo: Array.isArray(m.listensTo) ? m.listensTo.slice() : [],
    };
  }

  function normalizeEnvelope(input) {
    input = input || {};
    var now = Date.now();
    var priority = VALID_PRIORITIES[input.priority] ? input.priority : "normal";
    return {
      id: typeof input.id === "string" && input.id ? input.id : genId(),
      from: typeof input.from === "string" && input.from ? input.from : manifest.app,
      to: typeof input.to === "string" && input.to ? input.to : "*",
      type: typeof input.type === "string" ? input.type : "",
      payload: input.payload && typeof input.payload === "object" ? input.payload : {},
      requiresConfirm: Boolean(input.requiresConfirm),
      priority: priority,
      ts: typeof input.ts === "number" && isFinite(input.ts) ? input.ts : now,
      ttl: typeof input.ttl === "number" && isFinite(input.ttl) && input.ttl >= 0 ? input.ttl : DEFAULT_TTL,
      offlineCapable: input.offlineCapable !== false,
    };
  }

  function recordCapability(entry) {
    if (!entry || typeof entry !== "object") return;
    var id = String(entry.app || entry.id || "").trim();
    if (!id || id === "__proto__" || id === "constructor" || id === "prototype") return;
    registry[id] = {
      app: id,
      name: String(entry.name || id),
      capabilities: Array.isArray(entry.capabilities) ? entry.capabilities.slice() : [],
      listensTo: Array.isArray(entry.listensTo) ? entry.listensTo.slice() : [],
      lastSeen: Date.now(),
    };
  }

  function detectChannel() {
    if (bc) return "broadcast";
    if (typeof root.window !== "undefined" && root.window.parent && root.window.parent !== root.window) {
      return "postMessage";
    }
    if (root.Capacitor && hubAvailable) return "capacitor";
    return "relay";
  }

  function postToFrames(env) {
    if (typeof root.window === "undefined" || typeof root.postMessage !== "function") return false;
    var packet = {};
    packet[MARKER] = 1;
    packet.envelope = env;
    var sent = false;
    try {
      if (root.window.parent && root.window.parent !== root.window) {
        root.window.parent.postMessage(packet, "*");
        sent = true;
      }
    } catch (_) {}
    try {
      var frames = root.window.frames;
      if (frames && frames.length) {
        for (var i = 0; i < frames.length; i++) {
          try {
            frames[i].postMessage(packet, "*");
            sent = true;
          } catch (_) {}
        }
      }
    } catch (_) {}
    return sent;
  }

  function sendToHub(env) {
    if (!root.Capacitor || !hubAvailable || typeof root.fetch !== "function") {
      return Promise.resolve(false);
    }
    return root
      .fetch(HUB_URL + "/bus/emit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(env),
      })
      .then(function (r) { return Boolean(r && r.ok); })
      .catch(function () {
        hubAvailable = false;
        activeChannel = detectChannel();
        return false;
      });
  }

  function sendToRelay(env) {
    if (!isOnline() || typeof root.fetch !== "function") {
      return Promise.resolve(false);
    }
    return root
      .fetch(RELAY_BASE + "/relay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(env),
      })
      .then(function (r) { return Boolean(r && r.ok); })
      .catch(function () { return false; });
  }

  function probeDarHub() {
    if (!root.Capacitor || typeof root.fetch !== "function") {
      return Promise.resolve(false);
    }
    if (hubProbePromise) return hubProbePromise;
    var ctrl = typeof root.AbortController === "function" ? new root.AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 1200) : null;
    hubProbePromise = root
      .fetch(HUB_URL + "/health", ctrl ? { signal: ctrl.signal } : undefined)
      .then(function (r) {
        hubAvailable = Boolean(r && r.ok);
        activeChannel = detectChannel();
        if (hubAvailable) {
          flushQueue();
          pollRemote();
        }
        return hubAvailable;
      })
      .catch(function () {
        hubAvailable = false;
        activeChannel = detectChannel();
        return false;
      })
      .finally(function () {
        if (timer) clearTimeout(timer);
        hubProbePromise = null;
      });
    return hubProbePromise;
  }

  function dispatchLocal(env) {
    var set = handlers.get(env.type);
    if (set) {
      set.forEach(function (fn) {
        try {
          fn(env.payload, env);
        } catch (_) {}
      });
    }
    var wild = handlers.get("*");
    if (wild) {
      wild.forEach(function (fn) {
        try {
          fn(env.payload, env);
        } catch (_) {}
      });
    }
  }

  function handleReply(env) {
    var replyTo = env.payload && env.payload.replyTo;
    if (!replyTo || !pendingRequests.has(replyTo)) return;
    var entry = pendingRequests.get(replyTo);
    pendingRequests.delete(replyTo);
    clearTimeout(entry.timer);
    if (env.type === "bus.error") {
      var err = new Error((env.payload && env.payload.message) || "Bus request error");
      err.code = (env.payload && env.payload.code) || "BUS_ERROR";
      err.payload = env.payload;
      entry.reject(err);
    } else {
      entry.resolve(env.payload && "data" in env.payload ? env.payload.data : env.payload);
    }
  }

  function sendError(target, replyTo, code, message) {
    emit({
      to: target || "*",
      type: "bus.error",
      priority: "high",
      offlineCapable: false,
      payload: { replyTo: replyTo, code: code, message: message },
    });
  }

  function handleIncoming(raw, source) {
    if (!raw || typeof raw !== "object" || !raw.type) return;
    var env = normalizeEnvelope(raw);
    if (isExpired(env)) return;
    if (markSeen(env.id)) return;

    if (env.type === "bus.announce") {
      recordCapability(env.payload);
    }

    if (env.to !== "*" && env.to !== manifest.app) {
      return;
    }

    if (env.type === "bus.ack" || env.type === "bus.error") {
      handleReply(env);
      dispatchLocal(env);
      return;
    }

    if (env.requiresConfirm && env.type !== "confirm.request") {
      var timer = setTimeout(function () {
        if (!pendingConfirms.has(env.id)) return;
        pendingConfirms.delete(env.id);
        sendError(env.from, env.id, "CONFIRM_TIMEOUT", "Confirmation timed out after 60s");
      }, CONFIRM_TIMEOUT);
      var hasConfirmListener = Boolean(handlers.has("confirm.request") && handlers.get("confirm.request").size > 0);
      var confirmEntry = { envelope: env, timer: timer, source: source, dispatched: false };
      pendingConfirms.set(env.id, confirmEntry);

      // Notify source app that confirmation is awaiting user action
      emit({
        to: env.from,
        type: "confirm.request",
        priority: "high",
        offlineCapable: false,
        payload: {
          intentId: env.id,
          targetType: env.type,
          from: env.from,
          to: manifest.app,
          payload: env.payload,
        },
      });

      // Notify local confirm.request listeners so UI can call bus.confirm(intentId, true|false)
      dispatchLocal({
        id: env.id + ":confirm",
        from: env.from,
        to: manifest.app,
        type: "confirm.request",
        priority: env.priority,
        requiresConfirm: false,
        ts: Date.now(),
        ttl: CONFIRM_TIMEOUT,
        offlineCapable: false,
        payload: {
          intentId: env.id,
          targetType: env.type,
          from: env.from,
          to: manifest.app,
          payload: env.payload,
        },
      });

      // If no local confirm.request handler is registered, deliver the intent
      // directly so target handlers (e.g. bus.on("cleanup.request")) still run
      // and can call bus.confirm(env.id, true|false) without double-dispatch.
      if (!hasConfirmListener && pendingConfirms.has(env.id) && !confirmEntry.dispatched) {
        confirmEntry.dispatched = true;
        dispatchLocal(env);
      }
      return;
    }

    dispatchLocal(env);
  }

  function deliver(env) {
    var localSent = false;

    // 1. BroadcastChannel (same-origin tabs/iframes, offline-first)
    if (bc) {
      try {
        bc.postMessage(env);
        localSent = true;
      } catch (_) {}
    }

    // 2. window.postMessage (parent/child iframes, same or cross-origin)
    if (postToFrames(env)) {
      localSent = true;
    }

    // 3. Capacitor -> Dar Hub (127.0.0.1:8787)
    var remotePromise = Promise.resolve(false);
    if (root.Capacitor && hubAvailable) {
      remotePromise = sendToHub(env);
    } else if (!localSent && isOnline()) {
      // 4. Online fetch relay fallback (only when no local/hub channel is available)
      remotePromise = sendToRelay(env);
    }

    if (!localSent && !isOnline() && env.offlineCapable) {
      enqueue(env);
    } else if (!localSent && env.offlineCapable) {
      remotePromise.then(function (ok) {
        if (!ok) enqueue(env);
      });
    }

    activeChannel = detectChannel();
    return localSent;
  }

  function flushQueue() {
    var q = readQueue();
    if (!q.length) return;
    var remaining = [];
    var canSendLocal = Boolean(bc) || (typeof root.window !== "undefined" && root.window.parent !== root.window);
    for (var i = 0; i < q.length; i++) {
      var env = q[i];
      if (!env || isExpired(env)) continue;
      if (canSendLocal || hubAvailable || isOnline()) {
        deliver(env);
      } else {
        remaining.push(env);
      }
    }
    writeQueue(remaining);
  }

  function startPolling() {
    if (pollTimer) return;
    if (root.document && root.document.hidden === true) return;
    pollTimer = setInterval(pollRemote, POLL_INTERVAL);
    if (pollTimer && pollTimer.unref) pollTimer.unref();
  }

  function stopPolling() {
    if (!pollTimer) return;
    clearInterval(pollTimer);
    pollTimer = null;
  }

  function pollRemote() {
    if (root.document && root.document.hidden === true) return;
    if (typeof root.fetch !== "function") return;
    var url = null;
    if (root.Capacitor && hubAvailable) {
      url = HUB_URL + "/bus/poll?app=" + encodeURIComponent(manifest.app) + "&since=" + lastPollTs;
    } else if (isOnline() && activeChannel === "relay") {
      url = RELAY_BASE + "/poll?app=" + encodeURIComponent(manifest.app) + "&since=" + lastPollTs;
    }
    if (!url) return;

    root
      .fetch(url)
      .then(function (r) {
        if (!r || !r.ok) return null;
        return r.json();
      })
      .then(function (data) {
        if (!data) return;
        if (Array.isArray(data.capabilities)) {
          data.capabilities.forEach(recordCapability);
        }
        var serverTs = typeof data.lastTs === "number" && isFinite(data.lastTs)
          ? data.lastTs
          : typeof data.ts === "number" && isFinite(data.ts)
            ? data.ts
            : 0;
        var maxTs = lastPollTs;
        var hasItemTs = false;
        var items = Array.isArray(data) ? data : Array.isArray(data.intents) ? data.intents : [];
        for (var i = 0; i < items.length; i++) {
          var item = items[i];
          if (item && typeof item.ts === "number" && isFinite(item.ts)) {
            hasItemTs = true;
            if (item.ts > maxTs) maxTs = item.ts;
          }
          handleIncoming(item, activeChannel);
        }
        if (serverTs > maxTs) {
          maxTs = serverTs;
        }
        lastPollTs = (serverTs > 0 || hasItemTs) ? maxTs : Math.max(lastPollTs, Date.now());
      })
      .catch(function () {});
  }

  function emit(intent) {
    var env = normalizeEnvelope(intent);
    markSeen(env.id);
    deliver(env);
    return env.id;
  }

  function announce(info) {
    var m = normalizeManifest(info || manifest);
    if (info) {
      manifest = m;
    }
    recordCapability(m);
    return emit({
      to: "*",
      type: "bus.announce",
      priority: "normal",
      ttl: 300000,
      offlineCapable: true,
      payload: {
        app: m.app,
        name: m.name,
        capabilities: m.capabilities,
        listensTo: m.listensTo,
      },
    });
  }

  function on(type, handler) {
    if (typeof type !== "string" || typeof handler !== "function") {
      return function () {};
    }
    if (!handlers.has(type)) handlers.set(type, new Set());
    handlers.get(type).add(handler);
    return function unsubscribe() {
      off(type, handler);
    };
  }

  function off(type, handler) {
    var set = handlers.get(type);
    if (!set) return;
    set.delete(handler);
    if (set.size === 0) handlers.delete(type);
  }

  function respond(intentId, payload) {
    return emit({
      to: "*",
      type: "bus.ack",
      priority: "normal",
      offlineCapable: false,
      payload: {
        replyTo: intentId,
        data: payload,
      },
    });
  }

  function confirm(intentId, approved) {
    var entry = pendingConfirms.get(intentId);
    if (!entry) return false;
    pendingConfirms.delete(intentId);
    clearTimeout(entry.timer);
    var env = entry.envelope;
    if (!approved) {
      sendError(env.from, env.id, "DENIED", "User declined confirmation");
      return true;
    }
    if (!entry.dispatched) {
      entry.dispatched = true;
      dispatchLocal(env);
    }
    if (env.payload && env.payload._expectsReply) {
      respond(env.id, { confirmed: true });
    }
    return true;
  }

  function request(intent, timeoutMs) {
    var timeout = typeof timeoutMs === "number" && timeoutMs > 0 ? timeoutMs : 8000;
    var reqPayload = Object.assign({}, intent && intent.payload ? intent.payload : {}, { _expectsReply: true });
    var env = normalizeEnvelope(Object.assign({}, intent, { payload: reqPayload }));

    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () {
        if (!pendingRequests.has(env.id)) return;
        pendingRequests.delete(env.id);
        var err = new Error("Bus request timed out after " + timeout + "ms");
        err.code = "timeout";
        reject(err);
      }, timeout);

      pendingRequests.set(env.id, { resolve: resolve, reject: reject, timer: timer, to: env.to });
      markSeen(env.id);
      deliver(env);
    });
  }

  function capabilities() {
    var out = {};
    var keys = Object.keys(registry);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      out[k] = Object.assign({}, registry[k]);
    }
    return out;
  }

  function status() {
    var ch = initialized ? activeChannel : (typeof root.BroadcastChannel === "function" ? "broadcast" : detectChannel());
    return {
      channel: ch,
      online: isOnline(),
    };
  }

  function init(appManifest) {
    if (appManifest) {
      manifest = normalizeManifest(appManifest);
      recordCapability(manifest);
    }

    if (!initialized) {
      initialized = true;

      if (typeof root.BroadcastChannel === "function") {
        try {
          bc = new root.BroadcastChannel(BC_NAME);
          bc.onmessage = function (e) {
            handleIncoming(e && e.data, "broadcast");
          };
        } catch (_) {
          bc = null;
        }
      }

      if (!msgListenerBound && typeof root.addEventListener === "function") {
        msgListenerBound = true;
        root.addEventListener("message", function (e) {
          if (e && e.data && e.data[MARKER] === 1 && e.data.envelope) {
            handleIncoming(e.data.envelope, "postMessage");
          }
        });
        root.addEventListener("online", function () {
          flushQueue();
          startPolling();
          pollRemote();
        });
      }

      if (!visibilityListenerBound && root.document && typeof root.document.addEventListener === "function") {
        visibilityListenerBound = true;
        root.document.addEventListener("visibilitychange", function () {
          if (root.document.hidden === true) {
            stopPolling();
          } else {
            flushQueue();
            pollRemote();
            startPolling();
          }
        });
      }

      activeChannel = detectChannel();
      if (root.Capacitor) probeDarHub();

      flushTimer = setInterval(flushQueue, 5000);
      if (flushTimer && flushTimer.unref) flushTimer.unref();
      startPolling();
      pollRemote();
    }

    flushQueue();
    return bus;
  }

  var bus = {
    init: init,
    announce: announce,
    emit: emit,
    on: on,
    off: off,
    request: request,
    respond: respond,
    confirm: confirm,
    capabilities: capabilities,
    status: status,
    clearQueue: clearQueue,
  };

  root.LogicArtBus = bus;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = bus;
  }

  function autoBoot() {
    if (root.LOGICART_APP && typeof root.LOGICART_APP === "object") {
      init(root.LOGICART_APP);
      announce(root.LOGICART_APP);
    }
  }

  if (typeof root.document !== "undefined") {
    if (root.document.readyState === "loading") {
      root.document.addEventListener("DOMContentLoaded", autoBoot, { once: true });
    } else {
      autoBoot();
    }
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
