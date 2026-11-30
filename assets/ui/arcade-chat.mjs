import { arcadeChatText, CHAT_COOLDOWN, CHAT_GROUPS, CHAT_LIMIT } from "./arcade-chat-rules.mjs?v=3";

const homeChatTime = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23"
});

export function arcadeSocket(path, params = {}) {
  const endpoint = window.HKRankingConfig?.endpoint;
  if (!endpoint) throw new Error("接続先を確認できませんでした。");
  const url = new URL("/play/" + path, endpoint);
  url.protocol = url.protocol === "http:" ? "ws:" : "wss:";
  url.search = new URLSearchParams(params);
  return new WebSocket(url);
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function createArcadeChat(root, { game, title, send, loadEarlier, showTime = false }) {
  const heading = element("h2", title);
  const status = element("p", "接続中…", "arcade-chat-status");
  status.setAttribute("role", "status");
  const feed = element("ol", "", "arcade-chat-feed");
  feed.setAttribute("role", "log");
  feed.setAttribute("aria-label", title + "のメッセージ");
  feed.tabIndex = 0;
  const empty = element("li", "最初のメッセージを送ろう。", "arcade-chat-empty");
  const earlier = loadEarlier && element("button", "", "arcade-chat-earlier");
  const groups = element("div", "", "arcade-chat-groups");
  const choices = element("div", "", "arcade-chat-choices");
  let group = 0, open = false, available = false, busy = false, cooling = 0;
  let before = null, loadingEarlier = false, browsingHistory = false;
  const tabs = CHAT_GROUPS[game].map(([label], index) => {
    const tab = element("button", label);
    tab.type = "button";
    tab.addEventListener("click", () => {
      group = index;
      updateChoices();
    });
    return tab;
  });
  groups.append(...tabs);
  const toggle = element("button", "送るメッセージを選ぶ", "arcade-chat-toggle");
  toggle.type = "button";
  toggle.setAttribute("aria-expanded", "false");
  toggle.addEventListener("click", () => {
    open = !open;
    toggle.textContent = open ? "選択欄を閉じる" : "送るメッセージを選ぶ";
    toggle.setAttribute("aria-expanded", String(open));
    groups.hidden = choices.hidden = !open;
  });

  function updateDisabled() {
    for (const button of choices.children) button.disabled = !available || busy;
    if (!earlier) return;
    earlier.hidden = before === null;
    earlier.disabled = !available || loadingEarlier;
    earlier.textContent = loadingEarlier ? "読み込み中…" : "以前のメッセージを表示";
  }

  if (earlier) {
    earlier.type = "button";
    earlier.addEventListener("click", () => {
      if (!available || before === null || loadingEarlier || !loadEarlier(before)) return;
      loadingEarlier = true;
      updateDisabled();
    });
  }

  function updateChoices() {
    tabs.forEach((tab, index) => tab.setAttribute("aria-pressed", String(index === group)));
    const [label, options] = CHAT_GROUPS[game][group];
    choices.dataset.emoji = String(label === "絵文字");
    choices.replaceChildren(...options.map(text => {
      const button = element("button", text);
      button.type = "button";
      button.addEventListener("click", () => {
        if (!available || busy) return;
        if (!send(text)) return;
        busy = true;
        updateDisabled();
        clearTimeout(cooling);
        cooling = setTimeout(() => { busy = false; updateDisabled(); }, CHAT_COOLDOWN + 100);
      });
      return button;
    }));
    updateDisabled();
  }

  function messageRow({ id, name, text, time }) {
    const row = element("li");
    if (Number.isSafeInteger(id) && id > 0) row.dataset.messageId = id;
    row.append(element("b", name), element("span", text));
    if (showTime && Number.isFinite(time)) {
      const sentAt = new Date(time);
      if (Number.isFinite(sentAt.getTime())) {
        const stamp = element("time", homeChatTime.format(sentAt), "arcade-chat-time");
        stamp.dateTime = sentAt.toISOString();
        stamp.title = "日本時間";
        row.append(stamp);
      }
    }
    return row;
  }

  function messageRows(entries) {
    return entries.filter(entry => loadEarlier ? typeof entry?.text === "string" && entry.text.length > 0
      : arcadeChatText(game, entry?.text)).slice(-CHAT_LIMIT).map(messageRow);
  }

  function updateCursor(cursor) {
    before = Number.isSafeInteger(cursor) && cursor > 0 ? cursor : null;
    updateDisabled();
  }

  root.classList.add("arcade-chat");
  root.replaceChildren(heading, status, feed, toggle, groups, choices);
  if (earlier) feed.before(earlier);
  groups.hidden = choices.hidden = true;
  updateChoices();
  feed.append(empty);
  return {
    setStatus(label, connected = false) {
      if (status.textContent !== label) status.textContent = label;
      available = connected;
      updateDisabled();
    },
    history(entries, cursor) {
      loadingEarlier = browsingHistory = false;
      const rows = messageRows(entries);
      feed.replaceChildren(...(rows.length ? rows : [empty]));
      feed.scrollTop = feed.scrollHeight;
      updateCursor(cursor);
    },
    earlier(entries, cursor) {
      if (!loadingEarlier) return;
      const focused = document.activeElement === earlier;
      loadingEarlier = false;
      browsingHistory = true;
      feed.prepend(...messageRows(entries));
      updateCursor(cursor);
      if (focused && earlier.hidden) feed.focus({ preventScroll: true });
      feed.scrollTop = 0;
    },
    receive(entry) {
      if (!arcadeChatText(game, entry?.text)) return;
      const atBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 32;
      empty.remove();
      feed.append(messageRow(entry));
      if (!browsingHistory && !loadingEarlier && feed.childElementCount > CHAT_LIMIT) {
        feed.firstElementChild.remove();
        if (earlier) updateCursor(Number(feed.firstElementChild.dataset.messageId));
      }
      if (atBottom) feed.scrollTop = feed.scrollHeight;
    }
  };
}

export function connectHomeChat(root, game, getName) {
  let socket, currentName, retry, heartbeat, attempts = 0;
  function send(message) {
    if (socket?.readyState !== WebSocket.OPEN) return false;
    socket.send(JSON.stringify(message));
    return true;
  }
  const panel = createArcadeChat(root, {
    game, title: "ホームチャット", showTime: true,
    send: text => send({ type: "chat", text }),
    loadEarlier: before => send({ type: "history-before", before })
  });

  function disconnect() {
    clearTimeout(retry);
    clearInterval(heartbeat);
    const previous = socket;
    socket = null;
    previous?.close();
  }

  function connect() {
    disconnect();
    currentName = getName();
    if (!currentName || document.hidden) {
      panel.setStatus(currentName ? "画面を開くと接続します。" : "名前を決めると参加できるよ。");
      return;
    }
    try {
      socket = arcadeSocket("chat/" + game);
    } catch {
      panel.setStatus("チャットに接続できません。");
      return;
    }
    const connection = socket;
    panel.setStatus("接続中…");
    connection.addEventListener("open", () => {
      if (socket !== connection) return;
      connection.send(JSON.stringify({ type: "join", name: currentName }));
      heartbeat = setInterval(() => connection.send('{"type":"ping"}'), 25000);
    });
    connection.addEventListener("message", ({ data }) => {
      if (socket !== connection) return;
      const message = JSON.parse(data);
      if (message.type === "history") {
        attempts = 0;
        panel.history(message.entries, message.before);
        panel.setStatus("定型文・絵文字で話せるよ。送ったメッセージは履歴に残るよ。", true);
      } else if (message.type === "history-page") {
        panel.earlier(message.entries, message.before);
      } else if (message.type === "chat") panel.receive(message.entry);
    });
    connection.addEventListener("close", () => {
      if (socket !== connection) return;
      disconnect();
      panel.setStatus("接続が切れました。再接続中…");
      retry = setTimeout(connect, Math.min(2000 * 2 ** attempts++, 30000));
    });
  }

  document.addEventListener("visibilitychange", connect);
  window.addEventListener("pagehide", disconnect);
  window.addEventListener("pageshow", () => { if (!socket) connect(); });
  connect();
  return () => { if (getName() !== currentName) connect(); };
}
