/*!
 * LogicArt Family Bus SDK v2.1.0
 * Cross-origin Durable Object relay + same-origin offline BroadcastChannel + deep-link intents.
 * License: MIT
 * Zero dependencies.
 */
(function (root) {
  "use strict";

  var GATEWAY = "https://eco-gateway.logicart.workers.dev";
  var BC_NAME = "logicart_bus_v1";
  var QUEUE_KEY = "logicart_bus_queue_v1";
  var LAST_TS_PREFIX = "logicart_bus_last_ts_v1:";
  var MARKER = "__logicartBusV2";
  var MAX_LRU = 500;
  var MAX_QUEUE = 200;
  var DEFAULT_TTL = 60000;
  var POLL_INTERVAL = 2000;
  var RETRY_DELAY_MS = 250;
  var VALID_PRIORITIES = { low: 1, normal: 1, high: 1, critical: 1 };

  var manifest = {
    id: "anonymous",
    app: "anonymous",
    name: "Anonymous App",
    capabilities: [],
    listensTo: [],
  };
  var initialized = false;
  var activeChannel = "relay";
  var bc = null;
  var iframeBridgeEnabled = false;
  var msgListenerBound = false;
  var onlineListenerBound = false;
  var visibilityListenerBound = false;
  var pollTimer = null;
  var flushingQueue = false;
  var debugEnabled = true;
  var lastPollTs = 0;

  var seenIds = new Map(); // LRU of 500 intent IDs
  var sameOriginApps = new Set(); // apps known to be reachable on same-origin BC
  var handlers = new Map(); // type -> Set<fn>
  var pendingRequests = new Map(); // intentId -> { resolve, reject, timer, to }
  var pendingConfirms = new Map(); // intentId -> { envelope, source, dispatched }
  var registry = Object.create(null); // appId -> { app, name, capabilities, listensTo, lastSeen, origin }

  function debugLog() {
    if (!debugEnabled || typeof console === "undefined" || typeof console.debug !== "function") return;
    var args = ["[LogicArtBus]"];
    for (var i = 0; i < arguments.length; i++) args.push(arguments[i]);
    console.debug.apply(console, args);
  }

  function currentOrigin() {
    try {
      return root.location && root.location.origin ? String(root.location.origin) : "";
    } catch (_) {
      return "";
    }
  }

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

  function isHidden() {
    return Boolean(root.document && root.document.hidden === true);
  }

  function isInIframe() {
    try {
      return Boolean(typeof root.window !== "undefined" && root.window.parent && root.window.parent !== root.window);
    } catch (_) {
      return true;
    }
  }

  function hasChildFrames() {
    try {
      return Boolean(typeof root.window !== "undefined" && root.window.frames && root.window.frames.length > 0);
    } catch (_) {
      return false;
    }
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

  function readLastTs(appId) {
    try {
      if (!root.sessionStorage) return 0;
      var raw = root.sessionStorage.getItem(LAST_TS_PREFIX + appId);
      if (!raw) return 0;
      var n = Number(raw);
      return isFinite(n) && n >= 0 ? n : 0;
    } catch (_) {
      return 0;
    }
  }

  function saveLastTs(appId, ts) {
    if (typeof ts !== "number" || !isFinite(ts) || ts < 0) return;
    lastPollTs = ts;
    try {
      if (root.sessionStorage) {
        root.sessionStorage.setItem(LAST_TS_PREFIX + appId, String(ts));
      }
    } catch (_) {
      // Ignore storage errors
    }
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
      // Ignore quota errors
    }
  }

  function enqueue(env) {
    if (!env || env.offlineCapable === false) return;
    var q = readQueue();
    for (var i = 0; i < q.length; i++) {
      if (q[i] && q[i].id === env.id) return;
    }
    q.push(env);
    writeQueue(q);
    debugLog("queued offline intent", env.type, env.id);
  }

  function clearQueue() {
    try {
      if (root.localStorage) root.localStorage.removeItem(QUEUE_KEY);
    } catch (_) {
      // Ignore
    }
  }

  function fetchWithRetry(url, opts) {
    if (typeof root.fetch !== "function") {
      return Promise.reject(new Error("fetch unavailable"));
    }

    function attempt(remaining) {
      return root.fetch(url, opts).then(
        function (res) {
          if (res && res.status >= 500 && remaining > 0) {
            return new Promise(function (resolve) {
              setTimeout(function () {
                resolve(attempt(remaining - 1));
              }, RETRY_DELAY_MS);
            });
          }
          return res;
        },
        function (err) {
          if (remaining > 0) {
            return new Promise(function (resolve) {
              setTimeout(function () {
                resolve(attempt(remaining - 1));
              }, RETRY_DELAY_MS);
            });
          }
          throw err;
        }
      );
    }

    return attempt(1);
  }

  function normalizeManifest(m) {
    m = m || {};
    var id = String(m.id || m.app || "anonymous").trim() || "anonymous";
    var out = {
      id: id,
      app: id,
      name: String(m.name || id).trim(),
      capabilities: Array.isArray(m.capabilities) ? m.capabilities.slice() : [],
      listensTo: Array.isArray(m.listensTo) ? m.listensTo.slice() : [],
    };
    if (Array.isArray(m.sameOriginApps)) {
      for (var i = 0; i < m.sameOriginApps.length; i++) {
        var s = String(m.sameOriginApps[i] || "").trim();
        if (s) sameOriginApps.add(s);
      }
    }
    return out;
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
      origin: typeof input.origin === "string" ? input.origin : currentOrigin(),
    };
  }

  function recordCapability(entry) {
    if (!entry || typeof entry !== "object") return;
    var id = String(entry.app || entry.id || "").trim();
    if (!id || id === "__proto__" || id === "constructor" || id === "prototype") return;
    var origin = typeof entry.origin === "string" ? entry.origin : "";
    if (origin && origin === currentOrigin()) {
      sameOriginApps.add(id);
    }
    registry[id] = {
      app: id,
      name: String(entry.name || id),
      capabilities: Array.isArray(entry.capabilities) ? entry.capabilities.slice() : [],
      listensTo: Array.isArray(entry.listensTo) ? entry.listensTo.slice() : [],
      origin: origin,
      lastSeen: Date.now(),
    };
  }

  function isSameOriginTarget(target, envOrigin) {
    if (!target || target === "*") return false;
    if (target === manifest.app) return true;
    if (sameOriginApps.has(target)) return true;
    if (envOrigin && currentOrigin() && envOrigin === currentOrigin() && registry[target] && registry[target].origin === currentOrigin()) {
      return true;
    }
    return false;
  }

  function postToFrames(env) {
    if (typeof root.window === "undefined" || typeof root.postMessage !== "function") return false;
    var packet = {};
    packet[MARKER] = 1;
    packet.envelope = env;
    var sent = false;
    if (isInIframe()) {
      try {
        root.window.parent.postMessage(packet, "*");
        sent = true;
      } catch (_) {}
    }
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

  function postRelay(env) {
    if (!isOnline() || typeof root.fetch !== "function") {
      return Promise.resolve(false);
    }
    debugLog("relay emit", env.type, env.id, "->", env.to);
    return fetchWithRetry(GATEWAY + "/bus/relay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(env),
    })
      .then(function (r) {
        return Boolean(r && r.ok);
      })
      .catch(function (err) {
        debugLog("relay emit failed", env.id, err && err.message ? err.message : err);
        return false;
      });
  }

  function postAnnounce(info) {
    if (!isOnline() || typeof root.fetch !== "function") {
      return Promise.resolve(false);
    }
    var body = {
      app: info.app,
      name: info.name,
      capabilities: info.capabilities,
      listensTo: info.listensTo,
      origin: currentOrigin(),
      ts: Date.now(),
    };
    return fetchWithRetry(GATEWAY + "/bus/announce", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
      .then(function (r) {
        debugLog("announce sent", body.app, r ? r.status : "err");
        return Boolean(r && r.ok);
      })
      .catch(function () {
        return false;
      });
  }

  function postConfirm(intentId, confirmed, toApp) {
    if (!isOnline() || typeof root.fetch !== "function") {
      return Promise.resolve(false);
    }
    var body = {
      intentId: intentId,
      confirmed: Boolean(confirmed),
      from: manifest.app,
      to: toApp || "*",
      ts: Date.now(),
    };
    return fetchWithRetry(GATEWAY + "/bus/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
      .then(function (r) {
        return Boolean(r && r.ok);
      })
      .catch(function () {
        return false;
      });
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
    var p = env.payload || {};
    var replyTo = p.replyTo || (env.type === "bus.confirm" ? p.intentId : "");
    if (!replyTo || !pendingRequests.has(replyTo)) return;
    var entry = pendingRequests.get(replyTo);
    pendingRequests.delete(replyTo);
    clearTimeout(entry.timer);

    if (env.type === "bus.error") {
      var err = new Error(p.message || "Bus request error");
      err.code = p.code || "BUS_ERROR";
      err.payload = p;
      entry.reject(err);
      return;
    }

    if (env.type === "bus.confirm") {
      if (p.confirmed === false) {
        var denyErr = new Error("Confirmation declined");
        denyErr.code = "denied";
        denyErr.payload = p;
        entry.reject(denyErr);
      } else {
        entry.resolve(p);
      }
      return;
    }

    entry.resolve("data" in p ? p.data : p);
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

    if (source === "broadcast" && env.from) {
      sameOriginApps.add(env.from);
    }

    if (env.type === "bus.announce") {
      var announcePayload = Object.assign({}, env.payload);
      if (source === "broadcast" && !announcePayload.origin) {
        announcePayload.origin = currentOrigin();
      }
      recordCapability(announcePayload);
    }

    if (env.to !== "*" && env.to !== manifest.app) {
      return;
    }

    if (env.type === "bus.confirm") {
      debugLog("confirm received", env.payload && env.payload.intentId, env.payload && env.payload.confirmed, "from", env.from);
      handleReply(env);
      dispatchLocal(env);
      return;
    }

    if (env.type === "bus.response" || env.type === "bus.ack" || env.type === "bus.error") {
      handleReply(env);
      dispatchLocal(env);
      return;
    }

    if (env.requiresConfirm && env.type !== "confirm.request") {
      // Do NOT auto-expire confirmation wait; receiving app UI controls confirm/decline.
      var hasConfirmListener = Boolean(handlers.has("confirm.request") && handlers.get("confirm.request").size > 0);
      var confirmEntry = { envelope: env, source: source, dispatched: false };
      pendingConfirms.set(env.id, confirmEntry);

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

      dispatchLocal({
        id: env.id + ":confirm",
        from: env.from,
        to: manifest.app,
        type: "confirm.request",
        priority: env.priority,
        requiresConfirm: false,
        ts: Date.now(),
        ttl: DEFAULT_TTL,
        offlineCapable: false,
        payload: {
          intentId: env.id,
          targetType: env.type,
          from: env.from,
          to: manifest.app,
          payload: env.payload,
        },
      });

      if (!hasConfirmListener && pendingConfirms.has(env.id) && !confirmEntry.dispatched) {
        confirmEntry.dispatched = true;
        dispatchLocal(env);
      }
      return;
    }

    dispatchLocal(env);
  }

  function fetchIntent(intentId) {
    var id = String(intentId || "").trim();
    if (!id || typeof root.fetch !== "function") {
      return Promise.resolve(null);
    }
    var url = GATEWAY + "/bus/intent?id=" + encodeURIComponent(id);
    return fetchWithRetry(url, { method: "GET", cache: "no-store" })
      .then(function (r) {
        if (!r || !r.ok) return null;
        return r.json();
      })
      .then(function (data) {
        if (!data || typeof data !== "object") {
          debugLog("fetchIntent miss", id);
          return null;
        }
        var found = data.intent && typeof data.intent === "object" ? data.intent : data;
        if (!found || (!found.id && !found.type && !found.payload)) {
          debugLog("fetchIntent empty", id);
          return null;
        }
        debugLog("fetchIntent hit", id, found.type || "unknown");
        return found;
      })
      .catch(function (err) {
        debugLog("fetchIntent failed", id, err && err.message ? err.message : err);
        return null;
      });
  }

  function readDeepLinkParams() {
    try {
      var search = root.location && typeof root.location.search === "string" ? root.location.search : "";
      if (!search || search.indexOf("intent=") === -1) return null;
      if (typeof root.URLSearchParams === "function") {
        var params = new root.URLSearchParams(search);
        var intentId = String(params.get("intent") || "").trim();
        if (!intentId) return null;
        var from = String(params.get("from") || "").trim();
        return { intentId: intentId, from: from };
      }
      var match = search.match(/[?&]intent=([^&#]+)/);
      if (!match) return null;
      var fromMatch = search.match(/[?&]from=([^&#]+)/);
      return {
        intentId: decodeURIComponent(match[1].replace(/\+/g, " ")),
        from: fromMatch ? decodeURIComponent(fromMatch[1].replace(/\+/g, " ")) : "",
      };
    } catch (_) {
      return null;
    }
  }

  function handleDeepLinkIntent(deepLink) {
    if (!deepLink || !deepLink.intentId) return Promise.resolve(null);
    return fetchIntent(deepLink.intentId).then(function (raw) {
      if (!raw) return null;
      var env = normalizeEnvelope(
        Object.assign({}, raw, {
          id: raw.id || deepLink.intentId,
          from: raw.from || deepLink.from || "unknown",
          to: raw.to || manifest.app,
          type: raw.type || "cleanup.request",
        })
      );

      // Record as seen to prevent duplicate poll re-delivery, but ALWAYS dispatch
      // locally for explicit deep-link launches even if already delivered/polled.
      markSeen(env.id);

      if (env.requiresConfirm && env.type !== "confirm.request") {
        var confirmEntry = { envelope: env, source: "deeplink", dispatched: true };
        pendingConfirms.set(env.id, confirmEntry);
      }

      dispatchLocal(env);
      if (env.type !== "cleanup.request") {
        var cleanupListeners = handlers.get("cleanup.request");
        if (cleanupListeners) {
          cleanupListeners.forEach(function (fn) {
            try {
              fn(env.payload, env);
            } catch (_) {}
          });
        }
      }
      return env;
    });
  }

  function deliver(env, forceRelay) {
    var sameOrigin = isSameOriginTarget(env.to, env.origin);
    var sentLocal = false;
    var shouldBroadcast = Boolean(bc) && (sameOrigin || env.to === "*");
    var shouldPostFrames = iframeBridgeEnabled || isInIframe() || hasChildFrames();
    var shouldRelay = Boolean(forceRelay) || !sameOrigin || env.to === "*";

    // 1. Same-origin BroadcastChannel ("logicart_bus_v1")
    if (shouldBroadcast) {
      try {
        bc.postMessage(env);
        sentLocal = true;
      } catch (_) {}
    }

    // 2. window.postMessage bridge for parent/child iframes
    if (shouldPostFrames) {
      if (postToFrames(env)) {
        sentLocal = true;
      }
    }

    // 3. Cross-origin / unknown / broadcast relay via Durable Object gateway
    var relayPromise = Promise.resolve(true);
    if (shouldRelay) {
      if (!isOnline()) {
        if (env.offlineCapable) enqueue(env);
        relayPromise = Promise.resolve(false);
      } else {
        relayPromise = postRelay(env).then(function (ok) {
          if (!ok && env.offlineCapable) enqueue(env);
          return ok;
        });
      }
    } else if (!sentLocal && env.offlineCapable) {
      enqueue(env);
    }

    activeChannel = shouldRelay && !sameOrigin ? "relay" : bc ? "broadcast" : shouldPostFrames ? "postMessage" : "relay";
    return relayPromise;
  }

  function flushQueue() {
    if (flushingQueue || !isOnline()) return;
    var q = readQueue();
    if (!q.length) return;
    flushingQueue = true;
    writeQueue([]);

    var pending = [];
    for (var i = 0; i < q.length; i++) {
      var env = q[i];
      if (!env || isExpired(env)) continue;
      pending.push(env);
    }

    if (!pending.length) {
      flushingQueue = false;
      return;
    }

    Promise.all(
      pending.map(function (env) {
        return postRelay(env).then(function (ok) {
          if (!ok && !isExpired(env)) enqueue(env);
        });
      })
    ).then(
      function () {
        flushingQueue = false;
      },
      function () {
        flushingQueue = false;
      }
    );
  }

  function startPolling() {
    stopPolling();
    if (isHidden()) return;
    pollTimer = setInterval(pollRemote, POLL_INTERVAL);
    if (pollTimer && pollTimer.unref) pollTimer.unref();
  }

  function stopPolling() {
    if (!pollTimer) return;
    clearInterval(pollTimer);
    pollTimer = null;
  }

  function pollRemote() {
    if (isHidden() || !isOnline() || typeof root.fetch !== "function") return;
    flushQueue();

    var usedSince = lastPollTs;
    var cacheBust = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    var url =
      GATEWAY +
      "/bus/poll?app=" +
      encodeURIComponent(manifest.app) +
      "&since=" +
      encodeURIComponent(String(usedSince)) +
      "&_t=" +
      encodeURIComponent(cacheBust);

    fetchWithRetry(url, { method: "GET", cache: "no-store" })
      .then(function (r) {
        if (!r || !r.ok) return null;
        return r.json();
      })
      .then(function (data) {
        if (!data) return;
        if (Array.isArray(data.capabilities)) {
          data.capabilities.forEach(recordCapability);
        }
        var items = Array.isArray(data) ? data : Array.isArray(data.intents) ? data.intents : [];
        var serverTs =
          typeof data.lastTs === "number" && isFinite(data.lastTs)
            ? data.lastTs
            : typeof data.ts === "number" && isFinite(data.ts)
              ? data.ts
              : 0;
        var maxTs = lastPollTs;
        var hasItemTs = false;

        for (var i = 0; i < items.length; i++) {
          var item = items[i];
          if (item && typeof item.ts === "number" && isFinite(item.ts)) {
            hasItemTs = true;
            if (item.ts > maxTs) maxTs = item.ts;
          }
          handleIncoming(item, "relay");
        }

        if (serverTs > maxTs) maxTs = serverTs;
        var nextTs = serverTs > 0 || hasItemTs ? maxTs : Math.max(lastPollTs, Date.now());
        saveLastTs(manifest.app, nextTs);
        debugLog("poll received", items.length, "intent(s), since=" + usedSince + ", lastTs=" + nextTs);
      })
      .catch(function (err) {
        debugLog("poll failed", err && err.message ? err.message : err);
      });
  }

  function emit(intent) {
    var env = normalizeEnvelope(intent);
    markSeen(env.id);
    deliver(env, false);
    return env.id;
  }

  function announce(info) {
    var m = normalizeManifest(info || manifest);
    if (info) {
      manifest = m;
      sameOriginApps.add(m.app);
    }
    recordCapability(Object.assign({}, m, { origin: currentOrigin() }));
    postAnnounce(m);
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
        origin: currentOrigin(),
        ts: Date.now(),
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

  function respond(intentId, payload, toApp) {
    return emit({
      to: toApp || "*",
      type: "bus.response",
      priority: "normal",
      offlineCapable: false,
      payload: {
        replyTo: intentId,
        data: payload,
      },
    });
  }

  function confirm(intentId, approved) {
    var ok = Boolean(approved);
    var entry = pendingConfirms.get(intentId);
    var targetSource = entry && entry.envelope ? entry.envelope.from : "*";
    var env = entry ? entry.envelope : null;

    if (entry) {
      pendingConfirms.delete(intentId);
      if (entry.timer) clearTimeout(entry.timer);
    }

    debugLog("confirm sent", intentId, ok, "->", targetSource);
    postConfirm(intentId, ok, targetSource);

    var confirmEnv = normalizeEnvelope({
      to: targetSource,
      type: "bus.confirm",
      priority: "high",
      offlineCapable: true,
      payload: {
        intentId: intentId,
        replyTo: intentId,
        confirmed: ok,
        from: manifest.app,
      },
    });
    markSeen(confirmEnv.id);
    deliver(confirmEnv, true);

    if (env) {
      if (!ok) {
        if (env.payload && env.payload._expectsReply) {
          sendError(env.from, env.id, "DENIED", "User declined confirmation");
        }
      } else if (!entry.dispatched) {
        entry.dispatched = true;
        dispatchLocal(env);
      }
    }

    return true;
  }

  function request(intent, timeoutMs) {
    var timeout = typeof timeoutMs === "number" && timeoutMs > 0 ? timeoutMs : 10000;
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
      if (timer && timer.unref) timer.unref();

      pendingRequests.set(env.id, { resolve: resolve, reject: reject, timer: timer, to: env.to });
      markSeen(env.id);
      deliver(env, false);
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
    return {
      app: manifest.app,
      channel: initialized ? activeChannel : typeof root.BroadcastChannel === "function" ? "broadcast" : "relay",
      online: isOnline(),
      lastTs: lastPollTs,
      queueLength: readQueue().length,
      iframeBridge: iframeBridgeEnabled || isInIframe(),
      sameOriginApps: Array.from(sameOriginApps),
    };
  }

  function debug(enable) {
    if (typeof enable === "boolean") {
      debugEnabled = enable;
    }
    return Object.assign({}, status(), {
      gateway: GATEWAY,
      pollIntervalMs: POLL_INTERVAL,
      seenCount: seenIds.size,
      pendingRequests: pendingRequests.size,
      pendingConfirms: pendingConfirms.size,
      debugEnabled: debugEnabled,
    });
  }

  function init(appManifest) {
    if (appManifest) {
      manifest = normalizeManifest(appManifest);
      sameOriginApps.add(manifest.app);
      recordCapability(Object.assign({}, manifest, { origin: currentOrigin() }));
      lastPollTs = readLastTs(manifest.app);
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

      iframeBridgeEnabled = isInIframe() || hasChildFrames();

      if (!msgListenerBound && typeof root.addEventListener === "function") {
        msgListenerBound = true;
        root.addEventListener("message", function (e) {
          if (e && e.data && e.data[MARKER] === 1 && e.data.envelope) {
            handleIncoming(e.data.envelope, "postMessage");
          }
        });
      }

      if (!onlineListenerBound && typeof root.addEventListener === "function") {
        onlineListenerBound = true;
        root.addEventListener("online", function () {
          flushQueue();
          pollRemote();
          startPolling();
        });
      }

      if (!visibilityListenerBound && root.document && typeof root.document.addEventListener === "function") {
        visibilityListenerBound = true;
        root.document.addEventListener("visibilitychange", function () {
          if (isHidden()) {
            stopPolling();
          } else {
            flushQueue();
            pollRemote();
            startPolling();
          }
        });
      }
    }

    activeChannel = "relay";
    postAnnounce(manifest);
    if (bc) {
      try {
        bc.postMessage(normalizeEnvelope({
          to: "*",
          type: "bus.announce",
          priority: "normal",
          ttl: 300000,
          offlineCapable: false,
          payload: {
            app: manifest.app,
            name: manifest.name,
            capabilities: manifest.capabilities,
            listensTo: manifest.listensTo,
            origin: currentOrigin(),
            ts: Date.now(),
          },
        }));
      } catch (_) {}
    }
    flushQueue();
    var deepLink = readDeepLinkParams();
    if (deepLink) {
      handleDeepLinkIntent(deepLink);
    }
    pollRemote();
    startPolling();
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
    fetchIntent: fetchIntent,
    capabilities: capabilities,
    status: status,
    debug: debug,
    clearQueue: clearQueue,
  };

  root.LogicArtBus = bus;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = bus;
  }

  function autoBoot() {
    if (root.LOGICART_APP && typeof root.LOGICART_APP === "object") {
      init(root.LOGICART_APP);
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
