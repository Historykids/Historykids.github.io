import { INITIAL_RATING, ratingDelta } from "../../assets/ui/busho-pvp-rules.mjs";

const ORDER = "rating DESC, wins DESC, recorded ASC, token ASC";

export class BushoRatings {
  constructor(sql) {
    this.sql = sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS busho_ratings (
      token TEXT PRIMARY KEY, name TEXT NOT NULL, rating INTEGER NOT NULL,
      wins INTEGER NOT NULL, losses INTEGER NOT NULL, draws INTEGER NOT NULL, recorded INTEGER NOT NULL
    )`);
    sql.exec("CREATE INDEX IF NOT EXISTS busho_rating_order ON busho_ratings(" + ORDER + ")");
  }

  player(token) {
    const row = this.sql.exec("SELECT rating, wins, losses, draws FROM busho_ratings WHERE token = ?", token).toArray()[0];
    return row || { rating: INITIAL_RATING, wins: 0, losses: 0, draws: 0 };
  }

  board(token) {
    const entries = this.sql.exec(`SELECT name, rating, wins, losses, draws FROM busho_ratings
      ORDER BY ${ORDER} LIMIT 50`).toArray();
    if (!token) return { entries };
    const place = this.sql.exec(`SELECT 1 + COUNT(*) AS place
      FROM busho_ratings AS a JOIN busho_ratings AS b ON b.token = ?
      WHERE a.rating > b.rating OR (a.rating = b.rating AND (a.wins > b.wins OR
        (a.wins = b.wins AND (a.recorded < b.recorded OR (a.recorded = b.recorded AND a.token < b.token)))))
    `, token).toArray()[0].place;
    const me = this.player(token);
    return { entries, me: { ...me, place: me.wins + me.losses + me.draws ? place : null } };
  }

  record(players, winner, now) {
    const changes = players.map(peer => this.player(peer.ratingToken));
    const delta = ratingDelta(changes[0].rating, changes[1].rating, winner);
    const results = changes.map((record, side) => {
      const change = side ? -delta : delta;
      return {
        previous: record.rating, rating: record.rating + change, change,
        wins: record.wins + Number(winner === side),
        losses: record.losses + Number(winner !== null && winner !== side),
        draws: record.draws + Number(winner === null)
      };
    });
    this.sql.exec(`INSERT INTO busho_ratings (token, name, rating, wins, losses, draws, recorded)
      VALUES (?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(token) DO UPDATE SET name=excluded.name, rating=excluded.rating,
        wins=excluded.wins, losses=excluded.losses, draws=excluded.draws, recorded=excluded.recorded`,
    ...results.flatMap((result, side) => [players[side].ratingToken, players[side].name, result.rating, result.wins, result.losses, result.draws, now]));
    return results;
  }
}
