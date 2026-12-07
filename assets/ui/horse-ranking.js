(function () {
  'use strict';

  const A = window.HKAccountSync, M = window.HKAmounts, R = window.HKHorseRules;
  const $ = id => document.getElementById(id);
  const dialog = $('horse-ranking');
  let board = null, busy = false, fetching = false, generation = 0, sessionExpired = false;

  const messages = {
    'horse-no-payout': '払い戻しを受け取ったレースがまだありません。',
    'horse-payout-blocked': 'このアカウントではランキングに登録できません。',
    'account-session-expired': 'ログインの有効期限が切れました。再ログインしてね。',
    'rate-limited': '更新が多いため、少し待ってから試してね。'
  };

  const money = value => M.format(value) + '両';

  function setMessage(text, error = false) {
    $('rank-message').textContent = text;
    $('rank-message').hidden = !text;
    $('rank-message').classList.toggle('error', error);
  }

  function credentials() {
    const account = A.meta();
    return account && account.expiresAt > Date.now() && A.state !== 'expired' && !sessionExpired ? account : null;
  }

  function renderEntry() {
    const account = credentials();
    const own = board?.own ?? null;
    const best = R.bestPayout(window.HKWallet.snapshot());
    $('rank-best').textContent = best ? '自己ベスト ' + money(best.creditedPayout) + ' · ' + R.meeting(best.data).name :
      '払い戻しを受け取ると登録できます。';
    $('rank-own').hidden = !own || !account;
    $('rank-own').textContent = own ? '登録済み ' + own.rank + '位 · ' + money(own.amount) : '';
    $('rank-login').hidden = !!account;
    $('rank-submit').hidden = !account;
    $('rank-submit').disabled = busy || fetching || !best || (!!own && M.cmp(best.creditedPayout, own.amount) <= 0);
    $('rank-refresh').disabled = fetching || busy;
  }

  function cell(text, className = '') {
    const td = document.createElement('td');
    td.textContent = text;
    td.className = className;
    return td;
  }

  function showBoard(data) {
    board = data;
    $('rank-entries').replaceChildren(...data.entries.map(entry => {
      const row = document.createElement('tr');
      const amount = cell(money(entry.amount), 'rank-amount'), stake = cell(money(entry.stake), 'rank-stake');
      amount.title = M.full(entry.amount) + '両';
      stake.title = M.full(entry.stake) + '両';
      row.append(cell(entry.rank + '位', 'rank-place'), cell(entry.name, 'rank-player'), amount, cell(entry.race, 'rank-race'), stake);
      row.toggleAttribute('data-mine', entry.name === data.own?.name);
      return row;
    }));
    $('rank-table').hidden = !data.entries.length;
    $('rank-loading').textContent = data.entries.length ? '' : 'まだ登録がありません。';
  }

  async function request(register, signedIn) {
    const endpoint = new URL('/wealth/horse-payouts' + (register ? '/register' : ''), window.HKRankingConfig.endpoint);
    const token = signedIn ? localStorage.getItem(A.identityKey) : null;
    const response = await fetch(endpoint, {
      method: register ? 'POST' : 'GET',
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
      headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(register ? { 'Content-Type': 'application/json' } : {}) },
      ...(register ? { body: '{}' } : {})
    });
    const data = await response.json();
    if (!response.ok) throw Object.assign(new Error(data.error || 'ranking-unavailable'), { status: response.status });
    if (data.protocol !== 'horse-payouts-v1' || !Array.isArray(data.entries)) throw new Error('ranking-unavailable');
    return data;
  }

  async function refresh() {
    const id = ++generation;
    fetching = true;
    $('rank-loading').textContent = 'ランキングを読み込み中…';
    renderEntry();
    try {
      let data;
      try { data = await request(false, !!credentials()); }
      catch (error) {
        if (error.status !== 401 || id !== generation) throw error;
        sessionExpired = true;
        data = await request(false, false);
      }
      if (id === generation && dialog.open) showBoard(data);
    } catch {
      if (id === generation && dialog.open) $('rank-loading').textContent = 'ランキングを読み込めませんでした。「更新」で再試行できます。';
    } finally {
      if (id === generation) {
        fetching = false;
        renderEntry();
      }
    }
  }

  $('open-horse-ranking').addEventListener('click', () => {
    if (dialog.open) return;
    sessionExpired = false;
    board = null;
    $('rank-entries').replaceChildren();
    $('rank-table').hidden = true;
    setMessage('');
    dialog.showModal();
    refresh();
  });
  dialog.addEventListener('close', () => {
    generation++;
    fetching = false;
  });
  $('rank-refresh').addEventListener('click', refresh);
  $('rank-submit').addEventListener('click', async () => {
    if (busy || $('rank-submit').disabled) return;
    const account = credentials();
    const view = generation;
    busy = true;
    setMessage('アカウントの記録を確認中…');
    renderEntry();
    try {
      // The first call can join a save already in flight. The second captures any newer result.
      await A.sync();
      await A.sync();
      A.assertActive();
      if (credentials()?.owner !== account?.owner || !account) throw new Error('account-changed');
      const data = await request(true, true);
      if (dialog.open && view === generation) {
        showBoard(data);
        setMessage(data.updated ? '自己ベストをランキングに登録したよ。' : '同じか、より高い記録が登録済みだよ。');
      }
    } catch (error) {
      if (error.status === 401) sessionExpired = true;
      if (dialog.open && view === generation) {
        const text = messages[error.message] || (error.message.startsWith('account-') ?
          A.errorText(error) : '登録できませんでした。少し待って再試行してね。');
        setMessage(text, true);
      }
    } finally {
      busy = false;
      if (dialog.open) {
        renderEntry();
        if (view !== generation && !fetching) refresh();
      }
    }
  });
  window.addEventListener('hk-wallet-change', () => { if (dialog.open) renderEntry(); });
  window.addEventListener('hk-account-sync', () => { if (dialog.open) renderEntry(); });
})();
