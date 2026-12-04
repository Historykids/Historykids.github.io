import { raceHub } from "./touge-racing-hub.mjs";

const origin = "https://historykids.github.io";
const directoryPath = "/internal/online-waiting";
const leaseMs = 45000;
const reflexRoom = /^[A-Z0-9]{4}$/;

export function waitingDirectory(env) {
  return env.ARCADE_CHAT?.get(env.ARCADE_CHAT.idFromName("online-waiting"));
}

export function reportWaiting(directory, game, key, waiting) {
  return directory.fetch(new Request("https://internal" + directoryPath, {
    method: "POST",
    body: JSON.stringify({ game, key, waiting })
  }));
}

export class LobbyPresence {
  constructor(sql, clock = Date.now) {
    this.sql = sql;
    this.clock = clock;
    this.sql.exec("CREATE TABLE IF NOT EXISTS online_waiting (game TEXT, id TEXT, expires INTEGER NOT NULL, PRIMARY KEY (game, id))");
  }

  async fetch(request) {
    const now = this.clock();
    this.sql.exec("DELETE FROM online_waiting WHERE expires <= ?", now);
    if (request.method === "POST") {
      const { game, key, waiting } = await request.json();
      if (waiting) {
        this.sql.exec(`INSERT INTO online_waiting VALUES (?, ?, ?)
          ON CONFLICT(game, id) DO UPDATE SET expires=excluded.expires`, game, key, now + leaseMs);
      } else this.sql.exec("DELETE FROM online_waiting WHERE game = ? AND id = ?", game, key);
      return Response.json({ ok: true });
    }
    const game = new URL(request.url).searchParams.get("game");
    const [{ count }] = this.sql.exec("SELECT COUNT(*) AS count FROM online_waiting WHERE game = ?", game).toArray();
    return Response.json({ count });
  }
}

async function read(stub, path) {
  if (!stub) throw new Error("waiting-unavailable");
  const response = await stub.fetch(new Request("https://internal" + path, { headers: { Origin: origin } }));
  if (!response.ok) throw new Error("waiting-unavailable");
  return response.json();
}

async function counts(env, game, arena) {
  switch (game) {
    case "touge":
      return read(raceHub(env), "/internal/waiting");
    case "busho": {
      const [rating, friend] = await Promise.all([
        read(env.BUSHO_PVP?.get(env.BUSHO_PVP.idFromName("match")), "/internal/waiting"),
        read(waitingDirectory(env), directoryPath + "?game=friend")
      ]);
      return { rating: rating.count, rooms: friend.count };
    }
    case "field":
      return read(env.SENGOKU_FIELD?.get(env.SENGOKU_FIELD.idFromName("matchmaking")), "/internal/waiting");
    case "poker":
      return read(env.LEADERBOARD?.get(env.LEADERBOARD.idFromName("alltime-v1")), "/internal/poker-waiting");
    case "reflex": {
      const waiting = await read(waitingDirectory(env), directoryPath + "?game=reflex");
      return { rooms: waiting.count };
    }
    case "snake": {
      const status = await read(env.SNAKE_ARENA?.get(env.SNAKE_ARENA.idFromName("neon-arena-" + arena)), "/snake/status?room=" + arena);
      return { playing: status.humans };
    }
  }
}

export async function onlineWaitingRequest(request, env, reply) {
  if (request.headers.get("Origin") !== origin) return reply({ error: "origin-not-allowed" }, 403);
  const url = new URL(request.url);
  const announcing = url.pathname === "/play/reflex/presence";
  if (request.method === "OPTIONS") return reply({ ok: true });
  if (request.method !== (announcing ? "POST" : "GET")) return reply({ error: "method-not-allowed" }, 405);
  const game = url.searchParams.get("game"), arena = url.searchParams.get("arena") ?? "1";
  if (!announcing && (!["busho", "field", "poker", "reflex", "snake", "touge"].includes(game) || !/^[1-3]$/.test(arena))) {
    return reply({ error: "invalid-game" }, 400);
  }
  const limiter = env.RACING_CONNECT_LIMITER;
  const address = request.headers.get("CF-Connecting-IP") || "anonymous";
  const scope = announcing ? "reflex-presence" : "waiting-" + game;
  if (limiter && !(await limiter.limit({ key: scope + ":" + address })).success) {
    return reply({ error: "rate-limited" }, 429);
  }
  try {
    if (announcing) {
      if (!request.headers.get("Content-Type")?.startsWith("application/x-www-form-urlencoded")) return reply({ error: "invalid-presence" }, 400);
      if (Number(request.headers.get("Content-Length")) > 100) return reply({ error: "invalid-presence" }, 400);
      const payload = await request.text();
      if (payload.length > 100) return reply({ error: "invalid-presence" }, 400);
      const params = new URLSearchParams(payload);
      const code = params.get("room"), seat = params.get("seat"), waiting = params.get("waiting");
      if (!reflexRoom.test(code ?? "") || !["host", "guest"].includes(seat) || !["1", "0"].includes(waiting)) {
        return reply({ error: "invalid-presence" }, 400);
      }
      const directory = waitingDirectory(env);
      if (!directory) throw new Error("waiting-unavailable");
      const result = await reportWaiting(directory, "reflex", code + ":" + seat, waiting === "1");
      if (!result.ok) throw new Error("waiting-unavailable");
      return reply({ ok: true });
    }
    return reply(await counts(env, game, arena));
  } catch {
    return reply({ error: "waiting-unavailable" }, 503);
  }
}
