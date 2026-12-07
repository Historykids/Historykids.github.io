import '../../assets/ui/amounts.js';
import '../../assets/ui/horse-rules.js';
import '../../assets/ui/wealth-rules.js';

const M = globalThis.HKAmounts;
const R = globalThis.HKHorseRules;
const W = globalThis.HKWealthRules;
export const horsePayoutBoard = '/wealth/horse-payouts';
export const horsePayoutRegister = horsePayoutBoard + '/register';
export const horsePayoutRoutes = new Set([horsePayoutBoard, horsePayoutRegister]);

export class HorsePayouts {
  constructor(sql, accounts, words) {
    this.sql = sql;
    this.accounts = accounts;
    this.words = words;
    sql.exec(`CREATE TABLE IF NOT EXISTS horse_payouts (
      owner TEXT PRIMARY KEY, nameKey TEXT NOT NULL, amount TEXT NOT NULL, amountKey TEXT NOT NULL,
      stake TEXT NOT NULL, race TEXT NOT NULL, recordedAt INTEGER NOT NULL
    )`);
    sql.exec('CREATE INDEX IF NOT EXISTS horse_payouts_order ON horse_payouts(amountKey DESC, recordedAt, owner)');
  }

  rename(owner, name) {
    this.sql.exec('UPDATE horse_payouts SET nameKey=? WHERE owner=?', W.moderationName(name), owner);
  }

  board(account) {
    const terms = this.words().map(W.moderationName).filter(Boolean);
    const filters = terms.map(() => ' AND instr(r.nameKey,?)=0').join('');
    const visible = `FROM horse_payouts r JOIN player_accounts a ON a.owner=r.owner
      WHERE NOT EXISTS (SELECT 1 FROM wealth_moderation m WHERE m.id=r.owner AND m.banned=1)${filters}`;
    const fields = 'a.name AS name,r.amount,r.stake,r.race';
    const rows = this.sql.exec(`SELECT ${fields} ${visible}
      ORDER BY r.amountKey DESC,r.recordedAt,r.owner LIMIT 100`, ...terms).toArray();
    let previous = '', rank = 0;
    const entries = rows.map((row, i) => {
      if (row.amount !== previous) rank = i + 1;
      previous = row.amount;
      return { ...row, rank };
    });
    const row = account ? this.sql.exec(`SELECT ${fields} ${visible} AND r.owner=?`, ...terms, account.owner).toArray()[0] : null;
    const own = row ? { ...row, rank: this.sql.exec(
      `SELECT COUNT(*)+1 AS rank ${visible} AND r.amountKey>?`, ...terms, M.key(row.amount)
    ).toArray()[0].rank } : null;
    return { protocol: 'horse-payouts-v1', roundRegistration: true, entries, own };
  }

  fetch(path, data) {
    try {
      const { owner } = data;
      const account = owner ? this.accounts.authenticated(owner).account : null;
      if (path === horsePayoutBoard) return Response.json(this.board(account));
      if (!account) return Response.json({ error: 'identity-required' }, { status: 401 });
      if (Object.keys(data).some(key => key !== 'owner' && key !== 'round')) return Response.json({ error: 'horse-payout-input' }, { status: 400 });
      const banned = this.sql.exec('SELECT banned FROM wealth_moderation WHERE id=?', account.owner).toArray()[0]?.banned;
      if (banned || W.blockedName(account.name, this.words())) return Response.json({ error: 'horse-payout-blocked' }, { status: 403 });
      const progress = JSON.parse(account.progress);
      const wallet = JSON.parse(progress.values.hk_wallet_v2);
      // Validate the settled race with the same rules used for records in the account save.
      // The board owns the ranking entry; the account save has an independent revision.
      let round = R.bestPayout(wallet);
      if (Object.hasOwn(data, 'round')) {
        const candidate = R.bestPayout({ horseBest: data.round });
        if (!candidate) return Response.json({ error: 'horse-round-invalid' }, { status: 422 });
        if (!round || M.cmp(candidate.creditedPayout, round.creditedPayout) > 0) round = candidate;
      }
      if (!round) return Response.json({ error: 'horse-no-payout' }, { status: 409 });
      const amount = M.full(round.creditedPayout), amountKey = M.key(amount);
      const existing = this.sql.exec('SELECT amountKey FROM horse_payouts WHERE owner=?', account.owner).toArray()[0];
      const updated = !existing || amountKey > existing.amountKey;
      if (updated) {
        this.sql.exec(`INSERT INTO horse_payouts(owner,nameKey,amount,amountKey,stake,race,recordedAt) VALUES(?,?,?,?,?,?,?)
          ON CONFLICT(owner) DO UPDATE SET nameKey=excluded.nameKey,amount=excluded.amount,amountKey=excluded.amountKey,
          stake=excluded.stake,race=excluded.race,recordedAt=excluded.recordedAt`,
        account.owner, W.moderationName(account.name), amount, amountKey,
        M.full(round.stake), R.meeting(round.data).name, Date.now());
      }
      return Response.json({ ...this.board(account), updated });
    } catch (error) {
      if (error.status) return Response.json({ error: error.message }, { status: error.status });
      throw error;
    }
  }
}
