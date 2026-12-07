(function () {
  'use strict';

  const R = window.HKHorseRules, W = window.HKWallet, M = window.HKAmounts, P = M.rebirth;
  const $ = id => document.getElementById(id);
  const seedStake = 10, countdown = 2.1;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const money = n => M.format(n) + '両';
  const oddsText = units => (units / 10).toFixed(1) + '倍';
  const labels = { paddock: 'パドック', race: 'レース中継', result: '確定着順' };
  const errors = {
    insufficient: '両が足りません。掛け金を小さくするか、クイズで両を集めてね。',
    'pending-round': '途中の勝負があるよ。先にその結果を確認してね。',
    'round-gone': '進行中の馬券が見つかりません。所持金と保存記録を確認してね。',
    'wallet-invalid': '両の保存記録を読み込めません。',
    'account-changed': 'アカウントが切り替わりました。ページを開き直してね。'
  };
  let seed = R.newSeed(), roster = R.card(seed), kind = 'win', selected = null, follow = false;
  let race = null, result = null, times = [], timeOrigin = performance.now(), settleAt = 0;
  let busy = false, saving = false, retry = false, dirty = true, scene, fallback, frameId, lastUpdate = 0, drawnAt = 0;
  let lastTicker = '';
  const stake = () => M.input($('stake').value);
  const chosen = () => roster[selected - 1];
  const currentMode = () => result ? 'result' : race ? 'race' : 'paddock';

  function badge(horse) {
    const span = document.createElement('span');
    span.className = 'horse-number';
    span.style.setProperty('--horse-color', horse.color);
    span.textContent = horse.number;
    return span;
  }

  function status(text = '', error = false) {
    if ($('status').textContent !== text) $('status').textContent = text;
    $('status').classList.toggle('error', error);
  }

  function fail(error) {
    status(errors[error.message] || '保存状態を確認して、もう一度試してね。', true);
  }

  function fillField() {
    $('runners').replaceChildren(...roster.map(horse => {
      const row = document.createElement('button');
      row.className = 'runner';
      row.type = 'button';
      row.dataset.number = horse.number;
      const info = document.createElement('span'), name = document.createElement('b'), stats = document.createElement('small');
      info.className = 'runner-main';
      name.textContent = horse.name;
      stats.textContent = horse.condition + ' · ' + horse.style + ' · 速さ ' + horse.speed;
      info.append(name, stats);
      const odds = document.createElement('span');
      odds.className = 'runner-odds';
      odds.textContent = oddsText(horse.odds.win) + ' / ' + oddsText(horse.odds.place);
      odds.setAttribute('aria-label', '単勝 ' + oddsText(horse.odds.win) + '、複勝 ' + oddsText(horse.odds.place));
      row.append(badge(horse), info, odds);
      return row;
    }));
  }

  function renderControls(wallet = W.snapshot()) {
    const value = stake(), horse = chosen(), mode = currentMode();
    const validStake = M.valid(value) && M.cmp(value, 1) >= 0;
    const otherRound = wallet.pending && wallet.pending.game !== 'horse';
    const open = mode === 'paddock' && !busy && !wallet.pending && !wallet.unavailable;
    const boost = wallet.rebirths ?? 0;
    $('balance').textContent = wallet.unavailable ? '—' : money(wallet.balance);
    $('balance').title = wallet.unavailable ? '' : M.full(wallet.balance) + '両';
    $('boost').textContent = 'リボーン ×' + P.factor(boost);
    $('pick').textContent = horse ? horse.number + '番 ' + horse.name + ' · ' + oddsText(horse.odds[kind]) : '出走表から馬を選んでね。';
    $('estimate').textContent = validStake && horse ? money(P.casinoBoost(R.quote(value, horse.odds[kind]), boost, 'standard')) : '—';
    $('phase').textContent = labels[mode];
    $('camera-horse').disabled = !horse;
    $('camera-horse').setAttribute('aria-pressed', String(follow));
    $('camera-wide').setAttribute('aria-pressed', String(!follow));
    if (horse && follow && !result) {
      $('view-horse').replaceChildren(badge(horse), document.createTextNode(horse.name + ' · ' + (race ? '追走中' : horse.condition)));
    }
    $('view-horse').hidden = !horse || !follow || !!result;
    $('field-actions').hidden = !horse || mode !== 'paddock';
    for (const row of $('runners').children) {
      row.setAttribute('aria-pressed', String(Number(row.dataset.number) === selected));
      row.disabled = mode !== 'paddock' || busy || !!wallet.pending;
    }
    document.querySelectorAll('[data-kind],[data-stake],#stake').forEach(el => {
      el.disabled = !open;
      if (el.dataset.kind) el.setAttribute('aria-pressed', String(kind === el.dataset.kind));
    });
    $('start').hidden = mode !== 'paddock';
    $('start').disabled = !open || !horse || !validStake || M.cmp(value, wallet.balance) > 0;
    $('skip').hidden = !race || retry;
    $('skip').disabled = saving;
    $('retry').hidden = !retry;
    $('blocked-link').hidden = !otherRound;
    $('collect-link').hidden = !!wallet.pending || wallet.unavailable || M.cmp(wallet.balance, 1) >= 0;
    $('distance').hidden = mode !== 'race';
    $('result').hidden = !result;
    if (wallet.unavailable) status(errors['wallet-invalid'], true);
    else if (otherRound) status('両カジノで途中の勝負を終えると、競馬で遊べるよ。');
  }

  function switchCard(nextSeed) {
    if (nextSeed === seed) return;
    seed = nextSeed;
    roster = R.card(seed);
    fillField();
  }

  function enter(round, recovered) {
    switchCard(round.data.seed);
    selected = round.data.horse;
    kind = round.data.kind;
    $('stake').value = M.full(round.stake);
    race = round;
    result = null;
    retry = false;
    times = R.finishTimes(round.data);
    settleAt = Math.max(...times) + .42;
    const elapsed = recovered ? Math.max(0, Math.min(Date.now() - round.at, (settleAt + countdown) * 1000)) : 0;
    timeOrigin = performance.now() - elapsed;
    status(recovered ? '途中のレースを復元したよ。' : money(round.stake) + 'の馬券を買ったよ。');
    renderControls();
    dirty = true;
    kick();
  }

  function present(round) {
    const wasWatching = !!race;
    switchCard(round.data.seed);
    result = round;
    race = null;
    retry = false;
    selected = round.data.horse;
    kind = round.data.kind;
    const horse = chosen(), rank = round.data.order.indexOf(horse.number) + 1;
    const earned = round.creditedPayout ?? round.payout, net = M.sub(earned, round.stake);
    times = R.finishTimes(round.data);
    settleAt = Math.max(...times) + .42;
    $('result-heading').textContent = round.basePayout > 0 ? '的中！' : 'レース結果';
    $('result-ticket').textContent = R.betLabels[kind] + ' · ' + horse.number + '番 ' + horse.name + ' · ' + rank + '着';
    $('payout').textContent = money(earned);
    $('net').textContent = '収支 ' + (M.cmp(net, 0) > 0 ? '＋' : '') + money(net);
    const winnerTime = Math.min(...times);
    $('order').replaceChildren(...round.data.order.map((number, i) => {
      const entry = roster[number - 1], row = document.createElement('li');
      const place = document.createElement('span'), name = document.createElement('b'), gap = document.createElement('small');
      place.textContent = (i + 1) + '着';
      name.textContent = entry.name;
      gap.textContent = i ? '+' + (times[number - 1] - winnerTime).toFixed(2) + '秒' : '優勝';
      row.append(place, badge(entry), name, gap);
      return row;
    }));
    status(M.cmp(earned, round.payout) < 0 ? '所持金の上限まで払い戻したよ。' :
      M.cmp(earned, 0) > 0 ? '払い戻しを所持金に反映したよ。' : 'この馬券の払い戻しは0両。');
    renderControls();
    dirty = true;
    kick();
    if (wasWatching && !$('result').matches(':focus-within')) $('result-heading').focus({ preventScroll: true });
  }

  function settle() {
    if (!race || saving) return;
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
      if (race && wallet.pending?.id !== race.id) {
        const saved = wallet.history.find(round => round?.id === race.id);
        if (saved) {
          present(saved);
          return;
        }
        race = null;
        retry = false;
        lastTicker = '';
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

  function ticker(progress, time) {
    if (time < 0) return;
    const leaders = progress.map((distance, i) => ({ distance, i })).sort((a, b) => b.distance - a.distance).slice(0, 3);
    const key = leaders.map(({ i }) => i).join(',');
    const lead = Math.min(1600, Math.round(leaders[0].distance * 1600));
    $('distance').value = lead;
    if (key !== lastTicker) {
      lastTicker = key;
      $('ticker').replaceChildren(...leaders.map(({ i }, rank) => {
        const chip = document.createElement('span');
        chip.className = 'rank-chip';
        chip.append((rank + 1) + '位', badge(roster[i]), roster[i].name);
        return chip;
      }));
    }
  }

  function simulate(now) {
    frameId = undefined;
    const mode = currentMode();
    const elapsed = Math.max(0, (now - timeOrigin) / 1000);
    const time = result ? settleAt : race ? elapsed - countdown : reduced.matches ? 0 : elapsed;
    const progress = roster.map((horse, i) => mode === 'paddock' ? 0 : R.distanceAt(time, times[i], horse.style));
    if (race && time > settleAt && !retry && !saving) {
      settle();
      return;
    }
    if (mode === 'race' && (reduced.matches || now - lastUpdate > 95)) {
      $('race-call').hidden = time >= .9;
      if (time < .9) $('race-call').textContent = time < 0 ? Math.ceil(-time / .7) : 'スタート';
      ticker(progress, time);
      lastUpdate = now;
    } else if (mode !== 'race') {
      $('race-call').hidden = true;
      if (result) ticker(progress, time);
    }
    const moving = mode === 'race' || (mode === 'paddock' && !reduced.matches);
    if (dirty || (moving && now - drawnAt >= (reduced.matches ? 160 : 25))) {
      const frame = { mode, time, progress, selected: selected === null ? null : selected - 1, follow, reduced: reduced.matches };
      try { (scene || fallback)?.draw(frame); }
      catch { useMap(); fallback?.draw(frame); }
      drawnAt = now;
      dirty = false;
    }
    if (moving && !(race && (retry || saving) && time >= settleAt)) kick();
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
        const paddock = mode === 'paddock', a = w * (paddock ? .28 : .39), b = h * (paddock ? .34 : .30);
        ctx.fillStyle = '#476c48';
        ctx.fillRect(0, 0, w, h);
        ctx.beginPath();
        ctx.ellipse(w / 2, h / 2, a, b, 0, 0, tau);
        ctx.strokeStyle = '#e3d5ae';
        ctx.lineWidth = paddock ? 30 : 50;
        ctx.stroke();
        const finish = 0.42;
        if (!paddock) {
          const x = w / 2 + Math.cos(finish) * a, y = h / 2 + Math.sin(finish) * b;
          ctx.fillStyle = '#fcf1cb';
          ctx.fillRect(x - 2, y - 19, 4, 38);
        }
        for (const [i, horse] of roster.entries()) {
          const angle = paddock ? (i / roster.length + time / 54) * tau : finish + tau * progress[i];
          const lane = paddock ? 0 : (i - 3.5) * 4.3;
          const x = w / 2 + Math.cos(angle) * (a + lane), y = h / 2 + Math.sin(angle) * (b + lane);
          ctx.beginPath();
          ctx.arc(x, y, follow && i === selected ? 12 : 8.5, 0, tau);
          ctx.fillStyle = horse.color;
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = '#203021';
          ctx.stroke();
          ctx.font = 'bold 11px sans-serif';
          ctx.fillStyle = '#162118';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(horse.number, x, y + .5);
        }
      }
    };
  }

  function useMap() {
    scene = undefined;
    $('scene').hidden = true;
    $('map').hidden = false;
    fallback ||= mapView($('map'));
    $('view-message').textContent = fallback ? '上から見た競馬場' : '出走表で各馬の情報を確認できます';
    $('view-message').hidden = false;
    dirty = true;
    kick();
  }

  $('runners').addEventListener('click', event => {
    const row = event.target.closest('[data-number]');
    if (!row || row.disabled) return;
    selected = Number(row.dataset.number);
    follow = true;
    status();
    renderControls();
    dirty = true;
    kick();
  });
  document.querySelectorAll('[data-kind]').forEach(button => button.addEventListener('click', () => {
    kind = button.dataset.kind;
    renderControls();
  }));
  document.querySelectorAll('[data-stake]').forEach(button => button.addEventListener('click', () => {
    $('stake').value = button.dataset.stake === 'all' ? M.full(W.snapshot().balance) : button.dataset.stake;
    $('stake').dispatchEvent(new Event('input'));
  }));
  $('stake').addEventListener('input', () => {
    const value = stake(), wallet = W.snapshot();
    status(!M.valid(value) || M.cmp(value, 1) < 0 ? '掛け金は1両以上の整数を入力してね。' :
      M.cmp(value, wallet.balance) > 0 ? errors.insufficient : '', true);
    renderControls(wallet);
  });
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
    const amount = stake(), horse = selected, ticketKind = kind, cardSeed = seed;
    busy = true;
    renderControls();
    W.begin('horse', amount, () => {
      const data = R.draw(cardSeed, horse, ticketKind);
      return { data, payout: R.payout(amount, data) };
    }, round => {
      busy = false;
      follow = false;
      lastTicker = '';
      $('ticker').textContent = '各馬ゲートに入っています。';
      enter(round, false);
      $('viewport').scrollIntoView({ block: 'center', behavior: reduced.matches ? 'instant' : 'smooth' });
    }, error => {
      busy = false;
      sync();
      fail(error);
    });
  });
  $('skip').addEventListener('click', settle);
  $('retry').addEventListener('click', settle);
  $('next').addEventListener('click', () => {
    result = null;
    selected = null;
    follow = false;
    kind = 'win';
    const balance = W.snapshot().balance;
    if (M.valid(stake()) && M.cmp(stake(), balance) > 0 && M.cmp(balance, 0) > 0) {
      $('stake').value = M.cmp(balance, seedStake) < 0 ? M.full(balance) : seedStake;
    }
    switchCard(R.newSeed());
    timeOrigin = performance.now();
    lastTicker = '';
    $('ticker').textContent = '出走表で馬を選ぶと、カメラで追えるよ。';
    status();
    renderControls();
    $('field-title').scrollIntoView({ block: 'nearest' });
    dirty = true;
    kick();
  });

  window.addEventListener('hk-wallet-change', sync);
  window.addEventListener('storage', event => { if (!event.key || event.key === 'hk_wallet_v2') sync(); });
  window.addEventListener('focus', sync);
  window.addEventListener('resize', () => { dirty = true; kick(); });
  reduced.addEventListener('change', () => { dirty = true; kick(); });
  $('scene').addEventListener('webglcontextlost', event => { event.preventDefault(); useMap(); });

  fillField();
  const initialBalance = W.snapshot().balance;
  if (M.cmp(initialBalance, 0) > 0 && M.cmp(initialBalance, seedStake) < 0) $('stake').value = M.full(initialBalance);
  sync();
  kick();
  import('./horse-scene.js?v=ryo-race-1').then(module => {
    scene = module.createScene($('scene'), roster);
    $('view-message').hidden = true;
    dirty = true;
    kick();
  }).catch(useMap);
})();
