import {
  FIELD_PROTOCOL, MAX_FIGHTERS, ROOM_LIMIT, MODES, STEP, createField, cleanInput, advanceField, fieldSnapshot, leaveField
} from "../../assets/ui/sengoku-field-rules.mjs";
import { STAGES } from "../../assets/ui/sengoku-field-stages.mjs";
import { playerName } from "../../assets/ui/arcade-chat-rules.mjs";
import { RUN_TOKEN } from "../../assets/ui/busho-pvp-rules.mjs";
import { FieldRatings } from "./sengoku-field-ratings.mjs";

const ORIGIN = "https://historykids.github.io";
export const FIELD_WAIT = 22000;
const MAX_CONNECTIONS = 120;
const MAX_ROOMS = 30;
const IDLE = 32000;
const PULSES = ["jump", "loot", "reload", "trigger", "use", "drop"];

export async function fieldRequest(request, env, reply) {
  if (request.headers.get("Origin") !== ORIGIN) return reply({ error: "origin-not-allowed" }, 403);
  const path = new URL(request.url).pathname;
  if (request.method === "OPTIONS") return reply({ ok: true });
  if (path === "/play/field/status" && request.method === "GET") {
    return reply({ protocol: FIELD_PROTOCOL, available: Boolean(env.SENGOKU_FIELD), capacity: MAX_FIGHTERS, roomCapacity: ROOM_LIMIT });
  }
  const board = path === "/play/field/ratings";
  if (path !== "/play/field/match" && !board) return reply({ error: "not-found" }, 404);
  if (request.method !== "GET" || (!board && request.headers.get("Upgrade")?.toLowerCase() !== "websocket")) {
    return reply({ error: "websocket-required" }, 426);
  }
  if (!env.SENGOKU_FIELD) return reply({ error: "unavailable" }, 503);
  if (env.RACING_CONNECT_LIMITER && !(await env.RACING_CONNECT_LIMITER.limit({
    key: "field:" + (request.headers.get("CF-Connecting-IP") || "anonymous")
  })).success) return reply({ error: "rate-limited" }, 429);
  const world = env.SENGOKU_FIELD;
  const result = await world.get(world.idFromName("matchmaking")).fetch(request);
  return board ? reply(await result.json(), result.status) : result;
}

export class SengokuField {
  constructor(state, { clock = Date.now, automatic = true } = {}) {
    this.clock = clock;
    this.automatic = automatic;
    this.peers = new Set();
    this.waiting = [];
    this.matches = new Set();
    this.rooms = new Map();
    this.ratingTokens = new Set();
    this.sql = state?.storage.sql;
    this.nextId = 0;
    this.nextRoom = 0;
    this.waitUntil = 0;
    this.queueState = "";
  }

  fetch(request) {
    if (request.headers.get("Origin") !== ORIGIN) return new Response(null, { status: 403 });
    const path = new URL(request.url).pathname;
    if (request.method === "GET" && path === "/internal/waiting") {
      const now = this.clock();
      const connected = peer => now - peer.seen <= IDLE;
      const rooms = [...this.rooms.values()].reduce((count, room) =>
        count + (room.match ? 0 : room.members.filter(connected).length), 0);
      return Response.json({ rating: this.waiting.filter(connected).length, rooms });
    }
    if (request.method === "GET" && path === "/play/field/ratings") {
      const authorization = request.headers.get("Authorization");
      const token = authorization?.match(/^Bearer ([0-9a-f]{32})$/)?.[1];
      if (authorization && !token) return Response.json({ error: "invalid-player" }, { status: 400 });
      return Response.json(this.ratingBoard().board(token));
    }
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return new Response(null, { status: 426 });
    if (this.peers.size >= MAX_CONNECTIONS) return new Response(null, { status: 503 });
    const [client, server] = Object.values(new WebSocketPair());
    server.accept();
    this.attach(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  attach(socket) {
    const now = this.clock();
    const peer = { socket, id: String(++this.nextId), seen: now, inputWindow: now, count: 0 };
    this.peers.add(peer);
    socket.addEventListener("message", event => this.receive(peer, event.data));
    socket.addEventListener("close", () => this.detach(peer));
    socket.addEventListener("error", () => this.detach(peer));
    this.send(peer, { type: "hello", protocol: FIELD_PROTOCOL });
    if (this.automatic) this.timer ??= setInterval(() => this.tick(), STEP * 1000);
    return peer;
  }

  send(peer, message) {
    try { peer.socket.send(typeof message === "string" ? message : JSON.stringify(message)); }
    catch { this.detach(peer); }
  }

  error(peer, reason) {
    this.send(peer, { type: "room-error", reason });
  }

  ratingBoard() {
    return this.ratingStore ??= new FieldRatings(this.sql);
  }

  detach(peer) {
    if (!this.peers.delete(peer)) return;
    if (peer.ratingToken && !peer.match) this.ratingTokens.delete(peer.ratingToken);
    this.waiting = this.waiting.filter(entry => entry !== peer);
    if (!this.waiting.length) this.waitUntil = 0;
    this.leaveRoom(peer, false);
    this.leaveMatch(peer);
    try { peer.socket.close(1000); } catch {}
    if (!this.peers.size) {
      clearInterval(this.timer);
      this.timer = null;
      this.waitUntil = 0;
      this.queueState = "";
    }
  }

  leaveMatch(peer) {
    const match = peer.match;
    if (!match) return;
    if (match.field.time < 0) match.rated = match.rated.filter(player => player !== peer);
    leaveField(match.field, peer.id);
    match.peers = match.peers.filter(entry => entry !== peer);
    peer.match = peer.fighter = null;
    if (peer.ratingToken && !match.rated.includes(peer)) this.ratingTokens.delete(peer.ratingToken);
    if (!match.peers.length) {
      for (const player of match.rated) this.ratingTokens.delete(player.ratingToken);
      this.matches.delete(match);
      if (match.room) match.room.match = null;
    }
  }

  roomSummary(room) {
    return {
      id: room.id, name: room.host.name + "のルーム", stage: room.stage, mode: room.mode,
      count: room.members.length, limit: room.limit, active: Boolean(room.match)
    };
  }

  sendDirectory() {
    const rooms = [...this.rooms.values()].map(room => this.roomSummary(room));
    for (const peer of this.peers) {
      if (peer.mode === "rooms" && !peer.room) this.send(peer, { type: "room-list", rooms });
    }
  }

  publishRoom(room) {
    const state = { ...this.roomSummary(room), host: room.host.id, players: room.members.map(({ id, name }) => ({ id, name })) };
    for (const peer of [...room.members]) this.send(peer, { type: "room", you: peer.id, room: state });
  }

  leaveRoom(peer, announce = true) {
    const room = peer.room;
    if (!room) return;
    peer.room = null;
    room.members = room.members.filter(member => member !== peer);
    this.leaveMatch(peer);
    if (!room.members.length) {
      this.rooms.delete(room.id);
    } else {
      if (room.host === peer) room.host = room.members[0];
      this.publishRoom(room);
    }
    if (announce) this.send(peer, { type: "room-left" });
    this.sendDirectory();
  }

  roomAction(peer, message, now) {
    if (message.type === "leave-room") { this.leaveRoom(peer); return; }
    if (message.type === "list-rooms") { this.sendDirectory(); return; }
    if (message.type === "start-room") {
      const room = peer.room;
      if (!room || room.host !== peer || room.match || room.members.length < 2) return this.error(peer, "cannot-start");
      this.startMatch([...room.members], now, room);
      return;
    }
    if (peer.room || peer.match) return;
    if (message.type === "create-room") {
      const { stage, mode, limit } = message;
      if (!Object.hasOwn(STAGES, stage) || !Object.hasOwn(MODES, mode) || !Number.isInteger(limit) || limit < 2 || limit > ROOM_LIMIT) {
        return this.error(peer, "settings");
      }
      if (this.rooms.size >= MAX_ROOMS) return this.error(peer, "directory-full");
      const room = { id: String(++this.nextRoom), host: peer, stage, mode, limit, members: [peer], match: null };
      this.rooms.set(room.id, room);
      peer.room = room;
      this.publishRoom(room);
      this.sendDirectory();
      return;
    }
    if (message.type === "join-room") {
      const room = this.rooms.get(message.roomId);
      if (!room || room.match || room.members.length >= room.limit) return this.error(peer, "room-unavailable");
      room.members.push(peer);
      peer.room = room;
      this.publishRoom(room);
      this.sendDirectory();
    }
  }

  receive(peer, raw) {
    if (!this.peers.has(peer)) return;
    const now = this.clock();
    if (now - peer.inputWindow >= 1000) {
      peer.inputWindow = now;
      peer.count = 0;
    }
    if (typeof raw !== "string" || raw.length > 900 || ++peer.count > 60) return this.detach(peer);
    let message;
    try { message = JSON.parse(raw); } catch { return this.detach(peer); }
    if (!message || typeof message.type !== "string") return this.detach(peer);
    peer.seen = now;
    if (message.type === "leave") return this.detach(peer);
    if (!peer.name) {
      const name = message.type === "join" && message.protocol === FIELD_PROTOCOL && playerName(message.name);
      if (!name) return this.detach(peer);
      peer.name = name;
      peer.mode = message.mode === "rooms" ? "rooms" : "queue";
      if (peer.mode === "rooms") { this.sendDirectory(); return; }
      if (typeof message.token !== "string" || !RUN_TOKEN.test(message.token) || this.ratingTokens.has(message.token)) {
        this.send(peer, { type: "error", code: "ranked-player" });
        return this.detach(peer);
      }
      peer.ratingToken = message.token;
      peer.rating = this.ratingBoard().player(peer.ratingToken).rating;
      this.ratingTokens.add(peer.ratingToken);
      this.waiting.push(peer);
      this.waitUntil ||= now + FIELD_WAIT;
      this.queueState = "";
      this.tick(now);
      return;
    }
    if (message.type === "input" && peer.fighter?.alive && peer.match) {
      if (message.seq !== undefined) {
        if (!Number.isSafeInteger(message.seq) || message.seq <= peer.inputSeq) return;
        peer.inputSeq = message.seq;
      }
      const input = cleanInput(message.actions), previous = peer.fighter.input;
      if (!input.loot && previous.loot) input.lootId = previous.lootId;
      for (const key of PULSES) input[key] ||= previous[key];
      input.slot ??= previous.slot;
      peer.fighter.input = input;
      peer.inputAt = now;
    } else if (peer.mode === "rooms" && message.type !== "ping") {
      this.roomAction(peer, message, now);
    }
  }

  startMatch(peers, now, room = null) {
    const field = createField(peers.map(({ id, name }) => ({ id, name, bot: false })), Math.random,
      room ? { stage: room.stage, mode: room.mode, fill: false } : undefined);
    const match = { field, peers, rated: room ? [] : [...peers], last: now, phase: 0, room, loot: "", eventSerial: 0 };
    this.matches.add(match);
    if (room) room.match = match;
    const state = fieldSnapshot(field);
    for (const peer of [...peers]) {
      peer.match = match;
      peer.fighter = field.fighters.find(fighter => fighter.id === peer.id);
      peer.inputSeq = peer.inputAck = 0;
      this.send(peer, { type: "start", id: peer.id, state });
    }
    if (room) {
      this.publishRoom(room);
      this.sendDirectory();
    }
  }

  tick(now = this.clock()) {
    for (const peer of this.peers) if (now - peer.seen > IDLE) this.detach(peer);
    if (this.waiting.length >= 2 && (this.waiting.length === MAX_FIGHTERS || now >= this.waitUntil)) {
      const ready = this.waiting.splice(0, MAX_FIGHTERS);
      this.waitUntil = this.waiting.length ? now + FIELD_WAIT : 0;
      this.queueState = "";
      this.startMatch(ready, now);
    }
    if (this.waiting.length) {
      const seconds = this.waiting.length < 2 ? null : Math.ceil(Math.max(0, this.waitUntil - now) / 1000);
      const queueState = this.waiting.length + ":" + seconds;
      if (queueState !== this.queueState) {
        this.queueState = queueState;
        for (const peer of [...this.waiting]) this.send(peer, { type: "queue", count: this.waiting.length, seconds, rating: peer.rating });
      }
    }
    for (const match of this.matches) {
      for (const peer of match.peers) {
        if (now - (peer.inputAt ?? peer.seen) > 900) {
          peer.fighter.input = cleanInput({ yaw: peer.fighter.yaw, pitch: peer.fighter.pitch });
        }
      }
      if (now - match.last < STEP * 1000) continue;
      const steps = Math.min(4, Math.floor((now - match.last) / (STEP * 1000)));
      match.last += steps * STEP * 1000;
      for (let i = 0; i < steps; i++) {
        for (const peer of match.peers) peer.inputAck = peer.inputSeq;
        advanceField(match.field);
        for (const peer of match.peers) {
          const input = peer.fighter.input;
          for (const key of PULSES) input[key] = false;
          input.lootId = null;
          input.slot = null;
        }
      }
      const hit = match.field.events.some(entry => entry.n > match.eventSerial && entry.type === "hit");
      if (++match.phase % 2 && !match.field.ended && !hit) continue;
      const loot = match.field.loot.map(item => item.id + ":" + (item.count ?? 0) + ":" + (item.blockedFor ?? "")).join(",");
      const state = JSON.stringify(fieldSnapshot(match.field, loot !== match.loot, match.eventSerial));
      match.loot = loot;
      match.eventSerial = match.field.serial;
      let results;
      const peers = [...match.peers];
      if (match.field.ended) {
        if (match.rated.length >= 2) results = this.ratingBoard().record(match.rated, match.field, now);
        this.matches.delete(match);
        for (const peer of peers) peer.match = peer.fighter = null;
        for (const peer of match.rated) this.ratingTokens.delete(peer.ratingToken);
      }
      for (const peer of peers) {
        const rating = match.field.ended && !match.room ? ',"rating":' + JSON.stringify(results?.get(peer.id) ?? null) : "";
        this.send(peer, `{"type":"state","ack":${peer.inputAck},"state":${state}${rating}}`);
      }
      if (match.field.ended) {
        if (match.room) {
          match.room.match = null;
          this.publishRoom(match.room);
          this.sendDirectory();
        }
      }
    }
  }
}
