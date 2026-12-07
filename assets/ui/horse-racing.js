(function () {
  'use strict';

  const R = window.HKHorseRules, W = window.HKWallet, M = window.HKAmounts, P = M.rebirth;
  const $ = id => document.getElementById(id);
  const kinds = Object.keys(R.betTypes);
  const countdown = 2.8, defaultStake = 10, clockKey = 'hk_horse_clock_v2', cardKey = 'hk_horse_draw_v1';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const money = n => M.format(n) + '両';
  const oddsText = units => (units / 10).toFixed(1) + '倍';
  const numbers = n => n.toLocaleString('ja-JP');
  const timeText = (seconds, decimals = 1) => {
    const factor = 10 ** decimals, ticks = Math.max(0, Math.round(seconds * factor));
    return Math.floor(ticks / (60 * factor)) + ':' + ((ticks % (60 * factor)) / factor).toFixed(decimals).padStart(3 + decimals, '0');
  };
  const labels = { paddock: 'パドック', race: 'レース中継', result: '確定着順' };
  const errors = {
    insufficient: '投票に使える両が足りません。',
    'pending-round': '途中の勝負があるよ。先にその結果を確認してね。',
    'round-gone': '進行中の馬券が見つかりません。所持金と保存記録を確認してね。',
    'wallet-invalid': '両の保存記録を読み込めません。',
    'account-changed': 'アカウントが切り替わりました。ページを開き直してね。'
  };

  function initialCard() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(cardKey));
      const meet = R.event(saved?.event);
      if (meet && Number.isInteger(saved.seed) && saved.seed === (saved.seed >>> 0)) {
        return saved.finished ? [R.randomEvent(), R.nextSeed(saved.seed)] : [meet, saved.seed];
      }
    } catch { /* The current draw can run without session storage. */ }
    return [R.randomEvent(), R.newSeed()];
  }

  let [edition, seed] = initialCard();
  let field = edition.field, roster = R.card(seed, edition.id, field), kind = 'win', pickMode = 'normal';
  const pageSize = 48;
  const pages = { market: 0, 'slip-list': 0, 'ticket-outcomes': 0 };
  let outcomes = [];
  const orbit = { yaw: 0, pitch: 0, scale: 1, manual: false };
  const viewport = $('viewport');
  const pointers = new Map();
  const officialId = () => edition.id === 'aoba' ? undefined : edition.id;
  let picks = [], slip = new Map(), selected = null, follow = false;
  let race = null, result = null, times = [], splits = [], settleAt = 0;
  let timeOrigin = performance.now(), clockBase = 0, speed = 1;
  let busy = false, saving = false, retry = false, dirty = true, scene, fallback, frameId;
  let lastUpdate = 0, drawnAt = 0, lastTicker = '', cameraSettling = false;

  const stake = () => M.input($('stake').value);
  const chosen = () => roster[selected - 1];
  const currentMode = () => result ? 'result' : race ? 'race' : 'paddock';
  const pickSets = () => R.selections(kind, picks, pickMode);
  const totalStake = () => M.sum(Array.from(slip.values(), ticket => ticket.stake));
  const canDraft = wallet => currentMode() === 'paddock' && !busy && !wallet.pending && !wallet.unavailable;
  const validStake = n => M.valid(n) && M.cmp(n, 1) >= 0;
  const span = (name, content) => {
    const el = document.createElement('span');
    el.className = name;
    el.textContent = content;
    return el;
  };

  function badge(horse) {
    const el = span('horse-number', horse.number);
    paintNumber(el, horse);
    return el;
  }

  function paintNumber(element, horse) {
    element.style.setProperty('--horse-color', horse.color);
    if (horse.ink) element.style.setProperty('--horse-ink', horse.ink);
  }

  function combination(kind, horses) {
    return horses.join(R.betTypes[kind].ordered ? ' → ' : ' － ');
  }

  function status(text = '', error = false) {
    if ($('status').textContent !== text) $('status').textContent = text;
    $('status').classList.toggle('error', error);
  }

  function fail(error) {
    status(errors[error.message] || '保存状態を確認して、もう一度試してね。', true);
  }

  function makeButton(text, name, value) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset[name] = value;
    button.textContent = text;
    return button;
  }

  function formGuide(horse, wallet) {
    const section = document.createElement('div');
    section.className = 'form-guide';
    if (!horse.recent) {
      section.textContent = 'この出走表には過去成績の記録がありません。';
      return section;
    }
    const recorded = R.formOf(wallet.horseForm, horse.id);
    const played = recorded.recent.map(r => {
      const meet = R.event(r.event);
      return { name: meet.name, venue: meet.course.venue.replace('競馬場', ''), metres: meet.course.metres, field: r.field ?? R.fieldFor(), finish: r.finish };
    });
    const wins = horse.wins + recorded.wins, placed = horse.placed + recorded.placed, runs = horse.runs + recorded.runs;
    section.append(span('form-summary', horse.sex + horse.age + '歳 · 通算 ' + runs + '戦' + wins + '勝 · 3着内 ' + placed + '回'),
      span('form-summary', '得意距離 芝 ' + numbers(horse.preferred) + 'm · 直近5走'));
    const list = document.createElement('ol');
    for (const mark of [...played, ...horse.recent].slice(0, 5)) {
      const row = document.createElement('li');
      row.append(span('form-place', mark.finish + '着'), span('', mark.name),
        span('form-dist', mark.venue + ' ' + numbers(mark.metres) + 'm · ' + mark.field + '頭'));
      row.toggleAttribute('data-placed', mark.finish <= 3);
      list.append(row);
    }
    section.append(list);
    return section;
  }

  function fillField() {
    const wallet = W.snapshot();
    $('runners').replaceChildren(...roster.map(horse => {
      const card = document.createElement('details'), row = document.createElement('summary');
      row.className = 'runner';
      row.dataset.number = horse.number;
      const info = span('runner-main', ''), name = document.createElement('b'), stats = document.createElement('small');
      info.className = 'runner-main';
      name.textContent = horse.name;
      stats.textContent = horse.condition + ' · ' + horse.style + ' · 単 ' + oddsText(horse.odds.win) + ' / 複 ' + oddsText(horse.odds.place);
      info.append(name, stats);
      row.append(badge(horse), info, span('form-label', '戦績'));
      card.append(row, formGuide(horse, wallet));
      return card;
    }));
    $('runner-picks').style.setProperty('--runner-columns', field > 8 ? Math.ceil(field / 2) : field);
    $('runner-picks').replaceChildren(...roster.map(horse => {
      const button = makeButton(String(horse.number), 'pickHorse', horse.number);
      const marker = document.createElement('small');
      marker.setAttribute('aria-hidden', 'true');
      marker.hidden = true;
      button.append(marker);
      paintNumber(button, horse);
      button.setAttribute('aria-label', horse.number + '番 ' + horse.name);
      return button;
    }));
  }

  function pageStart(id, count) {
    const last = Math.max(0, Math.ceil(count / pageSize) - 1);
    const page = pages[id] = Math.min(last, Math.max(0, pages[id]));
    const controls = $(id + '-pages');
    controls.hidden = last === 0;
    controls.querySelector('[data-page="-1"]').disabled = page === 0;
    controls.querySelector('[data-page="1"]').disabled = page === last;
    controls.querySelector('span').textContent = numbers(page + 1) + ' / ' + numbers(last + 1);
    return page * pageSize;
  }

  function market(boardChanged = false) {
    const type = R.betTypes[kind];
    // Keep alternatives visible for the final horse in a normal ticket.
    const filter = pickMode === 'normal' ? picks.slice(0, type.size - 1) : [];
    const offers = R.offers(seed, kind, officialId(), field).filter(({ horses }) => filter.every((number, i) =>
      type.ordered ? horses[i] === number : horses.includes(number)
    ));
    const marketList = $('market');
    const focused = document.activeElement?.dataset.offer;
    const base = edition.id + '/' + seed + '/' + field + '/' + kind + '/' + filter.join(',');
    if (boardChanged || base !== marketList.dataset.base) pages.market = 0;
    marketList.dataset.base = base;
    const start = pageStart('market', offers.length);
    const signature = base + '/' + start;
    if (marketList.dataset.signature !== signature) {
      marketList.dataset.signature = signature;
      marketList.scrollTop = 0;
      marketList.replaceChildren(...offers.slice(start, start + pageSize).map(({ horses, units }) => {
        const button = makeButton('', 'offer', horses.join(','));
        button.append(span('', combination(kind, horses)), span('', oddsText(units)));
        return button;
      }));
      if (focused) Array.from(marketList.children).find(button => button.dataset.offer === focused)?.focus({ preventScroll: true });
    }
    $('market-count').textContent = numbers(offers.length) + '通り';
    const open = canDraft(W.snapshot());
    const active = pickMode === 'normal' && pickSets()[0]?.join(',');
    for (const button of marketList.children) {
      button.disabled = !open;
      button.setAttribute('aria-pressed', String(button.dataset.offer === active));
    }
  }

  function showSlip() {
    const list = $('slip-list'), key = document.activeElement?.dataset.remove;
    const start = pageStart('slip-list', slip.size);
    list.scrollTop = 0;
    list.replaceChildren(...Array.from(slip).slice(start, start + pageSize).map(([id, ticket]) => {
      const row = document.createElement('li');
      const title = R.betTypes[ticket.kind].label + ' ' + combination(ticket.kind, ticket.horses);
      const remove = makeButton('×', 'remove', id);
      remove.setAttribute('aria-label', title + 'を取り消す');
      row.append(span('', title), span('', money(ticket.stake)), remove);
      return row;
    }));
    if (key) (Array.from(list.querySelectorAll('button')).find(button => button.dataset.remove === key) ||
      list.querySelector('button') || $('add-ticket')).focus({ preventScroll: true });
    $('empty-slip').hidden = !!slip.size;
    list.hidden = !slip.size;
    $('ticket-count').textContent = numbers(slip.size) + '点';
    $('total').textContent = money(totalStake());
  }

  function rolloverBudget(wallet, total) {
    const last = wallet.history.find(round => round?.game === 'horse');
    const credited = last?.creditedPayout ?? last?.payout ?? 0;
    if (!M.valid(credited) || M.cmp(credited, 50) < 0) return 0;
    const budget = M.cmp(credited, wallet.balance) < 0 ? credited : wallet.balance;
    return M.cmp(budget, total) > 0 ? M.sub(budget, total) : 0;
  }

  function renderControls(wallet = W.snapshot(), boardChanged = false) {
    const total = totalStake(), sets = pickSets(), value = stake(), mode = currentMode();
    const horse = chosen(), open = canDraft(wallet);
    const otherRound = wallet.pending && wallet.pending.game !== 'horse';
    const boost = wallet.rebirths ?? 0, budget = rolloverBudget(wallet, total);
    $('balance').textContent = wallet.unavailable ? '—' : money(wallet.balance);
    $('balance').title = wallet.unavailable ? '' : M.full(wallet.balance) + '両';
    $('boost').textContent = 'リボーン ×' + P.factor(boost);
    $('poll-state').textContent = mode !== 'paddock' || busy ? '投票締切' : otherRound ? '前の勝負を精算中' : '発売中';
    $('poll-state').toggleAttribute('data-closed', !open);
    $('open-horse-ranking').hidden = mode !== 'paddock';
    if (mode !== 'paddock' && $('horse-ranking').open) $('horse-ranking').close();
    $('phase').textContent = labels[mode];
    $('camera-horse').disabled = !horse;
    $('camera-horse').setAttribute('aria-pressed', String(follow));
    $('camera-wide').setAttribute('aria-pressed', String(!follow));
    if (horse && follow && !result) {
      $('view-horse').replaceChildren(badge(horse), document.createTextNode(horse.name + ' · ' + (race ? '追走中' : horse.condition)));
    }
    $('view-horse').hidden = !horse || !follow || !!result;
    for (const row of $('runners').querySelectorAll('[data-number]')) row.toggleAttribute('data-selected', Number(row.dataset.number) === selected);
    $('meeting-note').textContent = edition.eligibility ?
      'GⅠ · ' + edition.eligibility + ' · 重賞は毎レース抽選' : '前回のレースを復元';
    const type = R.betTypes[kind];
    $('type-hint').textContent = type.hint;
    $('bet-modes').hidden = type.size === 1;
    for (const button of document.querySelectorAll('[data-kind],[data-mode],[data-pick-horse],[data-stake],[data-remove],#stake')) {
      button.disabled = !open;
      if (button.dataset.kind) button.setAttribute('aria-pressed', String(kind === button.dataset.kind));
      if (button.dataset.mode) button.setAttribute('aria-pressed', String(pickMode === button.dataset.mode));
      if (button.dataset.pickHorse) {
        const i = picks.indexOf(Number(button.dataset.pickHorse)), marker = button.querySelector('small');
        const showRank = (pickMode === 'wheel' && i === 0) || (pickMode === 'normal' && type.ordered && type.size > 1 && i >= 0);
        button.setAttribute('aria-pressed', String(i >= 0));
        marker.hidden = !showRank;
        marker.textContent = showRank ? pickMode === 'wheel' ? '軸' : i + 1 : '';
      }
    }
    if (sets.length === 1) {
      $('pick').textContent = combination(kind, sets[0]) + ' · ' + oddsText(R.odds(seed, kind, sets[0], officialId(), field));
    } else if (sets.length > 1) {
      $('pick').textContent = (pickMode === 'wheel' ? picks[0] + '番を軸に ' : '') + numbers(sets.length) + '通り';
    } else {
      $('pick').textContent = pickMode === 'wheel' ? picks.length ? '相手の馬番を選んでね。' : '最初に軸の馬番を選んでね。' :
        picks.length ? '残り ' + (type.size - picks.length) + ' 頭の馬番を選んでね。' : '馬番かオッズを選んでね。';
    }
    market(boardChanged);
    const amount = validStake(value) ? M.mul(value, sets.length) : 0;
    const affordable = M.cmp(M.add(total, amount), wallet.balance) <= 0;
    $('add-ticket').disabled = !open || !sets.length || !validStake(value) || !affordable;
    $('add-ticket').textContent = sets.length && M.cmp(amount, 0) > 0 ?
      numbers(sets.length) + '点 · ' + money(amount) + 'を追加' : '投票かごに入れる';
    $('rollover').hidden = !open || M.cmp(budget, 0) <= 0;
    $('rollover').textContent = '転がし · 前回の払戻から最大' + money(budget) + 'を使う';
    $('clear-slip').hidden = !slip.size || !open;
    $('start').hidden = mode !== 'paddock';
    $('start').disabled = !open || !slip.size || M.cmp(total, wallet.balance) > 0;
    $('watch').hidden = mode !== 'paddock';
    $('watch').disabled = busy || !!wallet.pending || !!slip.size;
    $('race-meter').hidden = mode !== 'race';
    $('skip').hidden = retry;
    $('skip').disabled = saving;
    $('pace').setAttribute('aria-pressed', String(speed === 2));
    $('retry').hidden = !retry;
    $('blocked-link').hidden = !otherRound;
    $('collect-link').hidden = mode !== 'paddock' || !!wallet.pending || wallet.unavailable || M.cmp(wallet.balance, 1) >= 0;
    $('result').hidden = !result;
    if (wallet.unavailable) status(errors['wallet-invalid'], true);
    else if (otherRound) status('両カジノで途中の勝負を終えると、競馬で遊べるよ。');
    else if (open && !affordable && sets.length) status(errors.insufficient, true);
  }

  function renderMeeting() {
    const route = edition.course;
    $('race-title').textContent = edition.name;
    $('course-venue').textContent = route.venue;
    $('course-facts').textContent = '芝 ' + numbers(route.metres) + 'm · ' +
      (route.direction === -1 ? '左回り' : '右回り') + (route.circuit ? '・' + route.circuit : '') + ' · ' + field + '頭';
    $('distance').max = route.metres;
  }

  function saveCard(finished = false) {
    try {
      if (officialId()) sessionStorage.setItem(cardKey, JSON.stringify({ event: edition.id, seed, finished }));
      else if (finished) sessionStorage.removeItem(cardKey);
    } catch { /* A drawn race can still be played without session storage. */ }
  }

  function switchCard(nextSeed, nextEdition, nextField = nextEdition.field) {
    if (nextSeed === seed && nextEdition.id === edition.id && nextField === field) return;
    seed = nextSeed;
    edition = nextEdition;
    field = nextField;
    if (selected > field) selected = null;
    roster = R.card(seed, officialId(), field);
    renderMeeting();
    fillField();
    try { scene?.setCard(roster, edition.course); }
    catch { useMap(); }
  }

  function readClock(round) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(clockKey));
      if (saved?.id === round.id && [1, 2].includes(saved.speed)) {
        if (Number.isFinite(saved.played) && Number.isFinite(saved.at)) return saved;
      }
    } catch { /* The wallet holds the default start time. */ }
    return { played: 0, at: round.at, speed: 1 };
  }

  function enter(round, recovered) {
    switchCard(round.data.seed, R.meeting(round.data), R.fieldFor(round.data));
    const entries = R.tickets(round.stake, round.data);
    slip = new Map(entries.map(ticket => [R.key(ticket.kind, ticket.horses), ticket]));
    if (entries.length) {
      kind = entries[0].kind;
      selected ??= entries[0].horses[0];
    }
    showSlip();
    race = round;
    result = null;
    retry = false;
    times = R.finishTimes(round.data);
    settleAt = Math.max(...times) + 1;
    splits = [];
    lastTicker = '';
    $('ticker').textContent = '各馬ゲートに入っています。';
    $('split').textContent = '200mごとのラップ';
    $('distance').value = 0;
    $('sector').textContent = '発走';
    $('remaining').textContent = '残り ' + numbers(edition.course.metres) + ' m';
    $('race-clock').textContent = timeText(0);
    const oldClock = recovered ? readClock(round) : null;
    speed = oldClock?.speed ?? 1;
    clockBase = oldClock ? Math.max(0, oldClock.played + (Date.now() - oldClock.at) * speed / 1000) : 0;
    timeOrigin = performance.now();
    status(recovered ? '途中のレースを復元したよ。' : round.local ? '観戦中' : money(round.stake) + 'の投票を受け付けたよ。');
    renderControls();
    dirty = true;
    kick();
  }

  function makeWinningBoard(data) {
    const [a, b, c] = data.order;
    const entries = {
      win: [[a]], place: [[a], [b], [c]], quinella: [[a, b]], exacta: [[a, b]],
      wide: [[a, b], [a, c], [b, c]], trio: [[a, b, c]], trifecta: [[a, b, c]]
    };
    $('winning-tickets').replaceChildren(...kinds.flatMap(kind => entries[kind].map(entry => {
      const horses = R.selections(kind, entry)[0];
      const row = document.createElement('div');
      row.className = 'winning-ticket';
      row.append(span('', R.betLabels[kind]), span('', combination(kind, horses)), span('', oddsText(R.odds(data.seed, kind, horses, officialId(), field))));
      return row;
    })));
  }

  function present(round) {
    const wasWatching = !!race;
    switchCard(round.data.seed, R.meeting(round.data), R.fieldFor(round.data));
    saveCard(true);
    result = round;
    race = null;
    retry = false;
    times = R.finishTimes(round.data);
    settleAt = Math.max(...times) + 1;
    outcomes = R.tickets(round.stake, round.data).map(ticket => R.ticketResult(seed, ticket, round.data.order, officialId(), field));
    outcomes.sort((a, b) => Number(b.hit) - Number(a.hit));
    const hits = outcomes.filter(ticket => ticket.hit).length;
    const earned = round.creditedPayout ?? round.payout, net = M.sub(earned, round.stake);
    $('result-heading').textContent = hits ? '的中！' : 'レース結果';
    $('result-ticket').textContent = round.local ? '観戦結果' : numbers(outcomes.length) + '点中 ' + hits + '点的中';
    $('payout').textContent = money(earned);
    $('net').textContent = round.local ? '観戦のみ' : '収支 ' + (M.cmp(net, 0) > 0 ? '＋' : '') + money(net);
    $('order').replaceChildren(...round.data.order.map((number, i) => {
      const entry = roster[number - 1], row = document.createElement('li');
      const name = document.createElement('b'), timing = document.createElement('small'), clock = document.createElement('b');
      name.textContent = entry.name;
      clock.textContent = timeText(times[number - 1], 2);
      const previous = times[round.data.order[i - 1] - 1];
      timing.append(clock, i ? '+' + (times[number - 1] - previous).toFixed(2) + '秒' : '優勝');
      row.append(span('', (i + 1) + '着'), badge(entry), name, timing);
      return row;
    }));
    makeWinningBoard(round.data);
    fillField();
    $('ticket-results').hidden = !outcomes.length;
    $('ticket-results').open = !!hits;
    pages['ticket-outcomes'] = 0;
    showOutcomes();
    status(round.local ? '観戦終了。' : M.cmp(earned, round.payout) < 0 ? '所持金の上限まで払い戻したよ。' :
      hits ? '払い戻しを所持金に反映したよ。' : '今回の払い戻しは0両。');
    renderControls();
    dirty = true;
    kick();
    if (wasWatching) $('result-heading').focus({ preventScroll: true });
  }

  function showOutcomes() {
    const start = pageStart('ticket-outcomes', outcomes.length);
    $('ticket-outcomes').scrollTop = 0;
    $('ticket-outcomes').replaceChildren(...outcomes.slice(start, start + pageSize).map(ticket => {
      const row = document.createElement('li');
      row.toggleAttribute('data-hit', ticket.hit);
      row.append(span('', R.betLabels[ticket.kind] + ' ' + combination(ticket.kind, ticket.horses)),
        span('', ticket.hit ? money(ticket.payout) + ' · 基本配当' : 'はずれ'));
      return row;
    }));
  }

  function settle() {
    if (!race || saving) return;
    if (race.local) {
      present(race);
      return;
    }
    saving = true;
    retry = false;
    renderControls();
    W.finish(race.id, round => {
      saving = false;
      present(round);
    }, error => {
      saving = false;
      retry = true;
      if (error.message === 'round-gone') sync();
      else renderControls();
      fail(error);
    });
  }

  function sync() {
    const wallet = W.snapshot();
    if (!busy && !saving && !wallet.unavailable) {
      if (race && !race.local && wallet.pending?.id !== race.id) {
        const saved = wallet.history.find(round => round?.id === race.id);
        if (saved) {
          present(saved);
          return;
        }
        race = null;
        slip.clear();
        showSlip();
        retry = false;
        timeOrigin = performance.now();
        dirty = true;
        kick();
        status(errors['round-gone'], true);
      }
      if (!race && wallet.pending?.game === 'horse') {
        enter(wallet.pending, true);
        return;
      }
    }
    renderControls(wallet);
  }

  function horseProgress(time, runner, i, data) {
    return data.version === 1 ? R.distanceAt(time, times[i], runner.style) :
      R.progressAt(time, times[i], runner.style, runner.number, data.seed);
  }

  function leaderSplit(distance) {
    let low = 0, high = Math.max(...times);
    while (high - low > .005) {
      const mid = (low + high) / 2;
      if (roster.some((horse, i) => horseProgress(mid, horse, i, race.data) * edition.course.metres >= distance)) high = mid;
      else low = mid;
    }
    return high;
  }

  function ticker(progress, time) {
    if (time < 0) return;
    const leaders = progress.map((distance, i) => ({ distance, i })).sort((a, b) => b.distance - a.distance).slice(0, 3);
    const key = (result ? 'final:' : 'live:') + leaders.map(({ i }) => i).join(',');
    const metres = edition.course.metres;
    const lead = Math.min(metres, Math.floor(leaders[0].distance * metres));
    if (race) {
      $('distance').value = lead;
      $('remaining').textContent = '残り ' + numbers(metres - lead) + ' m';
      $('race-clock').textContent = timeText(Math.min(time, Math.min(...times)));
      $('sector').textContent = R.sector(lead, edition.course);
      const completed = Math.floor(lead / 200);
      if (completed > splits.length) {
        for (let i = splits.length + 1; i <= completed; i++) splits.push(leaderSplit(i * 200));
        const split = splits.at(-1) - (splits.at(-2) || 0);
        $('split').textContent = numbers(completed * 200) + ' m ラップ ' + split.toFixed(2) + ' 秒';
      }
    }
    if (key === lastTicker) return;
    lastTicker = key;
    $('ticker').replaceChildren(...leaders.map(({ i }, rank) => {
      const chip = span('rank-chip', '');
      chip.append((rank + 1) + (result ? '着' : '位'), badge(roster[i]), roster[i].name);
      return chip;
    }));
  }

  function simulate(now) {
    frameId = undefined;
    const mode = currentMode(), data = (result || race)?.data;
    const elapsed = Math.max(0, (now - timeOrigin) / 1000);
    const time = result ? settleAt : race ? clockBase + elapsed * speed - countdown : reduced.matches ? 0 : elapsed;
    if (race && time >= settleAt && !retry && !saving) {
      settle();
      return;
    }
    const progress = roster.map((horse, i) => data ? horseProgress(time, horse, i, data) : 0);
    if (mode === 'race' && (reduced.matches || now - lastUpdate > 95)) {
      $('race-call').hidden = time >= 1;
      if (time < 1) $('race-call').textContent = time < 0 ? Math.ceil(-time / (countdown / 3)) : 'スタート';
      ticker(progress, time);
      lastUpdate = now;
    } else if (mode !== 'race') {
      $('race-call').hidden = true;
      if (result) ticker(progress, time);
    }
    const moving = mode === 'race' || (mode === 'paddock' && !reduced.matches);
    if (dirty || ((moving || cameraSettling) && now - drawnAt >= (reduced.matches ? 160 : 14))) {
      const frame = { mode, time, progress, times, orbit, selected: selected === null ? null : selected - 1, follow, reduced: reduced.matches };
      try { cameraSettling = !!(scene || fallback)?.draw(frame); }
      catch { useMap(); fallback?.draw(frame); }
      drawnAt = now;
      dirty = false;
    }
    if (cameraSettling || (moving && !(race && (retry || saving) && time >= settleAt))) kick();
  }

  function kick() {
    if (frameId === undefined) frameId = requestAnimationFrame(simulate);
  }

  function mapView(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const tau = Math.PI * 2;
    return {
      draw({ mode, time, progress, selected, follow }) {
        const w = canvas.width = Math.max(1, canvas.clientWidth), h = canvas.height = Math.max(1, canvas.clientHeight);
        const paddock = mode === 'paddock';
        const route = edition.course;
        const a = w * (paddock ? .27 : .39), b = h * (paddock ? .32 : .30);
        const mapPoint = p => {
          const extent = route.branch === 'chute' ? route.straight + route.radius + 75 : route.straight + route.radius;
          return [w / 2 + p.x * a / extent, h / 2 + p.z * b / (route.radius + 20)];
        };
        const onTrack = (distance, offset) => mapPoint(R.point(distance, offset, route));
        const onRace = (distance, offset) => mapPoint(R.racePoint(route, distance, offset));
        ctx.fillStyle = '#476c48';
        ctx.fillRect(0, 0, w, h);
        ctx.beginPath();
        if (paddock) ctx.ellipse(w / 2, h / 2, a, b, 0, 0, tau);
        else {
          ctx.moveTo(...onTrack(0, 0));
          for (let i = 1; i <= 120; i++) ctx.lineTo(...onTrack(route.lap * i / 120, 0));
        }
        ctx.strokeStyle = '#e3d5ae';
        ctx.lineWidth = paddock ? 27 : 38;
        ctx.stroke();
        if (!paddock) {
          if (route.branch) {
            ctx.beginPath();
            ctx.moveTo(...onRace(0, 0));
            for (let metres = 8; metres <= 400; metres += 8) ctx.lineTo(...onRace(metres, 0));
            ctx.lineWidth = 14;
            ctx.stroke();
          }
          for (const distance of [0, route.metres]) {
            const [x, y] = onRace(distance, 0);
            ctx.fillStyle = distance ? '#fff8db' : '#9bbeac';
            ctx.fillRect(x - 1, y - 18, 3, 36);
          }
        }
        for (const [i, horse] of roster.entries()) {
          const angle = (i / roster.length + time / 54) * tau;
          const [x, y] = paddock ? [w / 2 + Math.cos(angle) * a, h / 2 + Math.sin(angle) * b] :
            onRace(route.metres * progress[i], (i - (field - 1) / 2) * (field > 8 ? 2.2 : 3.1));
          ctx.beginPath();
          ctx.arc(x, y, follow && i === selected ? 12 : field > 8 ? 7.5 : 8.5, 0, tau);
          ctx.fillStyle = horse.color;
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = '#203021';
          ctx.stroke();
          ctx.font = 'bold 11px sans-serif';
          ctx.fillStyle = horse.ink || '#162118';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(horse.number, x, y + .5);
        }
      }
    };
  }

  function useMap() {
    scene = undefined;
    cameraSettling = false;
    $('scene').hidden = true;
    $('map').hidden = false;
    $('camera-gestures').hidden = true;
    viewport.removeAttribute('data-camera');
    viewport.removeAttribute('tabindex');
    viewport.removeAttribute('aria-describedby');
    pointers.clear();
    fallback ||= mapView($('map'));
    $('view-message').textContent = fallback ? '上から見た競馬場' : '出走表で各馬の情報を確認できます';
    $('view-message').hidden = false;
    dirty = true;
    kick();
  }

  function viewHorse(number) {
    selected = number;
    follow = true;
    dirty = true;
    kick();
  }

  $('runners').addEventListener('click', event => {
    const row = event.target.closest('[data-number]');
    if (!row) return;
    viewHorse(Number(row.dataset.number));
    renderControls();
  });
  $('bet-types').replaceChildren(...kinds.map(kind => makeButton(R.betLabels[kind], 'kind', kind)));
  $('bet-types').addEventListener('click', event => {
    const button = event.target.closest('[data-kind]');
    if (!button || button.disabled || kind === button.dataset.kind) return;
    kind = button.dataset.kind;
    pickMode = 'normal';
    picks = [];
    status();
    renderControls(undefined, true);
  });
  $('bet-modes').addEventListener('click', event => {
    const button = event.target.closest('[data-mode]');
    if (!button || button.disabled || pickMode === button.dataset.mode) return;
    pickMode = button.dataset.mode;
    picks = [];
    status();
    renderControls(undefined, true);
  });
  $('runner-picks').addEventListener('click', event => {
    const button = event.target.closest('[data-pick-horse]');
    if (!button || button.disabled) return;
    const number = Number(button.dataset.pickHorse), size = R.betTypes[kind].size;
    if (picks.includes(number)) picks = picks.filter(n => n !== number);
    else if (pickMode === 'normal' && picks.length >= size) picks = size === 1 ? [number] : [...picks.slice(0, -1), number];
    else picks.push(number);
    viewHorse(number);
    status();
    renderControls();
  });
  for (const [id, render] of [['market', market], ['slip-list', showSlip], ['ticket-outcomes', showOutcomes]]) {
    $(id + '-pages').addEventListener('click', event => {
      const button = event.target.closest('[data-page]');
      if (!button || button.disabled) return;
      pages[id] += Number(button.dataset.page);
      render();
      if (id === 'slip-list') renderControls();
      if (button.disabled) $(id + '-pages').querySelector('button:not(:disabled)')?.focus();
    });
  }
  $('market').addEventListener('click', event => {
    const button = event.target.closest('[data-offer]');
    if (!button || button.disabled) return;
    pickMode = 'normal';
    picks = button.dataset.offer.split(',').map(Number);
    viewHorse(picks[0]);
    status();
    renderControls();
  });
  document.querySelectorAll('[data-stake]').forEach(button => button.addEventListener('click', () => {
    $('stake').value = button.dataset.stake;
    status();
    renderControls();
  }));
  $('stake').addEventListener('input', () => {
    status(validStake(stake()) ? '' : '1点につき1両以上を入力してね。', true);
    renderControls();
  });
  $('rollover').addEventListener('click', () => {
    const total = totalStake(), budget = rolloverBudget(W.snapshot(), total);
    const count = pickSets().length || 1;
    $('stake').value = (BigInt(M.full(budget)) / BigInt(count)).toString();
    status(validStake(stake()) ? '前回の払い戻しを掛け金に設定したよ。' : '選んだ組み合わせの数に対して、使える両が足りません。');
    renderControls();
  });
  $('add-ticket').addEventListener('click', () => {
    const value = stake(), sets = pickSets(), wallet = W.snapshot();
    if (!canDraft(wallet) || !sets.length || !validStake(value)) return;
    if (M.cmp(M.add(totalStake(), M.mul(value, sets.length)), wallet.balance) > 0) return status(errors.insufficient, true);
    for (const horses of sets) {
      const id = R.key(kind, horses);
      slip.set(id, { kind, horses, stake: M.add(slip.get(id)?.stake ?? 0, value) });
    }
    status(numbers(sets.length) + '点を投票かごに入れたよ。');
    showSlip();
    renderControls(wallet);
  });
  $('slip-list').addEventListener('click', event => {
    const button = event.target.closest('[data-remove]');
    if (!button || button.disabled) return;
    slip.delete(button.dataset.remove);
    status();
    showSlip();
    renderControls();
  });
  $('clear-slip').addEventListener('click', () => {
    slip.clear();
    status();
    showSlip();
    renderControls();
  });
  function updateOrbit(dx = 0, dy = 0, factor = 1) {
    if (!scene) return;
    orbit.manual = true;
    orbit.yaw = (orbit.yaw + dx) % (2 * Math.PI);
    orbit.pitch = Math.max(-1.22, Math.min(1.22, orbit.pitch + dy));
    orbit.scale = Math.max(.36, Math.min(2.65, orbit.scale * factor));
    $('camera-reset').disabled = false;
    dirty = true;
    kick();
  }

  function resetOrbit() {
    Object.assign(orbit, { yaw: 0, pitch: 0, scale: 1, manual: false });
    $('camera-reset').disabled = true;
    dirty = true;
    kick();
  }

  viewport.addEventListener('pointerdown', event => {
    if (!scene || event.button !== 0 || pointers.size >= 2) return;
    pointers.set(event.pointerId, [event.clientX, event.clientY]);
    viewport.setPointerCapture(event.pointerId);
    if (event.pointerType !== 'touch') viewport.focus({ preventScroll: true });
  });
  viewport.addEventListener('pointermove', event => {
    const before = pointers.get(event.pointerId);
    if (!before) return;
    const after = [event.clientX, event.clientY];
    pointers.set(event.pointerId, after);
    if (pointers.size === 1) {
      updateOrbit((before[0] - after[0]) * .009, (after[1] - before[1]) * .007);
    } else {
      const [, other] = [...pointers].find(([id]) => id !== event.pointerId);
      const distance = p => Math.hypot(p[0] - other[0], p[1] - other[1]);
      if (distance(before) > 9 && distance(after) > 9) updateOrbit(0, 0, distance(after) / distance(before));
    }
  });
  for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    viewport.addEventListener(eventName, event => pointers.delete(event.pointerId));
  }
  viewport.addEventListener('wheel', event => {
    if (!scene) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1;
    updateOrbit(0, 0, Math.exp(Math.max(-500, Math.min(500, -event.deltaY * unit)) * .0018));
  }, { passive: false });
  const cameraKeys = {
    ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, .12], ArrowDown: [0, -.12],
    '+': [0, 0, 1.14], '=': [0, 0, 1.14], '-': [0, 0, 1 / 1.14]
  };
  viewport.addEventListener('keydown', event => {
    if (!scene || (!Object.hasOwn(cameraKeys, event.key) && event.key !== '0')) return;
    event.preventDefault();
    if (event.key === '0') resetOrbit();
    else updateOrbit(...cameraKeys[event.key]);
  });
  $('camera-closer').addEventListener('click', () => updateOrbit(0, 0, 1.2));
  $('camera-farther').addEventListener('click', () => updateOrbit(0, 0, 1 / 1.2));
  $('camera-reset').addEventListener('click', resetOrbit);

  for (const camera of ['wide', 'horse']) {
    $('camera-' + camera).addEventListener('click', () => {
      follow = camera === 'horse';
      renderControls();
      dirty = true;
      kick();
    });
  }
  $('ticket').addEventListener('submit', event => {
    event.preventDefault();
    if ($('start').disabled || currentMode() !== 'paddock') return;
    const amount = totalStake(), entries = Array.from(slip.values());
    const cardSeed = seed, eventId = edition.id, cardField = field;
    busy = true;
    renderControls();
    W.begin('horse', amount, () => {
      const data = R.drawFullEvent(eventId, cardSeed, cardField, entries);
      return { data, payout: R.payout(amount, data) };
    }, round => {
      busy = false;
      follow = false;
      enter(round, false);
      $('broadcast').scrollIntoView({ block: 'start', behavior: reduced.matches ? 'instant' : 'smooth' });
    }, error => {
      busy = false;
      sync();
      fail(error);
    });
  });
  $('watch').addEventListener('click', () => {
    if ($('watch').disabled) return;
    follow = false;
    enter({ data: R.drawFullEvent(edition.id, seed, field, []), stake: 0, payout: 0, local: true }, false);
    $('broadcast').scrollIntoView({ block: 'start', behavior: reduced.matches ? 'instant' : 'smooth' });
  });
  $('pace').addEventListener('click', () => {
    if (!race) return;
    const now = performance.now();
    clockBase += (now - timeOrigin) / 1000 * speed;
    timeOrigin = now;
    speed = speed === 1 ? 2 : 1;
    if (!race.local) {
      try { sessionStorage.setItem(clockKey, JSON.stringify({ id: race.id, speed, played: clockBase, at: Date.now() })); }
      catch { /* Playback speed still works for the active page. */ }
    }
    $('pace').setAttribute('aria-pressed', String(speed === 2));
  });
  $('skip').addEventListener('click', settle);
  $('retry').addEventListener('click', settle);
  function prepare(nextEdition) {
    result = null;
    selected = null;
    follow = false;
    kind = 'win';
    pickMode = 'normal';
    picks = [];
    slip.clear();
    showSlip();
    const balance = W.snapshot().balance;
    if (M.cmp(balance, 0) > 0 && (!validStake(stake()) || M.cmp(stake(), balance) > 0)) {
      $('stake').value = M.cmp(balance, defaultStake) < 0 ? M.full(balance) : defaultStake;
    }
    switchCard(R.nextSeed(seed), nextEdition);
    saveCard();
    resetOrbit();
    timeOrigin = performance.now();
    lastTicker = '';
    $('ticker').textContent = '投票台か出走表で馬を選ぶと、パドックで追えるよ。';
    status();
    renderControls();
    dirty = true;
    kick();
  }
  $('next').addEventListener('click', () => {
    prepare(R.randomEvent());
    $('broadcast').scrollIntoView({ block: 'start' });
  });

  window.addEventListener('hk-wallet-change', sync);
  window.addEventListener('storage', event => { if (!event.key || event.key === 'hk_wallet_v2') sync(); });
  window.addEventListener('focus', sync);
  window.addEventListener('resize', () => { dirty = true; kick(); });
  reduced.addEventListener('change', () => { dirty = true; kick(); });
  $('scene').addEventListener('webglcontextlost', event => { event.preventDefault(); useMap(); });

  const url = new URL(location.href);
  if (url.searchParams.has('race')) {
    url.searchParams.delete('race');
    history.replaceState(null, '', url);
  }
  saveCard();
  renderMeeting();
  fillField();
  const initialBalance = W.snapshot().balance;
  if (M.cmp(initialBalance, 0) > 0 && M.cmp(initialBalance, defaultStake) < 0) $('stake').value = M.full(initialBalance);
  sync();
  kick();
  import('./horse-scene.js?v=horse-field-1').then(module => {
    scene = module.createScene($('scene'), roster, edition.course);
    $('view-message').hidden = true;
    $('camera-gestures').hidden = false;
    viewport.dataset.camera = '';
    viewport.tabIndex = 0;
    viewport.setAttribute('aria-describedby', 'camera-help');
    resetOrbit();
    dirty = true;
    kick();
  }).catch(useMap);
})();
