"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.K_SERVICE ? "0.0.0.0" : "127.0.0.1";
const INDEX_PATH = path.join(__dirname, "index.html");
const ABOUT_PATH = path.join(__dirname, "about.html");

let cachedIndexHtml = null;
function getIndexHtml() {
  if (!cachedIndexHtml || !process.env.K_SERVICE) {
    cachedIndexHtml = fs.readFileSync(INDEX_PATH, "utf8");
  }
  return cachedIndexHtml;
}

let cachedAboutHtml = null;
function getAboutHtml() {
  if (!cachedAboutHtml || !process.env.K_SERVICE) {
    cachedAboutHtml = fs.readFileSync(ABOUT_PATH, "utf8");
  }
  return cachedAboutHtml;
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  if (urlPath === "/healthz") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size }));
    return;
  }
  if (urlPath === "/" || urlPath === "/index.html") {
    try {
      const html = getIndexHtml();
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-cache"
      });
      res.end(html);
    } catch (err) {
      res.writeHead(500, { "Content-Type": "text/plain" });
      res.end("Failed to load game");
    }
    return;
  }
  if (urlPath === "/about" || urlPath === "/about/" || urlPath === "/about.html") {
    try {
      const html = getAboutHtml();
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-cache"
      });
      res.end(html);
    } catch (err) {
      res.writeHead(500, { "Content-Type": "text/plain" });
      res.end("Failed to load About page");
    }
    return;
  }
  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not found");
});

/* ============================================================================
 * EPHEMERAL REAL-TIME MULTIPLAYER ROOM MANAGER (2-4 PLAYERS + AI FILL)
 * ============================================================================ */
const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 16 * 1024 });

const rooms = new Map(); // code -> Room
let nextClientId = 1;
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateCode() {
  for (let attempt = 0; attempt < 40; attempt++) {
    let code = "";
    for (let i = 0; i < 4; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return String(Date.now()).slice(-4);
}

function cleanName(raw, fallback) {
  const s = String(raw || "").trim().replace(/[^a-zA-Z0-9 _-]/g, "").slice(0, 16);
  return s || fallback;
}

function sendJson(ws, msg) {
  if (ws && ws.readyState === 1) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcast(room, msg, excludeId = null) {
  const raw = JSON.stringify(msg);
  for (const p of room.players.values()) {
    if (p.id !== excludeId && p.ws && p.ws.readyState === 1) {
      p.ws.send(raw);
    }
  }
}

function firstFreeCell(room) {
  const taken = new Set();
  for (const p of room.players.values()) taken.add(p.cellIdx);
  for (let i = 0; i < 4; i++) {
    if (!taken.has(i)) return i;
  }
  return 0;
}

function serializeRoom(room) {
  return {
    code: room.code,
    isPublic: room.isPublic,
    hostId: room.hostId,
    state: room.state,
    seed: room.seed,
    players: Array.from(room.players.values()).map(p => ({
      id: p.id,
      name: p.name,
      cellIdx: p.cellIdx,
      finished: p.finished,
      finishTime: p.finishTime,
      bestLap: p.bestLap,
      rbcHits: p.rbcHits
    }))
  };
}

function broadcastRoomState(room) {
  broadcast(room, { type: "room_update", room: serializeRoom(room) });
}

function leaveCurrentRoom(client) {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  room.players.delete(client.id);
  room.lastActive = Date.now();

  if (room.players.size === 0) {
    rooms.delete(room.code);
    return;
  }

  // Migrate host if host left
  if (room.hostId === client.id) {
    const nextHost = room.players.values().next().value;
    room.hostId = nextHost.id;
  }
  broadcast(room, { type: "peer_left", peerId: client.id, hostId: room.hostId });
  broadcastRoomState(room);
}

function joinRoom(client, room, preferredCell) {
  leaveCurrentRoom(client);
  if (room.players.size >= 4) {
    sendJson(client.ws, { type: "error", message: "Room is full (4/4 players)." });
    return;
  }
  if (room.state !== "lobby") {
    sendJson(client.ws, { type: "error", message: "Race already in progress. Try again after the race!" });
    return;
  }

  let cellIdx = firstFreeCell(room);
  if (Number.isInteger(preferredCell) && preferredCell >= 0 && preferredCell < 4) {
    const taken = Array.from(room.players.values()).some(p => p.cellIdx === preferredCell);
    if (!taken) cellIdx = preferredCell;
  }

  const player = {
    id: client.id,
    name: client.name,
    cellIdx,
    ws: client.ws,
    finished: false,
    finishTime: 0,
    bestLap: 0,
    rbcHits: 0
  };
  room.players.set(client.id, player);
  room.lastActive = Date.now();
  client.roomCode = room.code;

  sendJson(client.ws, {
    type: "joined",
    clientId: client.id,
    room: serializeRoom(room)
  });
  broadcastRoomState(room);
}

wss.on("connection", (ws) => {
  const client = {
    id: "p" + (nextClientId++),
    name: "Cell-" + Math.floor(10 + Math.random() * 89),
    roomCode: null,
    ws,
    alive: true
  };

  ws.on("pong", () => { client.alive = true; });

  sendJson(ws, { type: "welcome", clientId: client.id });

  ws.on("message", (buf) => {
    let msg;
    try {
      msg = JSON.parse(buf.toString("utf8"));
    } catch {
      return;
    }
    if (!msg || typeof msg.type !== "string") return;

    if (msg.type === "create") {
      client.name = cleanName(msg.name, client.name);
      const code = generateCode();
      const room = {
        code,
        isPublic: !!msg.isPublic,
        hostId: client.id,
        state: "lobby",
        seed: Math.floor(Math.random() * 1e9),
        players: new Map(),
        lastActive: Date.now()
      };
      rooms.set(code, room);
      joinRoom(client, room, msg.cellIdx);
      return;
    }

    if (msg.type === "quick") {
      client.name = cleanName(msg.name, client.name);
      let target = null;
      for (const r of rooms.values()) {
        if (r.isPublic && r.state === "lobby" && r.players.size < 4) {
          target = r;
          break;
        }
      }
      if (!target) {
        const code = generateCode();
        target = {
          code,
          isPublic: true,
          hostId: client.id,
          state: "lobby",
          seed: Math.floor(Math.random() * 1e9),
          players: new Map(),
          lastActive: Date.now()
        };
        rooms.set(code, target);
      }
      joinRoom(client, target, msg.cellIdx);
      return;
    }

    if (msg.type === "join") {
      client.name = cleanName(msg.name, client.name);
      const code = String(msg.code || "").trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        sendJson(ws, { type: "error", message: `Room "${code}" not found.` });
        return;
      }
      joinRoom(client, room, msg.cellIdx);
      return;
    }

    if (msg.type === "leave") {
      leaveCurrentRoom(client);
      return;
    }

    const room = client.roomCode ? rooms.get(client.roomCode) : null;
    if (!room) return;
    room.lastActive = Date.now();
    const me = room.players.get(client.id);
    if (!me) return;

    if (msg.type === "select_cell") {
      if (room.state !== "lobby") return;
      const idx = Number(msg.cellIdx);
      if (!Number.isInteger(idx) || idx < 0 || idx > 3) return;
      const takenByOther = Array.from(room.players.values()).some(p => p.id !== client.id && p.cellIdx === idx);
      if (takenByOther) return;
      me.cellIdx = idx;
      broadcastRoomState(room);
      return;
    }

    if (msg.type === "set_name") {
      me.name = cleanName(msg.name, me.name);
      client.name = me.name;
      broadcastRoomState(room);
      return;
    }

    if (msg.type === "start_race") {
      if (room.hostId !== client.id) return;
      room.state = "racing";
      room.seed = Math.floor(1 + Math.random() * 2147483640);
      for (const p of room.players.values()) {
        p.finished = false;
        p.finishTime = 0;
        p.bestLap = 0;
        p.rbcHits = 0;
      }
      broadcast(room, {
        type: "race_start",
        seed: room.seed,
        room: serializeRoom(room)
      });
      return;
    }

    if (msg.type === "return_lobby") {
      if (room.hostId !== client.id) return;
      room.state = "lobby";
      for (const p of room.players.values()) {
        p.finished = false;
        p.finishTime = 0;
      }
      broadcastRoomState(room);
      return;
    }

    if (msg.type === "state") {
      // Relay compact racer state to peers in room
      if (room.state !== "racing") return;
      broadcast(room, {
        type: "peer_state",
        from: client.id,
        racers: msg.racers
      }, client.id);
      return;
    }

    if (msg.type === "event") {
      if (room.state !== "racing") return;
      if (msg.kind === "finish") {
        me.finished = true;
        me.finishTime = Number(msg.finishTime) || 0;
        me.bestLap = Number(msg.bestLap) || 0;
        me.rbcHits = Number(msg.rbcHits) || 0;
        const allDone = Array.from(room.players.values()).every(p => p.finished);
        if (allDone) room.state = "finished";
      }
      broadcast(room, {
        type: "peer_event",
        from: client.id,
        kind: msg.kind,
        data: msg.data || null,
        finishTime: msg.finishTime,
        bestLap: msg.bestLap,
        rbcHits: msg.rbcHits,
        cellIdx: msg.cellIdx
      }, client.id);
      if (msg.kind === "finish") {
        broadcastRoomState(room);
      }
    }
  });

  ws.on("close", () => {
    leaveCurrentRoom(client);
  });
});

// Keep WebSocket connections alive behind Cloud Run's load balancer + sweep stale rooms
const heartbeat = setInterval(() => {
  const now = Date.now();
  for (const ws of wss.clients) {
    if (ws.readyState !== 1) continue;
    ws.ping();
  }
  for (const [code, room] of rooms.entries()) {
    if (room.players.size === 0 || now - room.lastActive > 30 * 60 * 1000) {
      rooms.delete(code);
    }
  }
}, 25000);
heartbeat.unref();

server.listen(PORT, HOST, () => {
  console.log(`Cell Racer server listening at http://localhost:${PORT}`);
});
