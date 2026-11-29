import { arcadeChatText, CHAT_COOLDOWN, CHAT_HISTORY_MS, CHAT_LIMIT, playerName } from "../../assets/ui/arcade-chat-rules.mjs";
import {
  BATTLE_PROTOCOL, FRIEND_CODE, IDLE, STEP, battleSnapshot, cleanInput,
  createBattle, finishBattle, stepBattle, validFighter
} from "../../assets/ui/busho-pvp-rules.mjs";

const ORIGIN = "https://historykids.github.io";
const CONNECTION_LIMIT = 120;
const IDLE_MS = 65000;
const JOIN_MS = 10000;
const QUEUE_MS = 15 * 60 * 1000;
const COUNTDOWN_MS = 5000;
const RESULT_MS = 45000;

export async function arcadeRequest(request, env, reply) {
  const url = new URL(request.url);
  const [, , kind, mode] = url.pathname.split("/");
  if (request.headers.get("Origin") !== ORIGIN) return reply({ error: "origin-not-allowed" }, 403);
  if (url.pathname === "/play/status" && request.method === "GET") {
    return reply({ protocol: BATTLE_PROTOCOL, chat: !!env.ARCADE_CHAT, battle: !!env.BUSHO_PVP });
  }
  const home = kind === "chat" && ["touge", "busho"].includes(mode);
  const pvp = kind === "busho" && ["match", "friend", "tournament"].includes(mode);
  if (url.pathname !== "/play/" + kind + "/" + mode || (!home && !pvp)) return reply({ error: "not-found" }, 404);
  if (request.method === "OPTIONS") return reply({ ok: true });
  if (request.method !== "GET" || request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
    return reply({ error: "websocket-required" }, 426);
  }
  const code = url.searchParams.get("code") ?? "";
  if (mode === "friend" && !FRIEND_CODE.test(code)) return reply({ error: "invalid-code" }, 400);
  const storage = home ? env.ARCADE_CHAT : env.BUSHO_PVP;
  if (!storage) return reply({ error: "unavailable" }, 503);
  const limiter = env.RACING_CONNECT_LIMITER;
  if (limiter && !(await limiter.limit({ key: "play:" + (request.headers.get("CF-Connecting-IP") || "anonymous") })).success) {
    return reply({ error: "rate-limited" }, 429);
  }
  const key = mode === "friend" ? "friend-" + code : mode;
  return storage.get(storage.idFromName(key)).fetch(request);
}

class SocketGroup {
  constructor(clock = Date.now) {
    this.clock = clock;
    this.peers = new Set();
  }

  upgrade(request, connect) {
    if (request.headers.get("Origin") !== ORIGIN) return new Response(null, { status: 403 });
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return new Response(null, { status: 426 });
    if (this.peers.size >= CONNECTION_LIMIT) return new Response(null, { status: 503 });
    const [client, server] = Object.values(new WebSocketPair());
    server.accept();
    connect(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  attach(socket, extra = {}) {
    const now = this.clock();
    const peer = { socket, joinedAt: now, seen: now, rateAt: now, frames: 0, sent: -Infinity, ...extra };
    this.peers.add(peer);
    socket.addEventListener("message", event => this.read(peer, event.data));
    socket.addEventListener("close", () => this.detach(peer));
    socket.addEventListener("error", () => this.detach(peer));
    return peer;
  }

  send(peer, message) {
    if (!this.peers.has(peer)) return;
    try { peer.socket.send(JSON.stringify(message)); } catch { this.reject(peer, "disconnected"); }
  }

  read(peer, raw) {
    if (!this.peers.has(peer)) return;
    const now = this.clock();
    if (now - peer.rateAt >= 1000) {
      peer.rateAt = now;
      peer.frames = 0;
    }
    if (typeof raw !== "string" || raw.length > 500 || ++peer.frames > 60) return this.reject(peer, "invalid-message");
    let message;
    try { message = JSON.parse(raw); } catch { return this.reject(peer, "invalid-message"); }
    if (!message || typeof message.type !== "string") return this.reject(peer, "invalid-message");
    peer.seen = now;
    if (peer.name && message.type === "ping") return;
    if (message.type === "leave") return this.reject(peer, "left");
    this.message(peer, message, now);
  }

  reject(peer, code) {
    if (!this.peers.has(peer)) return;
    if (code !== "left" && code !== "disconnected") {
      try { peer.socket.send(JSON.stringify({ type: "error", code })); } catch {}
    }
    this.detach(peer);
    try { peer.socket.close(code === "left" ? 1000 : 1008, code); } catch {}
  }

  detach(peer) { this.peers.delete(peer); }

  sweep(now) {
    for (const peer of this.peers) {
      if ((!peer.name && now - peer.joinedAt > JOIN_MS) || now - peer.seen > IDLE_MS) this.reject(peer, "inactive");
    }
  }

  chatEntry(peer, text, game, now) {
    const allowed = arcadeChatText(game, text);
    if (!allowed || now - peer.sent < CHAT_COOLDOWN) return null;
    peer.sent = now;
    return { name: peer.name, text: allowed, time: now };
  }
}

export class ArcadeHomeChat extends SocketGroup {
  constructor(ctx) {
    super();
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS home_chat (id INTEGER PRIMARY KEY, name TEXT NOT NULL, text TEXT NOT NULL, time INTEGER NOT NULL)");
  }

  fetch(request) {
    const game = new URL(request.url).pathname.split("/").pop();
    return this.upgrade(request, socket => {
      this.attach(socket, { game });
      this.timer ??= setInterval(() => this.sweep(this.clock()), 5000);
    });
  }

  message(peer, message, now) {
    if (!peer.name) {
      peer.name = message.type === "join" && playerName(message.name);
      if (!peer.name) return this.reject(peer, "invalid-name");
      const entries = this.sql.exec("SELECT name, text, time FROM home_chat WHERE time > ? ORDER BY id", now - CHAT_HISTORY_MS).toArray();
      this.send(peer, { type: "history", entries });
      return;
    }
    if (message.type !== "chat") return;
    const entry = this.chatEntry(peer, message.text, peer.game, now);
    if (!entry) return;
    this.sql.exec("INSERT INTO home_chat (name, text, time) VALUES (?, ?, ?)", entry.name, entry.text, entry.time);
    this.sql.exec("DELETE FROM home_chat WHERE time <= ? OR id NOT IN (SELECT id FROM home_chat ORDER BY id DESC LIMIT ?)", now - CHAT_HISTORY_MS, CHAT_LIMIT);
    for (const member of this.peers) if (member.name) this.send(member, { type: "chat", entry });
  }

  detach(peer) {
    super.detach(peer);
    if (this.peers.size) return;
    clearInterval(this.timer);
    this.timer = null;
  }
}

export class BushoPvp extends SocketGroup {
  constructor(_ctx, { clock = Date.now, autoRun = true } = {}) {
    super(clock);
    this.autoRun = autoRun;
    this.duels = new Set();
    this.waiting = [];
    this.nextId = 0;
    this.frame = 0;
  }

  fetch(request) {
    const url = new URL(request.url);
    const mode = url.pathname.split("/").pop();
    return this.upgrade(request, socket => this.connect(socket, { mode, code: url.searchParams.get("code"), create: url.searchParams.get("create") === "1" }));
  }

  connect(socket, { mode, code = null, create = false }) {
    const peer = this.attach(socket, { mode, code, create, input: IDLE, id: ++this.nextId });
    this.send(peer, { type: "hello", protocol: BATTLE_PROTOCOL });
    if (this.autoRun && !this.timer) {
      this.nextStep = this.clock();
      this.timer = setInterval(() => this.tick(), 1000 / 30);
    }
    return peer;
  }

  message(peer, message, now) {
    if (!peer.name) return this.join(peer, message, now);
    if (message.type === "chat") {
      const room = peer.room;
      const entry = room && this.chatEntry(peer, message.text, "busho", now);
      if (!entry) return;
      room.chat = [...room.chat, entry].slice(-CHAT_LIMIT);
      this.broadcast(room.members, { type: "chat", entry });
    }
    if (message.type === "input" && peer.duel?.startAt <= now && !peer.duel.battle.finished) {
      const input = cleanInput(message.input);
      input.actions |= peer.input.actions;
      peer.input = input;
      peer.lastInput = now;
    }
  }

  join(peer, message, now) {
    const name = playerName(message.name);
    const fighter = validFighter(message.fighter);
    if (message.type !== "join" || message.protocol !== BATTLE_PROTOCOL || !name || !fighter) {
      return this.reject(peer, "invalid-player");
    }
    if (peer.mode === "friend") {
      if (peer.create && this.friendRoom) return this.reject(peer, "code-in-use");
      if (!peer.create && !this.friendRoom) return this.reject(peer, "room-not-found");
      if (this.friendRoom?.members.length >= 2) return this.reject(peer, "room-full");
      this.friendRoom ??= { mode: peer.mode, code: peer.code, members: [], chat: [] };
    }
    Object.assign(peer, { name, fighter, queuedAt: now });
    if (peer.mode === "friend") {
      const room = this.friendRoom;
      room.members.push(peer);
      this.seat(peer, room);
      if (room.members.length === 2) this.startDuel(room, room.members, -1, now);
      return;
    }
    this.waiting.push(peer);
    const needed = peer.mode === "tournament" ? 4 : 2;
    if (this.waiting.length < needed) return this.queueStatus(needed);
    const members = this.waiting.splice(0, needed);
    const room = { mode: peer.mode, members, chat: [] };
    members.forEach(member => this.seat(member, room));
    if (needed === 2) this.startDuel(room, members, -1, now);
    else {
      room.rounds = [[members[0], members[1]], [members[2], members[3]], []].map(players => ({ players, winner: undefined }));
      this.startDuel(room, room.rounds[0].players, 0, now);
      this.startDuel(room, room.rounds[1].players, 1, now);
      this.bracket(room);
    }
    this.queueStatus(needed);
  }

  seat(peer, room) {
    peer.room = room;
    this.send(peer, { type: "room", code: room.code });
    this.send(peer, { type: "history", entries: room.chat });
  }

  queueStatus(needed) {
    this.broadcast(this.waiting, { type: "queue", count: this.waiting.length, needed });
  }

  broadcast(peers, message) {
    for (const peer of peers) this.send(peer, message);
  }

  startDuel(room, players, round, now, suddenDeath = false) {
    const battle = createBattle(players.map(peer => peer.fighter));
    if (suddenDeath) {
      battle.remaining = 25;
      battle.players.forEach((player, side) => { player.hp = 1; player.x = side ? 1.8 : -1.8; });
    }
    const duel = { room, players, round, battle, startAt: now + COUNTDOWN_MS, id: ++this.nextId };
    this.duels.add(duel);
    players.forEach((peer, side) => {
      peer.duel = duel;
      peer.input = IDLE;
      peer.lastInput = now;
      this.send(peer, {
        type: "match", side, id: duel.id, countdown: COUNTDOWN_MS, suddenDeath,
        players: players.map(({ name, fighter }) => ({ name, fighter })),
        state: battleSnapshot(battle)
      });
    });
  }

  bracket(room) {
    this.broadcast(room.members, {
      type: "bracket",
      rounds: room.rounds.map(({ players, winner }, round) => ({
        title: ["準決勝 A", "準決勝 B", "決勝"][round],
        players: players.map(peer => ({ name: peer.name, id: peer.id })),
        winner: winner?.id ?? null
      }))
    });
  }

  finishDuel(duel, now) {
    const { players, room, round, battle } = duel;
    this.duels.delete(duel);
    const winner = battle.winner === null ? null : players[battle.winner];
    const connected = players.filter(peer => this.peers.has(peer));
    for (const peer of players) peer.duel = null;
    if (round >= 0 && !winner && connected.length === 2) {
      this.startDuel(room, players, round, now, true);
      return;
    }
    this.broadcast(players, { type: "result", id: duel.id, winner: battle.winner, state: battleSnapshot(battle),
      advancing: round >= 0 && round < 2, opponentLeft: connected.length < 2 });
    if (round < 0) {
      room.endedAt = now;
      return;
    }
    room.rounds[round].winner = winner;
    if (round === 2) room.endedAt = now;
    else if (room.rounds.slice(0, 2).every(entry => entry.winner !== undefined)) {
      const finalists = room.rounds.slice(0, 2).map(entry => entry.winner).filter(Boolean);
      room.rounds[2].players = finalists;
      const present = finalists.filter(peer => this.peers.has(peer));
      if (present.length === 2) this.startDuel(room, present, 2, now);
      else {
        room.rounds[2].winner = present[0] ?? null;
        for (const member of room.members) this.send(member, { type: "champion", name: present[0]?.name ?? null, won: present[0] === member });
        room.endedAt = now;
      }
    }
    this.bracket(room);
  }

  detach(peer) {
    if (!this.peers.has(peer)) return;
    super.detach(peer);
    const queued = this.waiting.includes(peer);
    if (queued) {
      this.waiting = this.waiting.filter(member => member !== peer);
      this.queueStatus(peer.mode === "tournament" ? 4 : 2);
    }
    const room = peer.room;
    if (room?.mode === "friend" && !room.endedAt && !peer.duel) room.members = room.members.filter(member => member !== peer);
    if (this.friendRoom && this.friendRoom.members.every(member => !this.peers.has(member))) this.friendRoom = null;
    if (this.peers.size) return;
    this.duels.clear();
    clearInterval(this.timer);
    this.timer = null;
  }

  tick() {
    const now = this.clock();
    if (this.frame++ % 30 === 0) {
      this.sweep(now);
      for (const peer of this.peers) {
        if ((!peer.room || (peer.mode === "friend" && peer.room.members.length === 1 && !peer.room.endedAt)) &&
            now - peer.queuedAt > QUEUE_MS) this.reject(peer, "queue-timeout");
        if (peer.room?.endedAt && now - peer.room.endedAt > RESULT_MS) this.reject(peer, "finished");
      }
    }
    const frameMs = STEP * 1000;
    const frames = Math.max(1, Math.min(5, Math.floor((now - (this.nextStep ?? now)) / frameMs) + 1));
    this.nextStep = Math.max(now, (this.nextStep ?? now) + frames * frameMs);
    for (const duel of [...this.duels]) {
      const { players, battle, startAt } = duel;
      const active = players.map(peer => this.peers.has(peer));
      if (!active[0] || !active[1]) finishBattle(battle, active[0] === active[1] ? null : active[0] ? 0 : 1);
      else if (now < startAt) continue;
      else {
        for (let frame = 0; frame < frames && !battle.finished; frame++) {
          stepBattle(battle, players.map(peer => now - peer.lastInput < 350 ? peer.input : IDLE));
          for (const peer of players) if (peer.input.actions) peer.input = { ...peer.input, actions: 0 };
        }
      }
      if (battle.finished) this.finishDuel(duel, now);
      else if (this.frame % 2 === 0) {
        this.broadcast(players, { type: "state", id: duel.id, state: battleSnapshot(battle) });
      }
    }
  }
}
