import { INITIAL_RATING, ratingDelta } from "../../assets/ui/busho-pvp-rules.mjs";

const ORDER = "rating DESC, wins DESC, recorded ASC, token ASC";

function activity(fighter, playerIds) {
  if (!fighter || fighter.forfeited) return 0;
  // Give credit for engaging multiple actual rated opponents, with no points
  // for shots at bots, overkill, or farming one opponent's repeated heals.
  const damage = playerIds.map(id => fighter.damageByRival.get(id) ?? 0);
  return Math.min(4, damage.reduce((total, hp) => total + hp, 0) / 100)
    + Math.min(3, fighter.rivalKnockouts * 1.5)
    + Math.min(1, damage.filter(hp => hp >= 20).length * .5);
}

export class FieldRatings {
  constructor(sql) {
    this.sql = sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS field_ratings (
      token TEXT PRIMARY KEY, name TEXT NOT NULL, rating INTEGER NOT NULL,
      games INTEGER NOT NULL, wins INTEGER NOT NULL, recorded INTEGER NOT NULL
    )`);
    sql.exec("CREATE INDEX IF NOT EXISTS field_rating_order ON field_ratings(" + ORDER + ")");
  }

  player(token) {
    return this.sql.exec("SELECT rating, games, wins FROM field_ratings WHERE token = ?", token).toArray()[0]
      ?? { rating: INITIAL_RATING, games: 0, wins: 0 };
  }

  board(token) {
    const entries = this.sql.exec(`SELECT name, rating, games, wins FROM field_ratings ORDER BY ${ORDER} LIMIT 50`).toArray();
    if (!token) return { entries };
    const me = this.player(token);
    const place = me.games ? this.sql.exec(`SELECT 1 + COUNT(*) AS place
      FROM field_ratings AS a JOIN field_ratings AS b ON b.token = ?
      WHERE a.rating > b.rating OR (a.rating = b.rating AND (a.wins > b.wins OR
        (a.wins = b.wins AND (a.recorded < b.recorded OR (a.recorded = b.recorded AND a.token < b.token)))))
    `, token).toArray()[0].place : null;
    return { entries, me: { ...me, place } };
  }

  record(players, field, now) {
    const playersByPlace = players.toSorted((a, b) => field.standings.indexOf(a.id) - field.standings.indexOf(b.id));
    const current = playersByPlace.map(peer => this.player(peer.ratingToken));
    const playerIds = playersByPlace.map(peer => peer.id);
    const performance = playerIds.map(id => activity(field.fighters.find(fighter => fighter.id === id), playerIds));
    const placement = current.map(() => 0);
    const deltas = current.map(() => 0);
    for (let i = 0; i < current.length; i++) {
      for (let j = i + 1; j < current.length; j++) {
        const base = ratingDelta(current[i].rating, current[j].rating, 0);
        const difference = performance[i] - performance[j];
        const adjustment = Math.sign(difference) * Math.round(Math.abs(difference));
        const delta = Math.max(100 - current[i].rating, Math.min(current[j].rating - 100, base + adjustment));
        placement[i] += base;
        placement[j] -= base;
        deltas[i] += delta;
        deltas[j] -= delta;
      }
    }
    const results = current.map((record, i) => {
      const comparisons = Math.max(1, playersByPlace.length - 1);
      const change = Math.round(deltas[i] / comparisons) || 0;
      const placementChange = Math.round(placement[i] / comparisons) || 0;
      return {
        previous: record.rating, rating: record.rating + change, change, placementChange, activityChange: change - placementChange,
        games: record.games + 1, wins: record.wins + Number(field.winner === playersByPlace[i].id)
      };
    });
    const values = playersByPlace.map(() => "(?, ?, ?, ?, ?, ?)").join(", ");
    this.sql.exec(`INSERT INTO field_ratings (token, name, rating, games, wins, recorded) VALUES ${values}
       ON CONFLICT(token) DO UPDATE SET name=excluded.name, rating=excluded.rating,
         games=excluded.games, wins=excluded.wins, recorded=excluded.recorded`,
    ...playersByPlace.flatMap((peer, i) =>
      [peer.ratingToken, peer.name, results[i].rating, results[i].games, results[i].wins, now]));
    return new Map(playersByPlace.map((peer, i) => [peer.id, results[i]]));
  }
}
