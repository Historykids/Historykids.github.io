import { BushoRatings } from "./busho-ratings.mjs";
import { LobbyPresence, reportWaiting, waitingDirectory } from "./online-waiting.mjs";
import { ROSTER, validFighter } from "../../assets/ui/busho-pvp-fighters.mjs";
import { arcadeChatText, CHAT_COOLDOWN, CHAT_LIMIT, playerName } from "../../assets/ui/arcade-chat-rules.mjs";
import {
  BATTLE_PROTOCOL, FRIEND_CODE, RUN_TOKEN, advanceBattle, battleSnapshot, chooseStrike,
  cpuTurn, createBattle, finishBattle, submitTap, survivalDifficulty
} from "../../assets/ui/busho-pvp-rules.mjs";

const ORIGIN = "https://historykids.github.io";
const CONNECTION_LIMIT = 120;
const IDLE_MS = 65000;
const JOIN_MS = 10000;
const QUEUE_MS = 15 * 60 * 1000;
const COUNTDOWN_MS = 2700;
const RESULT_MS = 45000;

export async function arcadeRequest(request, env, reply) {
  const url = new URL(request.url);
  const [, , kind, mode] = url.pathname.split("/");
  if (request.headers.get("Origin") !== ORIGIN) return reply({ error: "origin-not-allowed" }, 403);
  if (url.pathname === "/play/status" && request.method === "GET") {
    return reply({ protocol: BATTLE_PROTOCOL, chat: !!env.ARCADE_CHAT, battle: !!env.BUSHO_PVP });
  }
  const home = kind === "chat" && ["touge", "busho"].includes(mode);
  const pvp = kind === "busho" && ["match", "friend", "survival", "leaderboard", "ratings"].includes(mode);
  if (url.pathname !== "/play/" + kind + "/" + mode || (!home && !pvp)) return reply({ error: "not-found" }, 404);
  if (request.method === "OPTIONS") return reply({ ok: true });
  const leaderboard = mode === "leaderboard" || mode === "ratings";
  if (request.method !== "GET" || (!leaderboard && request.headers.get("Upgrade")?.toLowerCase() !== "websocket")) {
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
  const key = mode === "friend" ? "friend-" + code : mode === "leaderboard" ? "survival" : mode === "ratings" ? "match" : mode;
  const response = await storage.get(storage.idFromName(key)).fetch(request);
  return leaderboard ? reply(await response.json(), response.status) : response;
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
    if (typeof raw !== "string" || raw.length > 1200 || ++peer.frames > 60) return this.reject(peer, "invalid-message");
    let message;
    try { message = JSON.parse(raw); } catch { return this.reject(peer, "invalid-message"); }
    if (!message || typeof message.type !== "string") return this.reject(peer, "invalid-message");
    peer.seen = now;
    if (peer.name && message.type === "ping") {
      if (Number.isInteger(message.probe)) this.send(peer, { type: "pong", probe: message.probe, time: now });
      return;
    }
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
    const url = new URL(request.url);
    if (url.pathname === "/internal/online-waiting") {
      this.presence ??= new LobbyPresence(this.sql);
      return this.presence.fetch(request);
    }
    const game = url.pathname.split("/").pop();
    return this.upgrade(request, socket => {
      this.attach(socket, { game });
      this.timer ??= setInterval(() => this.sweep(this.clock()), 5000);
    });
  }

  historyPage(before) {
    const entries = before === undefined
      ? this.sql.exec("SELECT id, name, text, time FROM home_chat ORDER BY id DESC LIMIT ?", CHAT_LIMIT + 1).toArray()
      : this.sql.exec("SELECT id, name, text, time FROM home_chat WHERE id < ? ORDER BY id DESC LIMIT ?", before, CHAT_LIMIT + 1).toArray();
    const next = entries.length > CHAT_LIMIT ? entries[CHAT_LIMIT - 1].id : null;
    return { entries: entries.slice(0, CHAT_LIMIT).reverse(), before: next };
  }

  message(peer, message, now) {
    if (!peer.name) {
      peer.name = message.type === "join" && playerName(message.name);
      if (!peer.name) return this.reject(peer, "invalid-name");
      this.send(peer, { type: "history", ...this.historyPage() });
      return;
    }
    if (message.type === "history-before") {
      const { before } = message;
      if (Number.isSafeInteger(before) && before > 0) {
        this.send(peer, { type: "history-page", ...this.historyPage(before) });
      }
      return;
    }
    if (message.type !== "chat") return;
    const entry = this.chatEntry(peer, message.text, peer.game, now);
    if (!entry) return;
    const [{ id }] = this.sql.exec("INSERT INTO home_chat (name, text, time) VALUES (?, ?, ?) RETURNING id", entry.name, entry.text, entry.time).toArray();
    entry.id = id;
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
  constructor(ctx, { clock = Date.now, autoRun = true, ARCADE_CHAT } = {}) {
    super(clock);
    this.sql = ctx?.storage.sql;
    this.runs = new Map();
    this.rankingPeers = new Map();
    this.autoRun = autoRun;
    this.duels = new Set();
    this.waiting = [];
    this.nextId = 0;
    this.sweptAt = 0;
    this.ctx = ctx;
    this.presence = waitingDirectory({ ARCADE_CHAT });
  }

  fetch(request) {
    const url = new URL(request.url);
    const mode = url.pathname.split("/").pop();
    if (request.headers.get("Origin") !== ORIGIN) return Response.json({ error: "origin-not-allowed" }, { status: 403 });
    if (url.pathname === "/internal/waiting" && request.method === "GET") {
      const now = this.clock();
      return Response.json({ count: this.waiting.filter(peer =>
        now - peer.seen <= IDLE_MS && now - peer.queuedAt <= QUEUE_MS).length });
    }
    if (mode === "leaderboard" && request.method === "GET") return Response.json({ entries: this.leaderboard() });
    if (mode === "ratings" && request.method === "GET") {
      const authorization = request.headers.get("Authorization");
      const token = authorization?.match(/^Bearer ([0-9a-f]{32})$/)?.[1];
      if (authorization && !token) return Response.json({ error: "invalid-player" }, { status: 400 });
      return Response.json(this.ratingBoard().board(token));
    }
    if (!["friend", "match", "survival"].includes(mode)) return new Response(null, { status: 404 });
    return this.upgrade(request, socket => this.connect(socket, {
      mode, code: url.searchParams.get("code"), create: url.searchParams.get("create") === "1"
    }));
  }

  connect(socket, { mode, code = null, create = false }) {
    const peer = this.attach(socket, { mode, code, create });
    this.send(peer, { type: "hello", protocol: BATTLE_PROTOCOL, time: this.clock() });
    if (this.autoRun && !this.timer) this.timer = setInterval(() => this.tick(), 40);
    return peer;
  }

  message(peer, message, now) {
    if (!peer.name) return this.join(peer, message, now);
    const room = peer.room;
    if (message.type === "chat" && room) {
      const entry = this.chatEntry(peer, message.text, "busho", now);
      if (!entry) return;
      room.chat = [...room.chat, entry].slice(-CHAT_LIMIT);
      this.broadcast(room.members, { type: "chat", entry });
    }

    if (message.type === "continue" && peer.run?.nextId != null && peer.run.nextId === message.id && !peer.duel) {
      peer.run.nextId = null;
      this.startSurvival(peer, now);
      return;
    }
    const duel = peer.duel;
    if (!duel || message.id !== duel.id) return;
    const side = duel.players.indexOf(peer);
    if (message.type === "strike" && typeof message.strike === "string" &&
        chooseStrike(duel.battle, side, message.turn, message.strike, now)) {
      this.publish(duel);
    }
    if (message.type === "tap" && submitTap(duel.battle, side, message.turn, now)) {
      this.send(peer, { type: "tapped", id: duel.id, turn: message.turn });
    }
  }

  join(peer, message, now) {
    const name = playerName(message.name);
    const fighter = validFighter(message.fighter);
    if (message.type !== "join" || message.protocol !== BATTLE_PROTOCOL || !name || !fighter) {
      return this.reject(peer, "invalid-player");
    }
    if (peer.mode === "survival") {
      if (typeof message.token !== "string" || !RUN_TOKEN.test(message.token)) return this.reject(peer, "invalid-player");
      if (this.runs.has(message.token)) return this.reject(peer, "already-playing");
      Object.assign(peer, { name, fighter, run: { token: message.token, wins: 0, remaining: [], previous: null, carry: null } });
      this.runs.set(message.token, peer);
      this.startSurvival(peer, now);
      return;
    }
    if (peer.mode === "friend") {
      if (peer.create && this.friendRoom) return this.reject(peer, "code-in-use");
      if (!peer.create && !this.friendRoom) return this.reject(peer, "room-not-found");
      if (this.friendRoom?.members.length >= 2 || this.friendRoom?.endedAt) return this.reject(peer, "room-full");
      this.friendRoom ??= { mode: peer.mode, code: peer.code, members: [], chat: [] };
    }
    Object.assign(peer, { name, fighter, queuedAt: now });
    if (peer.mode === "friend") {
      const room = this.friendRoom;
      room.members.push(peer);
      this.seat(peer, room);
      if (room.members.length === 2 && room.members.every(member => this.peers.has(member))) this.startDuel(room, now);
      this.reportFriendRoom(room, now);
      return;
    }
    const token = message.token;
    if (typeof token !== "string" || !RUN_TOKEN.test(token)) return this.reject(peer, "invalid-player");
    if (this.rankingPeers.has(token)) return this.reject(peer, "already-playing");
    peer.ratingToken = token;
    peer.rating = this.ratingBoard().player(token).rating;
    this.rankingPeers.set(token, peer);
    this.waiting.push(peer);
    if (this.waiting.length < 2) return this.queueStatus();
    const members = this.waiting.splice(0, 2);
    const room = { mode: "match", members, chat: [] };
    members.forEach(member => this.seat(member, room));
    this.startDuel(room, now);
    this.queueStatus();
  }

  seat(peer, room) {
    peer.room = room;
    this.send(peer, { type: "room", code: room.code });
    this.send(peer, { type: "history", entries: room.chat });
  }

  queueStatus() {
    for (const peer of this.waiting) {
      this.send(peer, { type: "queue", count: this.waiting.length, needed: 2, rating: peer.rating });
    }
  }

  reportFriendRoom(room, now) {
    if (!this.presence) return;
    const waiting = room.members.length === 1 && !room.endedAt && !room.members[0].duel;
    room.nextPresence = now + 15000;
    this.presenceUpdate = Promise.resolve(this.presenceUpdate)
      .then(() => reportWaiting(this.presence, "friend", room.code, waiting))
      .catch(() => {});
    this.ctx?.waitUntil?.(this.presenceUpdate);
  }

  broadcast(peers, message) {
    for (const peer of peers) this.send(peer, message);
  }

  ratingBoard() {
    return this.ratingStore ??= new BushoRatings(this.sql);
  }

  startDuel(room, now) {
    const players = [...room.members];
    const battle = createBattle(players.map(peer => peer.fighter), now + COUNTDOWN_MS, { first: Math.random() < 0.5 ? 0 : 1 });
    const duel = { room, players, battle, id: ++this.nextId, ranked: room.mode === "match", ratesFrom: battle.turn.startAt };
    this.duels.add(duel);
    players.forEach((peer, side) => {
      peer.duel = duel;
      this.send(peer, {
        type: "match", side, id: duel.id, time: now,
        players: players.map(({ name, fighter, rating }) => ({ name, fighter, ...(duel.ranked ? { rating } : {}) })),
        state: battleSnapshot(battle)
      });
    });
  }

  boardStorage() {
    if (!this.boardReady) {
      this.sql.exec(`CREATE TABLE IF NOT EXISTS survival_scores (
        token TEXT PRIMARY KEY, name TEXT NOT NULL, fighter TEXT NOT NULL, wins INTEGER NOT NULL, recorded INTEGER NOT NULL
      )`);
      this.sql.exec("CREATE INDEX IF NOT EXISTS survival_wins ON survival_scores(wins DESC, recorded, token)");
      this.boardReady = true;
    }
    return this.sql;
  }

  leaderboard() {
    return this.boardStorage().exec(`SELECT name, fighter, wins FROM survival_scores
      ORDER BY wins DESC, recorded, token LIMIT 30`).toArray();
  }

  recordRun(peer, now) {
    this.boardStorage().exec(`INSERT INTO survival_scores (token, name, fighter, wins, recorded) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(token) DO UPDATE SET name=excluded.name, fighter=excluded.fighter, wins=excluded.wins, recorded=excluded.recorded
      WHERE excluded.wins > survival_scores.wins`, peer.run.token, peer.name, peer.fighter.name, peer.run.wins, now);
  }

  startSurvival(peer, now) {
    const run = peer.run;
    if (!run.remaining.length) run.remaining = ROSTER.filter(fighter => fighter.id !== peer.fighter.id);
    const choices = run.remaining.filter(fighter => fighter.id !== run.previous);
    const opponent = choices[Math.floor(Math.random() * choices.length)] || run.remaining[0];
    run.remaining = run.remaining.filter(fighter => fighter.id !== opponent.id);
    run.previous = opponent.id;
    const first = run.wins % 2;
    const battle = createBattle([peer.fighter, opponent], now + 1650, { first, carry: run.carry });
    const duel = { players: [peer], battle, id: ++this.nextId, survival: true };
    peer.duel = duel;
    this.duels.add(duel);
    this.send(peer, {
      type: "match", id: duel.id, side: 0, state: battleSnapshot(battle),
      players: [{ name: peer.name, fighter: peer.fighter }, { name: "CPU", fighter: opponent }],
      run: { wins: run.wins }
    });
  }

  finishSurvival(duel, now) {
    const peer = duel.players[0];
    if (!this.peers.has(peer)) return;
    const { run } = peer;
    if (duel.battle.winner === 0) {
      run.wins++;
      run.carry = { hp: duel.battle.hp[0], charge: duel.battle.charge[0] };
      run.nextId = duel.id;
      run.nextUntil = now + 180000;
      this.recordRun(peer, now);
    } else run.endedAt = now;
  }

  publish(duel) {
    const message = { type: "state", id: duel.id, state: battleSnapshot(duel.battle) };
    if (duel.survival) {
      const run = duel.players[0].run;
      message.run = { wins: run.wins, canContinue: run.nextId === duel.id };
    }
    duel.players.forEach((peer, side) => this.send(peer, {
      ...message, ...(duel.ranked && duel.battle.phase === "finished" ? { rating: duel.ratingResult?.[side] ?? null } : {})
    }));
  }

  detach(peer) {
    if (!this.peers.has(peer)) return;
    super.detach(peer);
    if (peer.run) this.runs.delete(peer.run.token);
    if (peer.ratingToken && !peer.duel) this.rankingPeers.delete(peer.ratingToken);
    if (this.waiting.includes(peer)) {
      this.waiting = this.waiting.filter(member => member !== peer);
      this.queueStatus();
    }
    const room = peer.room;
    if (room?.mode === "friend" && !room.endedAt && !peer.duel) {
      room.members = room.members.filter(member => member !== peer);
      this.reportFriendRoom(room, this.clock());
    }
    if (this.friendRoom && this.friendRoom.members.every(member => !this.peers.has(member))) this.friendRoom = null;
    if (this.peers.size) return;
    this.duels.clear();
    this.rankingPeers.clear();
    clearInterval(this.timer);
    this.timer = null;
  }

  tick() {
    const now = this.clock();
    if (now - this.sweptAt >= 1000) {
      this.sweptAt = now;
      this.sweep(now);
      for (const peer of this.peers) {
        if (peer.run) {
          if ((peer.run.endedAt && now - peer.run.endedAt > RESULT_MS) ||
              (peer.run.nextId && now > peer.run.nextUntil)) this.reject(peer, "finished");
          continue;
        }
        if ((!peer.room || (peer.mode === "friend" && peer.room.members.length === 1 && !peer.room.endedAt)) &&
            now - peer.queuedAt > QUEUE_MS) this.reject(peer, "queue-timeout");
        if (peer.room?.endedAt && now - peer.room.endedAt > RESULT_MS) this.reject(peer, "finished");
      }
      const room = this.friendRoom;
      if (room?.members.length === 1 && !room.endedAt && now >= room.nextPresence) this.reportFriendRoom(room, now);
    }
    for (const duel of this.duels) {
      const { players, battle } = duel;
      const live = players.map(peer => this.peers.has(peer));
      if (duel.survival && live[0]) cpuTurn(battle, now, survivalDifficulty(players[0].run.wins));
      if (!live.every(Boolean)) finishBattle(battle, live[0] === live[1] ? null : live[0] ? 0 : 1, "left");
      else if (!advanceBattle(battle, now)) continue;
      if (battle.phase === "finished") {
        this.duels.delete(duel);
        if (duel.survival) this.finishSurvival(duel, now);
        else duel.room.endedAt = now;
        if (duel.ranked && live.some(Boolean) && (battle.finishReason !== "left" || now >= duel.ratesFrom)) {
          duel.ratingResult = this.ratingBoard().record(players, battle.winner, now);
        }
        players.forEach(peer => {
          peer.duel = null;
          if (peer.ratingToken && !this.peers.has(peer)) this.rankingPeers.delete(peer.ratingToken);
        });
      }
      this.publish(duel);
    }
  }
}
