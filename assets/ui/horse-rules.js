(function (root) {
  'use strict';

  const M = root.HKAmounts || (typeof require === 'function' ? require('./amounts.js') : null);
  const fieldSize = 8;
  const cardSize = 0x100000000;
  const stable = [
    ['アサヒノカゼ', '#e6ebe8', '#425665', '#542e26', '逃げ'],
    ['ベニツバキ', '#e55251', '#fff4ec', '#935039', '先行'],
    ['アオナギ', '#65adda', '#17385e', '#50322a', '差し'],
    ['シロガネ', '#d8baee', '#654382', '#a4a7a2', '追込'],
    ['コガネマル', '#f0be4e', '#452a17', '#ad7441', '先行'],
    ['ミドリカゲ', '#67c997', '#174836', '#352821', '差し'],
    ['サクラホマレ', '#f18cb4', '#812a59', '#a35739', '逃げ'],
    ['カゲムシャ', '#9496eb', '#342769', '#29262a', '追込']
  ].map(([name, color, trim, coat, style], i) => Object.freeze({ number: i + 1, name, color, trim, coat, style }));
  const betTypes = Object.freeze({
    win: { label: '単勝', size: 1, depth: 1, ordered: true, hint: '1着になる馬' },
    place: { label: '複勝', size: 1, depth: 3, ordered: false, hint: '3着以内に入る馬' },
    quinella: { label: '馬連', size: 2, depth: 2, ordered: false, hint: '1・2着の2頭 · 順不同' },
    exacta: { label: '馬単', size: 2, depth: 2, ordered: true, hint: '1・2着の2頭 · 着順どおり' },
    wide: { label: 'ワイド', size: 2, depth: 3, ordered: false, hint: '3着以内に入る2頭 · 順不同' },
    trio: { label: '3連複', size: 3, depth: 3, ordered: false, hint: '1〜3着の3頭 · 順不同' },
    trifecta: { label: '3連単', size: 3, depth: 3, ordered: true, hint: '1〜3着の3頭 · 着順どおり' }
  });
  const betLabels = Object.freeze(Object.fromEntries(Object.entries(betTypes).map(([kind, type]) => [kind, type.label])));
  const maxMultiplier = 5000;
  const straight = 211, radius = 132, metres = 1600, goal = 320;
  const lap = 4 * straight + 2 * Math.PI * radius;
  const course = Object.freeze({ straight, radius, metres, goal, lap, start: goal + lap - metres });
  const conditionLabels = ['落ち着きあり', '軽やか', '好気配', '絶好調'];
  const validSeed = n => Number.isInteger(n) && n >= 0 && n < cardSize;
  const validHorse = n => Number.isInteger(n) && n >= 1 && n <= fieldSize;
  const legacyKind = kind => kind === 'win' || kind === 'place';

  function random(max) {
    const sample = new Uint32Array(1);
    const limit = cardSize - cardSize % max;
    do { root.crypto.getRandomValues(sample); } while (sample[0] >= limit);
    return sample[0] % max;
  }

  function seeded(seed) {
    let state = seed;
    return max => {
      state = (state + 0x6d2b79f5) >>> 0;
      let bits = Math.imul(state ^ state >>> 15, state | 1);
      bits ^= bits + Math.imul(bits ^ bits >>> 7, bits | 61);
      return ((bits ^ bits >>> 14) >>> 0) * max / cardSize | 0;
    };
  }


  function makeCourse(venue, lap, length, goal, direction, features = {}) {
    return Object.freeze({
      venue, lap, straight: length / 2, radius: (lap - 2 * length) / (2 * Math.PI), goal, direction,
      color: features.color || '#284838', hills: features.hills || [], landmarks: features.landmarks || 'trees',
      circuit: features.circuit || ''
    });
  }

  const tokyo = makeCourse('東京競馬場', 2083.1, 640, 525.9, -1, {
    color: '#254668', hills: [[-470, -310, 2], [1070, 1210, 2.7]], landmarks: 'city'
  });
  const nakayama = makeCourse('中山競馬場', 1667.1, 425, 310, 1, {
    color: '#4f3b62', circuit: '内', hills: [[-180, -70, 2.2], [100, 415, 5.3]]
  });
  const kyoto = makeCourse('京都競馬場', 1894.3, 535, 403.7, 1, {
    color: '#305940', circuit: '外', hills: [[-1180, -820, 4.3]], landmarks: 'pond'
  });
  const hanshin = makeCourse('阪神競馬場', 1689, 490, 356.5, 1, {
    color: '#713937', circuit: '内', hills: [[-190, -70, 1.8]], landmarks: 'trees'
  });

  const nakayamaOuter = makeCourse('中山競馬場', 1839.7, 460, 310, 1, {
    color: nakayama.color, circuit: '外', hills: nakayama.hills
  });
  const kyotoInner = makeCourse('京都競馬場', 1782.8, 490, 328.4, 1, {
    color: kyoto.color, circuit: '内', hills: [[-1000, -750, 3.1]], landmarks: 'pond'
  });
  const hanshinOuter = makeCourse('阪神競馬場', 2089, 620, 473.6, 1, {
    color: hanshin.color, circuit: '外', hills: hanshin.hills
  });
  const chukyo = makeCourse('中京競馬場', 1705.9, 500, 412.5, -1, {
    color: '#145e68', hills: [[-340, -240, 2], [-1190, -950, 3.5]]
  });

  function makeEvent([id, name, base, metres, seconds, eligibility, branch], original = false) {
    const start = ((base.goal - metres) % base.lap + base.lap) % base.lap;
    const route = Object.freeze({ ...base, id, start, metres, branch });
    return Object.freeze({ id, name, course: route, seconds, eligibility, original });
  }

  // Keep the original form templates stable for tickets stored before additional events.
  const originalEvents = Object.freeze([
    ['derby', '日本ダービー', tokyo, 2400, 141.4, '3歳', ''],
    ['takarazuka', '宝塚記念', hanshin, 2200, 130.9, '3歳以上', 'outer'],
    ['mile', 'マイルチャンピオンシップ', kyoto, 1600, 91.7, '3歳以上', 'chute'],
    ['japan-cup', 'ジャパンカップ', tokyo, 2400, 140.9, '3歳以上', ''],
    ['arima', '有馬記念', nakayama, 2500, 151.4, '3歳以上', 'outer']
  ].map(data => makeEvent(data, true)));
  const events = Object.freeze([...originalEvents, ...[
    ['takamatsu', '高松宮記念', chukyo, 1200, 67.0, '4歳以上', ''],
    ['osaka', '大阪杯', hanshin, 2000, 117.3, '4歳以上', ''],
    ['ouka', '桜花賞', hanshinOuter, 1600, 91.8, '3歳牝', 'chute'],
    ['satsuki', '皐月賞', nakayama, 2000, 117.5, '3歳', ''],
    ['tenno-spring', '天皇賞（春）', kyoto, 3200, 192.1, '4歳以上', ''],
    ['nhk-mile', 'NHKマイルカップ', tokyo, 1600, 91.8, '3歳', 'chute'],
    ['victoria', 'ヴィクトリアマイル', tokyo, 1600, 91.4, '4歳以上牝', 'chute'],
    ['oaks', 'オークス', tokyo, 2400, 142.7, '3歳牝', ''],
    ['yasuda', '安田記念', tokyo, 1600, 91.1, '3歳以上', 'chute'],
    ['sprinters', 'スプリンターズステークス', nakayamaOuter, 1200, 66.9, '3歳以上', ''],
    ['shuka', '秋華賞', kyotoInner, 2000, 117.9, '3歳牝', ''],
    ['kikka', '菊花賞', kyoto, 3000, 182.7, '3歳', ''],
    ['tenno-autumn', '天皇賞（秋）', tokyo, 2000, 115.7, '3歳以上', ''],
    ['queen-elizabeth', 'エリザベス女王杯', kyoto, 2200, 130.7, '3歳以上牝', ''],
    ['hanshin-jf', '阪神ジュベナイルフィリーズ', hanshinOuter, 1600, 93.0, '2歳牝', 'chute'],
    ['asahi-fs', '朝日杯フューチュリティステークス', hanshinOuter, 1600, 92.8, '2歳', 'chute'],
    ['hopeful', 'ホープフルステークス', nakayama, 2000, 119.8, '2歳', '']
  ].map(data => makeEvent(data))]);
  const randomEvent = (pick = random) => events[pick(events.length)];

  const legacyEvent = Object.freeze({
    id: 'aoba', name: '青葉マイルカップ',
    course: Object.freeze({ ...course, id: 'aoba', venue: '青葉競馬場', color: '#305940', direction: 1, hills: [], landmarks: 'trees' })
  });
  const event = id => events.find(item => item.id === id);
  const meeting = data => data?.version === 3 ? event(data.event) : legacyEvent;
  const prefix = [
    'アサギ', 'オウミ', 'ハヤセ', 'シラナミ', 'ユウナギ', 'クロガネ', 'カガリ', 'シノノメ',
    'ホシカゲ', 'アヤメ', 'サワラビ', 'ユキワリ', 'イカヅチ', 'ツキシロ', 'ヤマアオイ', 'ミナモ'
  ];
  const newPrefix = [
    'スミレ', 'ヤチヨ', 'トキワ', 'アケボノ', 'アオイ', 'セツゲツ', 'クチナシ', 'カスガ',
    'ネムノキ', 'イワカガミ', 'フユツバキ', 'トキワギ', 'ユズリハ', 'シラユキ', 'ソヨギ', 'フウカ',
    'カンゲツ', 'ナナツボシ', 'オトワ', 'キヌガサ', 'キキョウ', 'アキツ', 'ヒメユリ', 'スズラン',
    'ホオズキ', 'ツキノワ', 'アオバ', 'シロカエデ', 'タツタ', 'ハルアラシ', 'ウスギヌ', 'ハクラン'
  ];
  const suffix = ['カノープス', 'ハルカゼ', 'レイライン', 'カナタ', 'シラベ', 'エクリプス', 'ホタル', 'ルミナス'];
  const pastEvents = [
    ['新馬戦', '中山', 1600, 12], ['未勝利戦', '阪神', 1800, 12], ['1勝クラス', '京都', 2000, 14],
    ['2勝クラス', '東京', 1800, 14], ['オープン特別', '中山', 2200, 14],
    ['京成杯', '中山', 2000, 16], ['共同通信杯', '東京', 1800, 14],
    ['きさらぎ賞', '京都', 1800, 14], ['皐月賞', '中山', 2000, 18], ['青葉賞', '東京', 2400, 18]
  ];

  function profile(id) {
    const pick = seeded((id + 1) * 771947 + 100007);
    const extra = id < 128 ? -1 : (id - 128) % newPrefix.length;
    const names = extra < 0 ? prefix : newPrefix;
    const index = extra < 0 ? id : id - 128;
    const age = extra < 0 ? id % 16 < 8 ? 3 : 4 + pick(4) : extra < 16 ? 2 : extra < 24 ? 3 : 4 + pick(4);
    const rating = 57 + pick(37);
    const preferred = [1600, 1800, 2000, 2200, 2400, 2500][pick(6)];
    const style = ['逃げ', '先行', '差し', '追込'][pick(4)];
    const coat = stable[pick(stable.length)].coat;
    const sex = extra < 0 || (extra >= 8 && extra < 16) ? pick(5) < 2 ? '牝' : '牡' : '牝';
    const record = [];
    const count = age === 2 ? 3 + pick(3) : age === 3 ? 4 + pick(4) : 7 + (age - 3) * 3 + pick(6);
    for (let i = 0; i < count; i++) {
      let contest;
      if (i === 0) contest = pastEvents[0];
      else if (age === 3 && i > 1) contest = pastEvents[5 + pick(5)];
      else if (age > 3 && i > 4 && pick(3) !== 0) {
        const past = originalEvents[pick(originalEvents.length)];
        contest = [past.name, past.course.venue.replace('競馬場', ''), past.course.metres, 18];
      } else contest = pastEvents[1 + pick(4)];
      const [name, venue, distance, field] = contest;
      const metres = age === 2 ? Math.min(distance, 1800) : distance;
      const form = Math.max(.1, Math.min(.94, (rating - 40) / 60 - Math.abs(metres - preferred) / 4200));
      const finish = 1 + Math.min(field - 1, Math.floor((pick(1000) / 1000) ** (1.1 + form * 2.8) * field));
      record.unshift({ name, venue, metres, field, finish });
    }
    const wins = record.filter(r => r.finish === 1).length;
    const placed = record.filter(r => r.finish <= 3).length;
    return {
      id, name: names[index % names.length] + suffix[(Math.floor(index / names.length) + index % names.length * 3) % suffix.length],
      age, sex, style, coat, rating, preferred, runs: count, wins, placed, recent: record.slice(0, 5)
    };
  }

  function candidatesFor(group, edition) {
    const initial = Array.from({ length: 16 }, (_, i) => group * 16 + i);
    if (edition.original) return (edition.eligibility === '3歳' ? initial.slice(0, 8) : initial).map(profile);
    const additional = Array.from({ length: newPrefix.length }, (_, i) => 128 + group * newPrefix.length + i);
    const eligibility = edition.eligibility;
    const age = Number(eligibility[0]);
    return [...initial, ...additional].map(profile).filter(horse =>
      (eligibility.includes('以上') ? horse.age >= age : horse.age === age) &&
      (!eligibility.endsWith('牝') || horse.sex === '牝')
    );
  }

  function eventRunners(seed, edition, pick) {
    const candidates = candidatesFor(seed % 8, edition);
    return stable.map((gate, i) => {
      const form = candidates.splice(pick(candidates.length), 1)[0];
      const condition = pick(4);
      const speed = Math.max(52, form.rating + pick(7) - 3);
      const distanceFit = Math.max(0, 16 - Math.floor(Math.abs(edition.course.metres - form.preferred) / 50));
      const weight = 17 + (speed - 52) * 2 + condition * 6 + distanceFit + form.recent.filter(r => r.finish <= 3).length * 3;
      return { ...form, number: i + 1, color: gate.color, trim: gate.trim, speed, condition: conditionLabels[condition], weight };
    });
  }

  function rates(weights, index, total) {
    const weight = weights[index], win = weight / total;
    let place = win;
    // A place ticket pays for a finish in any of the first three positions.
    weights.forEach((first, i) => {
      if (i === index) return;
      const chance = first / total, left = total - first;
      place += chance * weight / left;
      weights.forEach((second, j) => {
        if (j !== index && j !== i) place += chance * second / left * weight / (left - second);
      });
    });
    return { win: Math.floor(9 / win), place: Math.floor(9 / place) };
  }

  function card(seed, eventId) {
    if (!validSeed(seed)) throw Error('invalid-race');
    const pick = seeded(seed);
    const edition = event(eventId);
    const horses = edition ? eventRunners(seed, edition, pick) : stable.map(horse => {
      const speed = 58 + pick(38), condition = pick(4);
      const weight = 18 + (speed - 58) * 2 + condition * 7;
      return { ...horse, speed, condition: conditionLabels[condition], weight };
    });
    const weights = horses.map(horse => horse.weight);
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    return horses.map((horse, i) => ({ ...horse, odds: rates(weights, i, total) }));
  }

  const betType = kind => typeof kind === 'string' && Object.hasOwn(betTypes, kind) ? betTypes[kind] : null;
  const horseList = horses => Array.isArray(horses) && horses.length <= fieldSize &&
    Array.from(horses).every(validHorse) && new Set(horses).size === horses.length;
  const normal = (type, horses) => type.ordered ? [...horses] : [...horses].sort((a, b) => a - b);
  const key = (kind, horses) => kind + ':' + normal(betType(kind), horses).join('-');

  function combinations(horses, size, ordered) {
    if (!size) return [[]];
    return horses.flatMap((number, i) => combinations(
      ordered ? horses.filter(n => n !== number) : horses.slice(i + 1), size - 1, ordered
    ).map(tail => [number, ...tail]));
  }

  function selections(kind, horses, mode = 'normal') {
    const type = betType(kind);
    if (!type || !horseList(horses)) return [];
    const sorted = [...horses].sort((a, b) => a - b);
    if (mode === 'box' && type.size > 1) return combinations(sorted, type.size, type.ordered);
    if (mode === 'wheel' && type.size > 1 && horses.length >= type.size) {
      const [anchor, ...opponents] = horses;
      return combinations(opponents, type.size - 1, type.ordered).map(tail => normal(type, [anchor, ...tail]));
    }
    return mode === 'normal' && horses.length === type.size ? [normal(type, horses)] : [];
  }

  let previousMarket;
  function markets(seed, eventId) {
    if (previousMarket?.seed === seed && previousMarket.eventId === eventId) return previousMarket;
    const runners = card(seed, eventId), weights = runners.map(h => h.weight), numbers = runners.map(h => h.number);
    const total = weights.reduce((sum, w) => sum + w, 0);
    const probabilities = new Map();
    function add(kind, horses, probability) {
      const id = key(kind, horses);
      probabilities.set(id, (probabilities.get(id) || 0) + probability);
    }
    for (const [a, b, c] of combinations(numbers, 3, true)) {
      const first = weights[a - 1], second = weights[b - 1], third = weights[c - 1];
      const p = first / total * second / (total - first) * third / (total - first - second);
      add('quinella', [a, b], p);
      add('exacta', [a, b], p);
      add('trio', [a, b, c], p);
      add('trifecta', [a, b, c], p);
      for (const pair of [[a, b], [a, c], [b, c]]) add('wide', pair, p);
    }
    const entries = Object.fromEntries(Object.entries(betTypes).map(([kind, type]) =>
      [kind, combinations(numbers, type.size, type.ordered).map(horses => ({
        horses, units: type.size === 1 ? runners[horses[0] - 1].odds[kind] :
          Math.min(maxMultiplier * 10, Math.floor(9 / probabilities.get(key(kind, horses))))
      }))]
    ));
    const byKey = new Map(Object.entries(entries).flatMap(([kind, values]) =>
      values.map(item => [key(kind, item.horses), item.units])));
    previousMarket = { seed, eventId, entries, byKey };
    return previousMarket;
  }

  const odds = (seed, kind, horses, eventId) => markets(seed, eventId).byKey.get(key(kind, horses));
  const offers = (seed, kind, eventId) => markets(seed, eventId).entries[kind];
  const tickets = (stake, data) => data.version === 1 ? [{ kind: data.kind, horses: [data.horse], stake }] : data.tickets;

  function valid(data) {
    if (!data || !validSeed(data.seed) || !horseList(data.order) || data.order.length !== fieldSize) return false;
    if (data.version === 1) return validHorse(data.horse) && legacyKind(data.kind);
    if (data.version !== 2 && (data.version !== 3 || !event(data.event))) return false;
    if (!Array.isArray(data.tickets) || !data.tickets.length || data.tickets.length > 520) return false;
    const ids = new Set();
    for (const ticket of data.tickets) {
      const type = betType(ticket?.kind);
      if (!type || !horseList(ticket.horses) || ticket.horses.length !== type.size ||
        !M.valid(ticket.stake) || M.cmp(ticket.stake, 1) < 0) return false;
      const id = key(ticket.kind, ticket.horses);
      if (ids.has(id)) return false;
      ids.add(id);
    }
    return true;
  }

  function drawOrder(seed, pick, eventId) {
    const runners = card(seed, eventId), order = [];
    while (runners.length) {
      const total = runners.reduce((sum, runner) => sum + runner.weight, 0);
      let value = pick(total);
      if (!Number.isInteger(value) || value < 0 || value >= total) throw Error('invalid-race');
      const index = runners.findIndex(runner => (value -= runner.weight) < 0);
      order.push(runners.splice(index, 1)[0].number);
    }
    return order;
  }

  function draw(seed, horse, kind, pick = random) {
    if (!validHorse(horse) || !legacyKind(kind)) throw Error('invalid-bet');
    return { version: 1, seed, horse, kind, order: drawOrder(seed, pick) };
  }

  const watch = (seed, pick = random) => ({ version: 2, seed, tickets: [], order: drawOrder(seed, pick) });

  function drawTickets(seed, entries, pick = random) {
    const data = { version: 2, seed, tickets: entries, order: drawOrder(seed, pick) };
    if (!valid(data)) throw Error('invalid-bet');
    return data;
  }

  function drawEvent(eventId, seed, entries, pick = random) {
    if (!event(eventId)) throw Error('invalid-race');
    const data = { version: 3, event: eventId, seed, tickets: entries, order: drawOrder(seed, pick, eventId) };
    if (entries.length && !valid(data)) throw Error('invalid-bet');
    return data;
  }

  function formOf(form, id) {
    const record = form?.[id];
    const count = n => Number.isSafeInteger(n) && n >= 0;
    if (!record || !count(record.runs) || !count(record.wins) || !count(record.placed) ||
      record.placed > record.runs || record.wins > record.placed || !Array.isArray(record.recent)) {
      return { runs: 0, wins: 0, placed: 0, recent: [] };
    }
    const recent = record.recent.slice(0, 5).filter(r => r && event(r.event) && validHorse(r.finish));
    return { runs: record.runs, wins: record.wins, placed: record.placed, recent };
  }

  function formAfter(form, data) {
    const entries = { ...form };
    for (const horse of card(data.seed, data.event)) {
      const { runs, wins, placed, recent } = formOf(entries, horse.id);
      const finish = data.order.indexOf(horse.number) + 1;
      entries[horse.id] = {
        runs: runs + 1, wins: wins + Number(finish === 1), placed: placed + Number(finish <= 3),
        recent: [{ event: data.event, finish }, ...recent].slice(0, 5)
      };
    }
    return entries;
  }

  function wins(kind, horses, order) {
    const type = betType(kind);
    const finish = order.slice(0, type.depth);
    return type.ordered ? horses.every((number, i) => number === finish[i]) : horses.every(number => finish.includes(number));
  }

  function ticketResult(seed, ticket, order, eventId) {
    const units = odds(seed, ticket.kind, ticket.horses, eventId);
    const hit = wins(ticket.kind, ticket.horses, order);
    return { ...ticket, units, hit, payout: hit ? quote(ticket.stake, units) : 0 };
  }

  function payout(stake, data) {
    if (!valid(data)) throw Error('invalid-race');
    const entries = tickets(stake, data);
    if (M.cmp(M.sum(entries.map(ticket => ticket.stake)), stake) !== 0) throw Error('invalid-bet');
    return M.sum(entries.map(ticket => ticketResult(data.seed, ticket, data.order, data.version === 3 ? data.event : undefined).payout));
  }

  function rankedPayout(round) {
    if (round?.game !== 'horse' || round.variant !== 'standard' || typeof round.id !== 'string' ||
      !/^[a-f0-9-]{32,36}$/.test(round.id) || !Number.isSafeInteger(round.at) ||
      !Number.isSafeInteger(round.settledAt) || round.at < 1 || round.settledAt < round.at ||
      !M.valid(round.stake) || M.cmp(round.stake, 1) < 0 || !M.valid(round.creditedPayout) ||
      M.cmp(round.creditedPayout, 1) < 0 || !M.rebirth.valid(round.rebirths) ||
      ![1, 2].includes(round.boostVersion) || !M.integer(round.basePayout) || !M.integer(round.payout)) return false;
    try {
      const base = payout(round.stake, round.data);
      const credited = M.rebirth.casinoBoost(base, round.rebirths, 'standard', round.boostVersion);
      return M.cmp(base, round.basePayout) === 0 && M.cmp(credited, round.payout) === 0 &&
        M.cmp(round.creditedPayout, credited) <= 0;
    } catch { return false; }
  }

  function bestPayout(wallet) {
    let best = null;
    for (const round of [wallet?.horseBest, ...(Array.isArray(wallet?.history) ? wallet.history.slice(0, 8) : [])]) {
      if (round?.game !== 'horse' || !M.valid(round.creditedPayout)) continue;
      if ((!best || M.cmp(round.creditedPayout, best.creditedPayout) > 0) && rankedPayout(round)) best = round;
    }
    return best;
  }

  function quote(stake, odds) {
    return M.pack(BigInt(M.full(stake)) * BigInt(odds) / 10n);
  }

  function finishTimes(data) {
    const pick = seeded(data.seed ^ 0x6f14c523);
    const times = [];
    if (data.version === 1) {
      let seconds = 11.3 + pick(7) / 20;
      for (const number of data.order) {
        times[number - 1] = seconds;
        seconds += 0.09 + pick(9) / 25;
      }
      return times;
    }
    let centiseconds = (data.version === 3 ? Math.round(meeting(data).seconds * 100) : 9200) + pick(381);
    for (const number of data.order) {
      times[number - 1] = centiseconds / 100;
      centiseconds += 1 + pick(41);
    }
    return times;
  }

  function distanceAt(seconds, finish, style) {
    const time = Math.max(0, Math.min(seconds / finish, 1));
    const early = { '逃げ': 0.36, '先行': 0.13, '差し': -0.13, '追込': -0.32 }[style];
    // All pacing curves meet the finish at exactly their recorded time.
    const distance = time + time * (1 - time) * (early - 0.42 + 0.42 * time);
    return distance + Math.max(0, seconds - finish) * 0.044;
  }

  function progressAt(seconds, finish, style, number, seed) {
    if (seconds <= 0) return 0;
    const early = { '逃げ': .049, '先行': .022, '差し': -.022, '追込': -.049 }[style];
    const rhythmAt = time => Math.sin(time * Math.PI * 5 + (seed % 23 + number * 13) / 4) * .019;
    if (seconds >= finish) {
      const exitSpeed = (1 - early - rhythmAt(1)) / finish;
      return 1 + exitSpeed / .65 * (1 - Math.exp(-(seconds - finish) * .65));
    }
    const time = seconds / finish;
    const acceleration = .6 * time * Math.exp(-time * 65);
    return time + time * (1 - time) * (early + rhythmAt(time)) - acceleration;
  }

  function sector(distance, route = legacyEvent.course) {
    const { start, lap, radius, straight, metres, branch, goal } = route;
    const track = (start + distance) % lap;
    const bend = Math.PI * radius;
    if (distance >= metres) return '入線';
    if (distance < 20) return '発走';
    if (branch === 'chute' && track < 2 * straight + bend && distance < 400) return '向正面';
    if (track < 2 * straight) return metres - distance <= goal ? '最後の直線' : 'スタンド前';
    if (track < 2 * straight + bend / 2) return '第1コーナー';
    if (track < 2 * straight + bend) return '第2コーナー';
    if (track < 4 * straight + bend) return '向正面';
    return track < 4 * straight + bend * 1.5 ? '第3コーナー' : '第4コーナー';
  }

  function elevation(route, distance) {
    return route.hills.reduce((height, [start, crest, peak]) => {
      const fromStart = distance - route.goal - start;
      const at = (fromStart % route.lap + route.lap) % route.lap;
      const f = at / (crest - start);
      if (f >= 2) return height;
      return height + peak * (.5 - .5 * Math.cos(f * Math.PI));
    }, 0);
  }

  function point(distance, offset = 0, route = legacyEvent.course) {
    const { lap, radius, straight, direction } = route, r = radius + offset;
    let d = (distance % lap + lap) % lap, x, z;
    const bend = Math.PI * radius;
    if (d < 2 * straight) {
      x = straight - d;
      z = r;
    } else if (d < 2 * straight + bend) {
      const angle = Math.PI / 2 + (d - 2 * straight) / radius;
      x = -straight + r * Math.cos(angle);
      z = r * Math.sin(angle);
    } else if (d < 4 * straight + bend) {
      x = -straight + d - 2 * straight - bend;
      z = -r;
    } else {
      const angle = -Math.PI / 2 + (d - 4 * straight - bend) / radius;
      x = straight + r * Math.cos(angle);
      z = r * Math.sin(angle);
    }
    return { x: x * direction, y: elevation(route, distance), z };
  }

  function racePoint(route, distance, offset = 0) {
    const d = route.start + distance;
    if (route.branch === 'chute') {
      const back = 2 * route.straight + Math.PI * route.radius;
      if (d < back) return { x: (-route.straight + d - back) * route.direction, y: 0, z: -route.radius - offset };
    }
    if (route.branch === 'outer' && distance < 185) {
      const t = Math.max(0, distance) / 185;
      offset += 23 * (1 - t * t * (3 - 2 * t));
    }
    return point(d, offset, route);
  }

  function nextSeed(previous) {
    const group = (previous % 8 + 1 + random(7)) % 8;
    return ((random(cardSize) & ~7) | group) >>> 0;
  }

  const api = Object.freeze({
    betLabels, betTypes, maxMultiplier, course, events, event, randomEvent, meeting, card, newSeed: () => random(cardSize), nextSeed, draw, drawTickets, drawEvent, watch,
    valid, payout, bestPayout, quote, key, selections, odds, offers, tickets, ticketResult, wins, finishTimes, distanceAt,
    progressAt, sector, point, racePoint, formOf, formAfter
  });
  root.HKHorseRules = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
