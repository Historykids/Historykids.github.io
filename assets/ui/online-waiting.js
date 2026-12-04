(function () {
  "use strict";

  const endpoint = path => new URL(path, window.HKRankingConfig?.endpoint);
  const badges = [...document.querySelectorAll("[data-waiting-game]")];
  const scopes = [...new Set(badges.map(badge => badge.closest("[data-waiting-home]")).filter(Boolean))];
  let request;

  function show(badge, count) {
    const text = Number.isSafeInteger(count) && count > 0
      ? count.toLocaleString("ja-JP") + "人が" + (badge.dataset.waitingKey === "playing" ? "対戦中" : "待機中")
      : "";
    if (badge.textContent !== text) badge.textContent = text;
    badge.hidden = !text;
  }

  function refresh() {
    request?.abort();
    if (document.hidden) return;
    const groups = new Map();
    for (const badge of badges) {
      const scope = badge.closest("[data-waiting-home]");
      if (!window.HKRankingConfig?.endpoint || scope?.closest("[hidden]") || scope?.matches(".screen:not(.on)")) {
        show(badge, 0);
        continue;
      }
      const url = endpoint("/play/waiting");
      url.searchParams.set("game", badge.dataset.waitingGame);
      if (badge.dataset.waitingArena) url.searchParams.set("arena", document.getElementById(badge.dataset.waitingArena).value);
      const group = groups.get(url.href) ?? [];
      group.push(badge);
      groups.set(url.href, group);
    }
    const controller = new AbortController();
    request = controller;
    for (const [url, group] of groups) {
      fetch(url, { cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(6000)]) })
        .then(response => {
          if (!response.ok) throw new Error("waiting-unavailable");
          return response.json();
        })
        .then(counts => {
          if (controller.signal.aborted) return;
          for (const badge of group) {
            const key = badge.dataset.waitingKey;
            show(badge, key === "total" ? counts.rating + counts.rooms : counts[key]);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) for (const badge of group) show(badge, 0);
        });
    }
  }

  window.HKOnlineWaiting = {
    reflexPresence(room, seat, waiting) {
      if (!window.HKRankingConfig?.endpoint) return Promise.resolve();
      return fetch(endpoint("/play/reflex/presence"), {
        method: "POST",
        body: new URLSearchParams({ room, seat, waiting: waiting ? "1" : "0" }),
        keepalive: !waiting,
        signal: waiting ? AbortSignal.timeout(5000) : undefined
      }).catch(() => {});
    }
  };

  for (const scope of scopes) {
    new MutationObserver(refresh).observe(scope, { attributes: true, attributeFilter: ["hidden", "class"] });
  }
  for (const id of new Set(badges.map(badge => badge.dataset.waitingArena).filter(Boolean))) {
    document.getElementById(id).addEventListener("change", () => {
      for (const badge of badges) if (badge.dataset.waitingArena === id) show(badge, 0);
      refresh();
    });
  }
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("online", refresh);
  window.addEventListener("pageshow", event => { if (event.persisted) refresh(); });
  setInterval(refresh, 10000 + Math.random() * 2000);
  refresh();
})();
