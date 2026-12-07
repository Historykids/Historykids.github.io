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

  function card(seed) {
    if (!validSeed(seed)) throw Error('invalid-race');
    const pick = seeded(seed);
    const horses = stable.map(horse => {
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
  function markets(seed) {
    if (previousMarket?.seed === seed) return previousMarket;
    const runners = card(seed), weights = runners.map(h => h.weight), numbers = runners.map(h => h.number);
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
    previousMarket = { seed, entries, byKey };
    return previousMarket;
  }

  const odds = (seed, kind, horses) => markets(seed).byKey.get(key(kind, horses));
  const offers = (seed, kind) => markets(seed).entries[kind];
  const tickets = (stake, data) => data.version === 1 ? [{ kind: data.kind, horses: [data.horse], stake }] : data.tickets;

  function valid(data) {
    if (!data || !validSeed(data.seed) || !horseList(data.order) || data.order.length !== fieldSize) return false;
    if (data.version === 1) return validHorse(data.horse) && legacyKind(data.kind);
    if (data.version !== 2 || !Array.isArray(data.tickets) || !data.tickets.length || data.tickets.length > 520) return false;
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

  function drawOrder(seed, pick) {
    const runners = card(seed), order = [];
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

  function wins(kind, horses, order) {
    const type = betType(kind);
    const finish = order.slice(0, type.depth);
    return type.ordered ? horses.every((number, i) => number === finish[i]) : horses.every(number => finish.includes(number));
  }

  function ticketResult(seed, ticket, order) {
    const units = odds(seed, ticket.kind, ticket.horses);
    const hit = wins(ticket.kind, ticket.horses, order);
    return { ...ticket, units, hit, payout: hit ? quote(ticket.stake, units) : 0 };
  }

  function payout(stake, data) {
    if (!valid(data)) throw Error('invalid-race');
    const entries = tickets(stake, data);
    if (M.cmp(M.sum(entries.map(ticket => ticket.stake)), stake) !== 0) throw Error('invalid-bet');
    return M.sum(entries.map(ticket => ticketResult(data.seed, ticket, data.order).payout));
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
    let centiseconds = 9200 + pick(381);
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
    if (seconds >= finish) return 1 + .016 * (1 - Math.exp(-(seconds - finish) * .7));
    const time = seconds / finish;
    const early = { '逃げ': .049, '先行': .022, '差し': -.022, '追込': -.049 }[style];
    const rhythm = Math.sin(time * Math.PI * 5 + (seed % 23 + number * 13) / 4) * .019;
    const acceleration = .6 * time * Math.exp(-time * 65);
    return time + time * (1 - time) * (early + rhythm) - acceleration;
  }

  function sector(distance) {
    const track = (course.start + distance) % lap;
    const bend = Math.PI * radius;
    if (distance >= metres) return '入線';
    if (track < 2 * straight) return distance < 30 ? '発走' : '最後の直線';
    if (track < 2 * straight + bend / 2) return '第1コーナー';
    if (track < 2 * straight + bend) return '第2コーナー';
    if (track < 4 * straight + bend) return '向正面';
    return track < 4 * straight + bend * 1.5 ? '第3コーナー' : '第4コーナー';
  }

  function point(distance, offset = 0) {
    const r = radius + offset;
    let d = (distance % lap + lap) % lap;
    if (d < 2 * straight) return { x: straight - d, z: r };
    d -= 2 * straight;
    if (d < Math.PI * radius) {
      const angle = Math.PI / 2 + d / radius;
      return { x: -straight + r * Math.cos(angle), z: r * Math.sin(angle) };
    }
    d -= Math.PI * radius;
    if (d < 2 * straight) return { x: -straight + d, z: -r };
    const angle = -Math.PI / 2 + (d - 2 * straight) / radius;
    return { x: straight + r * Math.cos(angle), z: r * Math.sin(angle) };
  }

  const api = Object.freeze({
    betLabels, betTypes, maxMultiplier, course, card, newSeed: () => random(cardSize), draw, drawTickets, watch,
    valid, payout, quote, key, selections, odds, offers, tickets, ticketResult, wins, finishTimes, distanceAt,
    progressAt, sector, point
  });
  root.HKHorseRules = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
