import {
  FIELD_PROTOCOL, MAX_FIGHTERS, STEP, createField, cleanInput, advanceField, fieldSnapshot, leaveField
} from "../../assets/ui/sengoku-field-rules.mjs";
import { playerName } from "../../assets/ui/arcade-chat-rules.mjs";

const ORIGIN = "https://historykids.github.io";
export const FIELD_WAIT = 22000;
const MAX_CONNECTIONS = 80;
const IDLE = 28000;

export async function fieldRequest(request, env, reply) {
  if (request.headers.get("Origin") !== ORIGIN) return reply({ error: "origin-not-allowed" }, 403);
  const path = new URL(request.url).pathname;
  if (request.method === "OPTIONS") return reply({ ok: true });
  if (path === "/play/field/status" && request.method === "GET") {
    return reply({ protocol: FIELD_PROTOCOL, available: Boolean(env.SENGOKU_FIELD), capacity: MAX_FIGHTERS });
  }
  if (path !== "/play/field/match") return reply({ error: "not-found" }, 404);
  if (request.method !== "GET" || request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
    return reply({ error: "websocket-required" }, 426);
  }
  if (!env.SENGOKU_FIELD) return reply({ error: "unavailable" }, 503);
  if (env.RACING_CONNECT_LIMITER && !(await env.RACING_CONNECT_LIMITER.limit({
    key: "field:" + (request.headers.get("CF-Connecting-IP") || "anonymous")
  })).success) return reply({ error: "rate-limited" }, 429);
  const world = env.SENGOKU_FIELD;
  return world.get(world.idFromName("matchmaking")).fetch(request);
}

export class SengokuField {
  constructor(_state, { clock = Date.now, automatic = true } = {}) {
    this.clock = clock;
    this.automatic = automatic;
    this.peers = new Set();
    this.waiting = [];
    this.matches = new Set();
    this.nextId = 0;
    this.waitUntil = 0;
    this.queueState = "";
  }

  fetch(request) {
    if (request.headers.get("Origin") !== ORIGIN) return new Response(null, { status: 403 });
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
    try { peer.socket.send(JSON.stringify(message)); }
    catch { this.detach(peer); }
  }

  detach(peer) {
    if (!this.peers.delete(peer)) return;
    this.waiting = this.waiting.filter(entry => entry !== peer);
    if (!this.waiting.length) this.waitUntil = 0;
    if (peer.match) {
      leaveField(peer.match.field, peer.id);
      peer.match.peers = peer.match.peers.filter(entry => entry !== peer);
      if (!peer.match.peers.length) this.matches.delete(peer.match);
    }
    try { peer.socket.close(1000); } catch {}
    if (!this.peers.size) {
      clearInterval(this.timer);
      this.timer = null;
      this.waitUntil = 0;
      this.queueState = "";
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
      this.waiting.push(peer);
      this.waitUntil ||= now + FIELD_WAIT;
      this.queueState = "";
      this.tick(now);
      return;
    }
    if (message.type === "input" && peer.fighter?.alive && peer.match) {
      const input = cleanInput(message.actions), previous = peer.fighter.input;
      for (const key of ["jump", "loot", "reload", "trigger"]) input[key] ||= previous[key];
      input.slot ??= previous.slot;
      peer.fighter.input = input;
      peer.inputAt = now;
    }
  }

  start(now) {
    const peers = this.waiting.splice(0, MAX_FIGHTERS);
    this.waitUntil = this.waiting.length ? now + FIELD_WAIT : 0;
    this.queueState = "";
    const field = createField(peers.map(({ id, name }) => ({ id, name, bot: false })));
    const match = { field, peers, last: now, phase: 0 };
    this.matches.add(match);
    for (const peer of [...peers]) {
      peer.match = match;
      peer.fighter = field.fighters.find(fighter => fighter.id === peer.id);
      this.send(peer, { type: "start", id: peer.id, state: fieldSnapshot(field) });
    }
  }

  tick(now = this.clock()) {
    for (const peer of this.peers) if (now - peer.seen > IDLE) this.detach(peer);
    if (this.waiting.length && (this.waiting.length === MAX_FIGHTERS || now >= this.waitUntil)) this.start(now);
    if (this.waiting.length) {
      const seconds = Math.ceil(Math.max(0, this.waitUntil - now) / 1000);
      const queueState = this.waiting.length + ":" + seconds;
      if (queueState !== this.queueState) {
        this.queueState = queueState;
        for (const peer of [...this.waiting]) this.send(peer, { type: "queue", count: this.waiting.length, seconds });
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
        advanceField(match.field);
        for (const peer of match.peers) {
          const input = peer.fighter.input;
          input.jump = input.loot = input.reload = input.trigger = false;
          input.slot = null;
        }
      }
      if (++match.phase % 2 && !match.field.ended) continue;
      const snapshot = fieldSnapshot(match.field);
      for (const peer of [...match.peers]) this.send(peer, { type: "state", state: snapshot });
      if (match.field.ended) {
        this.matches.delete(match);
        for (const peer of match.peers) peer.match = null;
      }
    }
  }
}
