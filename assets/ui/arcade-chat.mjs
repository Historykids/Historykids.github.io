import { arcadeChatText, CHAT_COOLDOWN, CHAT_GROUPS, CHAT_LIMIT } from "./arcade-chat-rules.mjs?v=2";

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

export function createArcadeChat(root, { game, title, send }) {
  const heading = element("h2", title);
  const status = element("p", "接続中…", "arcade-chat-status");
  status.setAttribute("role", "status");
  const feed = element("ol", "", "arcade-chat-feed");
  feed.setAttribute("role", "log");
  feed.setAttribute("aria-label", title + "のメッセージ");
  const empty = element("li", "最初のメッセージを送ろう。", "arcade-chat-empty");
  const groups = element("div", "", "arcade-chat-groups");
  const choices = element("div", "", "arcade-chat-choices");
  let group = 0, open = false, available = false, busy = false, cooling = 0;
  let messages = [];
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

  function renderFeed() {
    const atBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 32;
    feed.replaceChildren(...messages.map(({ name, text }) => {
      const row = element("li");
      row.append(element("b", name), element("span", text));
      return row;
    }));
    if (!messages.length) feed.append(empty);
    if (atBottom) feed.scrollTop = feed.scrollHeight;
  }

  root.classList.add("arcade-chat");
  root.replaceChildren(heading, status, feed, toggle, groups, choices);
  groups.hidden = choices.hidden = true;
  updateChoices();
  renderFeed();
  return {
    setStatus(label, connected = false) {
      if (status.textContent !== label) status.textContent = label;
      available = connected;
      updateDisabled();
    },
    history(entries) {
      messages = entries.filter(entry => arcadeChatText(game, entry?.text)).slice(-CHAT_LIMIT);
      renderFeed();
    },
    receive(entry) {
      if (!arcadeChatText(game, entry?.text)) return;
      messages = [...messages, entry].slice(-CHAT_LIMIT);
      renderFeed();
    }
  };
}

export function connectHomeChat(root, game, getName) {
  let socket, currentName, retry, heartbeat, attempts = 0;
  const panel = createArcadeChat(root, {
    game, title: "ホームチャット",
    send(text) {
      if (socket?.readyState !== WebSocket.OPEN) return false;
      socket.send(JSON.stringify({ type: "chat", text }));
      return true;
    }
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
        panel.history(message.entries);
        panel.setStatus("定型文・絵文字で話せるよ。", true);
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
