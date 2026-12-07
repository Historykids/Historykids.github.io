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
  const betLabels = Object.freeze({ win: '単勝', place: '複勝' });
  const conditionLabels = ['落ち着きあり', '軽やか', '好気配', '絶好調'];
  const validSeed = n => Number.isInteger(n) && n >= 0 && n < cardSize;
  const validHorse = n => Number.isInteger(n) && n >= 1 && n <= fieldSize;
  const validKind = kind => kind === 'win' || kind === 'place';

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

  function valid(data) {
    return !!data && data.version === 1 && validSeed(data.seed) &&
      validHorse(data.horse) && validKind(data.kind) &&
      Array.isArray(data.order) && data.order.length === fieldSize &&
      new Set(data.order).size === fieldSize && Array.from(data.order).every(validHorse);
  }

  function draw(seed, horse, kind, pick = random) {
    if (!validHorse(horse) || !validKind(kind)) throw Error('invalid-bet');
    const runners = card(seed), order = [];
    while (runners.length) {
      const total = runners.reduce((sum, runner) => sum + runner.weight, 0);
      let value = pick(total);
      if (!Number.isInteger(value) || value < 0 || value >= total) throw Error('invalid-race');
      const index = runners.findIndex(runner => (value -= runner.weight) < 0);
      order.push(runners.splice(index, 1)[0].number);
    }
    return { version: 1, seed, horse, kind, order };
  }

  function payout(stake, data) {
    if (!valid(data)) throw Error('invalid-race');
    const rank = data.order.indexOf(data.horse);
    return rank < (data.kind === 'win' ? 1 : 3) ? quote(stake, card(data.seed)[data.horse - 1].odds[data.kind]) : 0;
  }

  function quote(stake, odds) {
    return M.pack(BigInt(M.full(stake)) * BigInt(odds) / 10n);
  }

  function finishTimes(data) {
    const pick = seeded(data.seed ^ 0x6f14c523);
    const times = [];
    let seconds = 11.3 + pick(7) / 20;
    for (const number of data.order) {
      times[number - 1] = seconds;
      seconds += 0.09 + pick(9) / 25;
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

  const api = Object.freeze({
    betLabels, card, newSeed: () => random(cardSize), draw, valid, payout, quote, finishTimes, distanceAt
  });
  root.HKHorseRules = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
