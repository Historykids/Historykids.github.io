(function () {
  "use strict";
  const C = window.HKCore, W = window.HKWallet, A = window.HKActivities, M = window.HKAmounts,
    $ = (id) => document.getElementById(id),
    E = C.esc,
    ds = window.dataSets;
  const legacyEraMeta = {
    kamakura: { en: "KAMAKURA", years: "1185–1333" },
    muromachi: { en: "MUROMACHI", years: "1336–1573" },
    sengoku: { en: "SENGOKU", years: "1467–1600" },
    edo: { en: "EDO", years: "1603–1868" },
  };
  const eraMeta = Object.fromEntries(C.allEraOrder.filter((era) => ds[era]).map((era) => [era, ds[era].meta || legacyEraMeta[era]]));
  const answerKanji = {
    こめ: "米",
    えど: "江戸",
    おおさか: "大坂",
    さんきん: "参勤",
    ばら: "原",
    くさ: "草",
    ぽるとがる: "ポルトガル",
    でじま: "出島",
    めいれき: "明暦",
    しんよしわら: "新吉原",
    げんろく: "元禄",
    きょうほう: "享保",
    ようしょ: "洋書",
    まちびけし: "町火消",
    もの: "物",
    たぬま: "田沼",
    てんめい: "天明",
    かんせい: "寛政",
    いこくせん: "異国船",
    おおしおへいはちろう: "大塩平八郎",
    てんぽう: "天保",
    くろふね: "黒船",
    わしん: "和親",
    あんせい: "安政",
    さくらだもんがい: "桜田門外",
    たいせい: "大政",
    めいじ: "明治",
    むろまち: "室町",
    なんぼくちょう: "南北朝",
    きんかく: "金閣",
    きたやま: "北山",
    かんごう: "勘合",
    えいきょう: "永享",
    かきつ: "嘉吉",
    おうにん: "応仁",
    やましろ: "山城",
    ぎんかく: "銀閣",
    めいおう: "明応",
    てっぽう: "鉄砲",
    きりすと: "キリスト",
    いつくしま: "厳島",
    げんぺい: "源平",
    だんのうら: "壇ノ浦",
    しゅご: "守護",
    じとう: "地頭",
    かまくら: "鎌倉",
    よりとも: "頼朝",
    しっけん: "執権",
    わだ: "和田",
    じょうきゅう: "承久",
    ごせいばいしきもく: "御成敗式目",
    ほうじ: "宝治",
    だいぶつ: "大仏",
    ぶんえい: "文永",
    こうあん: "弘安",
    とくせいれい: "徳政令",
    しもつき: "霜月",
    げんこう: "元弘",
    じょうど: "浄土",
    りんざい: "臨済",
    じしゅう: "時宗",
    そうとう: "曹洞",
    にちれん: "日蓮",
    おけはざま: "桶狭間",
    かわなかじま: "川中島",
    ぎふ: "岐阜",
    のぶなが: "信長",
    あねがわ: "姉川",
    ひえいざん: "比叡山",
    ながしの: "長篠",
    あづち: "安土",
    ほんのうじ: "本能寺",
    やまざき: "山崎",
    しずがたけ: "賤ヶ岳",
    こまき: "小牧",
    ながくて: "長久手",
    かんぱく: "関白",
    きゅうしゅう: "九州",
    かたながりれい: "刀狩",
    おだわら: "小田原",
    みぶんとうせいれい: "身分統制令",
    ぶんろく: "文禄",
    けいちょう: "慶長",
    ひでよし: "秀吉",
    せきがはら: "関ヶ原",
    らくいち: "楽市",
    らくざ: "楽座",
    たいこう: "太閤",
  };
  const records = [];
  for (const [era, set] of Object.entries(ds))
    for (const [chapter, questions] of Object.entries(set.chapters))
      for (const [name, entry] of Object.entries(questions)) {
        const answers = set.blanks[name] || [];
        let i = 0;
        const question = C.questionText(name);
        const title = question.replace(/〇+/g, () => {
          const a = answers[i], label = entry.answerLabels?.[i];
          i++;
          return label || answerKanji[a] || a || "〇";
        });
        records.push({
          ...entry,
          era,
          chapter,
          name,
          question,
          title,
          answers,
          id: era + "|" + name,
        });
      }
  for (const r of records) {
    let index = 0;
    r.titleHTML = (ds[r.era].ruby[r.name] || E(r.question)).replace(/〇+/g, () => {
      const reading = r.answers[index], label = r.answerLabels?.[index] || answerKanji[reading];
      index++;
      return label
        ? `<ruby>${E(label)}<rt>${E(reading)}</rt></ruby>`
        : E(reading || "〇");
    });
  }
  function safeGet(k, fallback) {
    try {
      const v = localStorage.getItem(k);
      return v === null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  }
  const state = {
    got: {},
    wrong: safeGet("hk_wrong_v2", {}),
    money: W.snapshot().balance,
    city: safeGet("city_v1", []),
    residents: safeGet("hk_residents_v1", []),
    ruby: safeGet("hk_ruby_v2", true),
    era: safeGet("hk_era_v2", "edo"),
  };
  if (!ds[state.era]) state.era = "edo";
  if (!M.valid(state.money)) state.money = 0;
  if (!Array.isArray(state.city)) state.city = [];
  const storedLayout = safeGet("hk_town_layout_v2", null);
  const legacyTown = !C.validTownLayout(storedLayout);
  const sourceLayout = legacyTown ? { width: 30, height: 18 } : storedLayout;
  const migratedCity = [], sourceCells = new Set();
  for (const [i, b] of state.city.entries()) {
    if (
      !b ||
      !C.items.some((item) => item.id === b.type && item.cat !== "resident") ||
      !Number.isInteger(b.x) || !Number.isInteger(b.y) || b.x < 0 || b.x >= sourceLayout.width || b.y < 0 || b.y >= sourceLayout.height ||
      (legacyTown && sourceCells.has(b.x + "," + b.y))
    )
      continue;
    let id = String(b.id || "legacy-" + i);
    if (migratedCity.some((item) => item.id === id)) id += "-legacy-" + i;
    sourceCells.add(b.x + "," + b.y);
    migratedCity.push({
      id,
      type: b.type,
      x: b.x,
      y: b.y,
      rot: Number.isFinite(Number(b.rot)) ? ((Math.round(Number(b.rot) / 90) * 90) % 360 + 360) % 360 : 0,
    });
  }
  const arrangedTown = C.arrangeCity(migratedCity, { legacy: legacyTown, layout: legacyTown ? { ...C.town, height: C.town.minHeight } : { ...C.town, ...storedLayout } });
  state.city = arrangedTown.city;
  Object.assign(C.town, arrangedTown.layout);
  const residentIds = new Set();
  state.residents = (Array.isArray(state.residents) ? state.residents : []).filter((r) => {
    if (!r || typeof r.id !== "string" || residentIds.has(r.id) || !Number.isInteger(r.x) || !Number.isInteger(r.y) || r.x < 0 || r.x >= sourceLayout.width || r.y < 0 || r.y >= sourceLayout.height) return false;
    residentIds.add(r.id); return true;
  }).slice(0, 100).map((r) => ({ id: r.id, type: C.items.some(i=>i.cat==="resident" && i.id===r.type) ? r.type : "farmer", x: r.x + (legacyTown ? 15 : 0), y: r.y + (legacyTown ? 11 : 0) }));
  const residentEngine = window.HKResidents?.createEngine();
  let residentPaused = false, residentFrame = null, residentLastTime = null, residentLastUI = 0;

  if (
    !state.wrong ||
    typeof state.wrong !== "object" ||
    Array.isArray(state.wrong)
  )
    state.wrong = {};
  for (const [era, set] of Object.entries(ds)) {
    state.got[era] = safeGet(set.LS_KEY, {});
    if (
      !state.got[era] ||
      typeof state.got[era] !== "object" ||
      Array.isArray(state.got[era])
    )
      state.got[era] = {};
  }
  for (const r of records) {
    if (r.legacyName && state.got[r.era][r.legacyName])
      state.got[r.era][r.name] = true;
    if (r.legacyName && state.wrong[r.era + "|" + r.legacyName])
      state.wrong[r.id] = true;
  }
  let view = "learn",
    mode = "choice",
    queue = [],
    qi = 0,
    cardPractice = null,
    answered = false,
    pending = null,
    toastTimer,
    lastUndo = null;
  function save() {
    try {
      window.HKAccountSync?.assertActive();
      for (const [era, set] of Object.entries(ds))
        localStorage.setItem(set.LS_KEY, JSON.stringify(state.got[era]));
      state.money = W.snapshot().balance;
      localStorage.setItem("city_v1", JSON.stringify(state.city));
      localStorage.setItem("hk_town_layout_v2", JSON.stringify({ version: C.town.version, width: C.town.width, height: C.town.height }));
      localStorage.setItem("hk_residents_v1", JSON.stringify(state.residents));
      localStorage.setItem("hk_wrong_v2", JSON.stringify(state.wrong));
      localStorage.setItem("hk_ruby_v2", JSON.stringify(state.ruby));
      localStorage.setItem("hk_era_v2", JSON.stringify(state.era));
      $("saveWarning").hidden = true;
      window.dispatchEvent(new CustomEvent("hk-progress-change"));
    } catch {
      $("saveWarning").hidden = false;
    }
  }
  function got(r) {
    return !!state.got[r.era][r.name];
  }
  function eraRecords() {
    return records
      .filter((r) => r.era === state.era)
      .sort((a, b) => a.year - b.year);
  }
  function notify(text, undo = null) {
    clearTimeout(toastTimer);
    $("toastText").textContent = text;
    $("toast").hidden = false;
    lastUndo = undo;
    $("undoBtn").hidden = !undo;
    toastTimer = setTimeout(
      () => {
        $("toast").hidden = true;
        lastUndo = null;
      },
      undo ? 12000 : 4500,
    );
  }
  function renderStats() {
    const a = eraRecords(),
      n = a.filter(got).length;
    state.money = W.snapshot().balance;
    $("moneyValue").textContent = M.format(state.money);
    $("moneyValue").title = M.full(state.money);
    $("eraGot").textContent = n;
    $("eraTotal").textContent = a.length;
    $("eraPercent").textContent = Math.round((n / a.length) * 100) + "%";
    $("eraProgress").max = a.length;
    $("eraProgress").value = n;
    $("allGot").textContent = records.filter(got).length;
    $("wrongCount").textContent = records.filter(
      (r) => state.wrong[r.id] && !got(r),
    ).length;
    $("eraTabs").innerHTML = Object.entries(eraMeta).filter(([era])=>!era.startsWith("world_"))
      .map(([era, m]) => {
        const arr = records.filter((r) => r.era === era),
          g = arr.filter(got).length;
        const label = `${ds[era].title} · ${m.years} · ${g}/${arr.length}枚収集`;
        return `<button class="era-tab ${era === state.era ? "active" : ""}" data-era="${era}" aria-pressed="${era === state.era}" aria-label="${E(label)}" title="${E(label)}"><strong>${E(ds[era].title.replace(/時代$/, ""))}</strong><span class="mini-progress" aria-hidden="true"><i style="width:${(g / arr.length) * 100}%"></i></span></button>`;
      })
      .join("");
    const worldTabs=$("worldEraTabs");if(worldTabs){const worldEras=Object.keys(eraMeta).filter(era=>era.startsWith('world_'));$("worldEraGroup").hidden=!worldEras.length;worldTabs.innerHTML=worldEras.map(era=>{const a=records.filter(r=>r.era===era),g=a.filter(got).length;return `<button class="era-tab ${era===state.era?'active':''}" data-era="${era}" aria-pressed="${era===state.era}" aria-label="${E(ds[era].title+' · '+g+'/'+a.length+'枚収集')}"><strong>${E(ds[era].title.replace('世界史・',''))}</strong><span class="mini-progress" aria-hidden="true"><i style="width:${g/a.length*100}%"></i></span></button>`;}).join('');}
    $("eraSelectionHint").textContent = `${ds[state.era].title} · ${eraMeta[state.era].years}`;
    $("lessonName").textContent = ds[state.era].title + "を探検";
    $("rubyBtn").innerHTML =
      "ふりがな <b>" + (state.ruby ? "ON" : "OFF") + "</b>";
    $("rubyBtn").setAttribute("aria-pressed", state.ruby);
    document.body.classList.toggle("no-ruby", !state.ruby);
    renderActivities();
  }
  let activitySignature = "", eventVisualSignature = "", eventMapSignature = "", eventQuestion = null, eventAnswerPending = false;
  function recordActivity(action, data = {}) {
    if (!A) return;
    W.activity(action, data, result => {
      renderActivities();
      if (result.reward) notify(`＋${result.reward}両！${action==="claim" ? "ミッション報酬を受け取ったよ。" : "町イベントを解決したよ！"}`);
    }, error=>{activitySignature="";renderActivities();walletError(error);});
  }
  function renderActivities() {
    if (!A) return;
    const now=Date.now(), s=A.summary(W.snapshot().activities,now);
    const claimed=s.missions.filter(m=>m.claimed).length, ready=s.missions.filter(m=>!m.claimed && m.progress>=m.target).length;
    $("missionBriefCount").textContent=`${claimed} / 5${ready ? " · 報酬あり" : ""}`;
    const active=s.event && now<s.event.end, config=s.event && A.events[s.event.type];
    const signature=JSON.stringify([s.daily,s.event?.id,active,s.event?.resolved,s.event?.answers]);
    if(signature!==activitySignature) {
      activitySignature=signature;
      $("missionDayTitle").textContent="今日のミッション";
      $("missionDate").textContent=`${s.daily.day} · 毎日0時に切り替え`;
      $("missionList").innerHTML=s.missions.map(m=>`<article class="daily-mission ${m.claimed ? "claimed" : ""}"><div><span class="mission-reward">＋${m.reward}両</span><h3>${E(m.title)}</h3><p>${m.metric==="town" ? "町を開くと達成" : m.metric==="events" ? "町イベントのクイズに挑戦しよう" : m.metric==="read" ? "収集済みのカードをタップして解説を読もう" : "同じ問題は1日1回カウント"}</p><div class="mission-progress"><progress max="${m.target}" value="${m.progress}" aria-label="${E(m.title)}の達成度"></progress><b>${m.progress} / ${m.target}</b></div></div>${m.claimed ? `<button data-claim-mission="${m.id}" disabled>受け取り済み</button>` : m.progress>=m.target ? `<button data-claim-mission="${m.id}" data-mission-date="${s.daily.day}" class="primary">報酬を受け取る</button>` : `<button data-start-mission="${m.metric}" aria-label="${E(m.title)}に挑戦">挑戦中 →</button>`}</article>`).join("");
      const panel=$("townEventPanel");
      panel.className=`town-event ${active ? s.event.type : "waiting"} ${s.event?.resolved && active ? "resolved" : ""}`;
      panel.innerHTML=active ? `<div class="event-symbol" aria-hidden="true">${config.icon}</div><div class="event-content"><div class="event-heading"><h3>${s.event.resolved ? "解決！ " : ""}${config.title}</h3><span id="townEventCountdown"></span></div><p>${s.event.resolved ? `みんなの協力で大成功！＋${config.reward}両を受け取りました。` : E(config.description)}</p><div class="event-bottom"><span>${Math.min(config.target,Object.keys(s.event.answers).length)} / ${config.target}問正解 · 報酬 ${config.reward}両</span><div class="event-actions"><button data-event-watch="true">演出を見る</button>${s.event.resolved ? '<span class="event-done">✓ 解決済み</span>' : '<button class="primary" data-event-quiz="true">クイズで助ける</button>'}</div></div></div>` : '<span aria-hidden="true">🏘️</span><div><h3>町は穏やかです</h3><p>祭り・火事・将軍の訪問が30分ごとに起きるよ。開催は5分間。<br><span id="nextTownEvent"></span></p></div>';
      $("townAmbience").textContent=active ? (s.event.resolved ? "✓ 解決！ " : "")+config.icon+" "+config.title : "";
      $("townAmbience").hidden=!active;
      $("townAmbience").className="town-ambience "+(active ? s.event.type+(s.event.resolved ? " resolved" : "") : "");
    }
    const visualSignature=JSON.stringify([active ? s.event : null,state.city,C.town.width,C.town.height]);
    if(visualSignature!==eventVisualSignature) {
      eventVisualSignature=visualSignature;
      window.dispatchEvent(new CustomEvent("hk-town-event",{detail:active ? s.event : null}));
    }
    renderTownEventMap();
    if(!active && $("nextTownEvent")) {
      const seconds=Math.max(0,Math.ceil((s.nextEventAt-now)/1000));
      $("nextTownEvent").textContent=seconds ? `次のイベントまで ${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,"0")}` : "町で次のイベントを待とう。";
    }
    if(active && $("townEventCountdown")) {
      const seconds=Math.max(0,Math.ceil((s.event.end-now)/1000));
      $("townEventCountdown").textContent=`残り ${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,"0")}`;
    }
  }
  function startMission(metric) {
    if(metric==="town" || metric==="events") {
      setView("town");
      $("townEventPanel").scrollIntoView({behavior:"smooth",block:"start"});
      if(metric==="events" && A.summary(W.snapshot().activities).eventActive) openEventQuiz();
      return;
    }
    setView("learn");
    const summary=A.summary(W.snapshot().activities);
    if(metric==="eras") {
      const era=C.allEraOrder.find(e=>!summary.daily.eras[e] && records.some(r=>r.era===e && !got(r))) || C.allEraOrder.find(e=>!summary.daily.eras[e]);
      if(era) setEra(era);
    } else if(metric==="read" || metric==="replay") {
      const record=records.find(r=>got(r) && !summary.daily[metric][r.id]) || records.find(got);
      if(record) {
        setEra(record.era);
        $("collection").scrollIntoView({behavior:"smooth",block:"start"});
        if(metric==="replay") {detail(record,true);notify("カードの「この問題を解き直す」から挑戦してね。");}
        else detail(record,true);
        return;
      }
      notify("まずクイズに正解して、カードを1枚集めよう！");
    }
    if(!currentQuestion()) {
      const record=records.find(r=>!got(r));
      if(record)setEra(record.era);
      else {$("collection").scrollIntoView({behavior:"smooth",block:"start"});notify("下の時代カードから問題を解き直そう！");return;}
    }
    if(metric==="type" || metric==="choice") document.querySelector(`[data-mode="${metric}"]`).click();
    $("quizPanel").scrollIntoView({behavior:"smooth",block:"start"});
  }
  function renderTownEventMap() {
    const layer=$("townEventMapLayer"), L=window.HKEventLayout;
    if(!layer || $("townGrid").hidden || !L || !A)return;
    const s=A.summary(W.snapshot().activities),event=s.event && Date.now()<s.event.end ? s.event : null;
    const signature=JSON.stringify([event?.id,event?.resolved,state.city,C.town.width,C.town.height]);
    if(signature!==eventMapSignature) {
      eventMapSignature=signature;layer.replaceChildren();
      if(event) {
        const layout=L.layout(event,state.city);
        layer._eventLayout=layout;
        if(event.type==="fire") for(const p of layout.fires) {
          const el=document.createElement("span");el.className="map-event-fire"+(event.resolved ? " extinguished" : "");el.textContent=event.resolved ? "💧" : "🔥";el.style.transform=`translate(${p.x*C.gridStyle.pitch-12}px,${p.y*C.gridStyle.pitch-18}px)`;layer.append(el);
        }
        if(event.type==="festival" && layout.festival) {
          const p=layout.festival,el=document.createElement("div");el.className="map-festival";el.textContent="🏮 祭り会場 🏮\n屋台 · やぐら";Object.assign(el.style,{left:p.x*C.gridStyle.pitch+"px",top:p.y*C.gridStyle.pitch+"px",width:p.width*C.gridStyle.pitch+"px",height:p.depth*C.gridStyle.pitch+"px"});layer.append(el);
        }
        if(event.type==="shogun") for(let i=0;i<9;i++) {
          const el=document.createElement("span");el.className="map-event-person"+(i===3 ? " lord" : "");el.textContent=i===3 ? "👑" : i===0 || i===8 ? "🚩" : "⚔️";el.dataset.paradeIndex=i;layer.append(el);
        }
      }
    }
    if(event?.type==="shogun") for(const el of layer.children) {
      const p=L.pose(layer._eventLayout,(Date.now()-event.start)/1000,Number(el.dataset.paradeIndex));
      el.hidden=!p;if(p)el.style.transform=`translate(${(p.x+.5)*C.gridStyle.pitch-11}px,${(p.y+.5)*C.gridStyle.pitch-18}px)`;
    }
  }
  function openEventQuiz() {
    if(!A) return;
    const s=A.summary(W.snapshot().activities), config=s.event && A.events[s.event.type];
    if(!s.eventActive) { notify("イベントは終了しました。次のイベントを待ってね。"); renderActivities(); return; }
    const pool=records.filter(r=>!s.event.answers[r.id]);
    eventQuestion={record:pool[Math.floor(Math.random()*pool.length)],eventId:s.event.id};
    eventAnswerPending=false;
    const r=eventQuestion.record;
    openDialog(config.title,`<p class="event-quiz-note">あと${config.target-Object.keys(s.event.answers).length}問正解で解決 · ${config.reward}両</p><span class="chip">${E(ds[r.era].title)} · ${E(C.dateText(r))}</span><h3>${ds[r.era].ruby[r.name] || E(r.question)}</h3><div class="choices">${C.choiceAnswers(r,records).map((answer,i)=>`<button data-event-answer="${E(answer)}"><span>${["A","B","C","D"][i]}</span><span>${E(answer)}</span></button>`).join("")}</div><p id="eventQuizFeedback" role="status"></p><button data-event-next="true" class="primary" hidden>次のイベント問題</button>`);
  }
  function answerEvent(raw, button) {
    if(!eventQuestion || eventAnswerPending) return;
    const question=eventQuestion, {record:r,eventId}=question, s=A.summary(W.snapshot().activities);
    if(!s.eventActive || s.event.id!==eventId) { $("eventQuizFeedback").textContent="イベントは終了しました。"; return; }
    if(!C.answerOK(raw,r.answers)) { $("eventQuizFeedback").textContent="もう一度考えてみよう。ヒント："+r.text; button.disabled=true; button.classList.add("incorrect"); return; }
    eventAnswerPending=true;
    document.querySelectorAll("[data-event-answer]").forEach(b=>b.disabled=true);
    W.activity("quiz",{id:r.id,era:r.era,mode:"choice",eventId},result=>{
      renderActivities();
      if(result.reward) notify(`イベント解決！＋${result.reward}両`);
      if(eventQuestion!==question || !$("eventQuizFeedback")) return;
      const after=A.summary(W.snapshot().activities);
      $("eventQuizFeedback").textContent=after.event?.id!==eventId || Date.now()>=after.event.end ? "正解！イベントの制限時間は終了しました。" : result.reward ? `正解！イベント解決！＋${result.reward}両ゲット。` : "正解！ "+r.text;
      document.querySelector("[data-event-next]").hidden=!after.eventActive || after.event.id!==eventId;
    },error=>{if(eventQuestion===question){eventAnswerPending=false;document.querySelectorAll("[data-event-answer]").forEach(b=>b.disabled=false);}walletError(error);});
  }
  function pendingQuestions() {
    return eraRecords().filter(
      (r) => !got(r) && ($("practiceFilter").value !== "wrong" || state.wrong[r.id]),
    );
  }
  function currentQuestion() {
    return cardPractice || queue[qi];
  }
  function previousQuestion() {
    if (cardPractice) return;
    const ordered = eraRecords(), position = ordered.indexOf(currentQuestion());
    return pendingQuestions().filter((r) => ordered.indexOf(r) < position).pop();
  }
  function updateQuizNavigation() {
    $("prevBtn").disabled = !previousQuestion();
    $("nextBtn").disabled = !currentQuestion();
    $("nextBtn").textContent = cardPractice
      ? (pendingQuestions().length ? "未正解の問題へ" : "時代カードに戻る")
      : "次の問題";
  }
  function rebuildQueue(target) {
    cardPractice = null;
    queue = pendingQuestions();
    qi = Math.max(
      0,
      queue.findIndex((r) => r.id === target),
    );
    renderQuestion();
  }
  function moveQuestion(direction) {
    if (cardPractice) { rebuildQueue(); return; }
    const ordered = eraRecords(), position = ordered.indexOf(currentQuestion());
    const next = direction < 0
      ? previousQuestion()
      : pendingQuestions().find((r) => ordered.indexOf(r) > position) || pendingQuestions()[0];
    if (direction < 0 && !next) return;
    rebuildQueue(next?.id);
  }
  function renderQuestion() {
    const r = currentQuestion();
    // Only an explicit card selection can reopen a question already solved.
    if (!cardPractice && r && got(r)) { moveQuestion(1); return; }
    answered = false;
    $("quizFeedback").hidden = true;
    $("hintText").hidden = true;
    $("answerInput").value = "";
    $("answerInput").disabled = false;
    $("answerForm").querySelector("button").disabled = false;
    $("hintBtn").disabled = false;
    const complete = !r && eraRecords().every(got);
    $("quizPanel").classList.toggle("quiz-complete", complete);
    for (const selector of [".answer-mode", ".reward-help", ".quiz-bottom"])
      $("quizPanel").querySelector(selector).hidden = !r;
    updateQuizNavigation();
    if (!r) {
      $("qChapter").textContent = complete ? ds[state.era].title + " · コンプリート！" : "復習完了";
      $("qCount").textContent = "";
      $("qYear").textContent = "✓";
      $("qYearSuffix").textContent = "";
      $("qYear").parentElement.classList.remove("period-date");
      $("qTitle").textContent = complete ? "すべての問題を正解しました！" : "復習する問題はありません。";
      $("qInstruction").textContent = complete
        ? "もう一度解きたいときは、下の時代カードをタップしてね。"
        : "出題範囲を「未正解の問題」にすると、続きを解けるよ。";
      $("choices").innerHTML = "";
      $("choices").hidden = true;
      $("answerForm").hidden = true;
      $("hintBtn").disabled = true;
      $("nextBtn").disabled = true;
      return;
    }
    $("nextBtn").disabled = false;
    $("qChapter").textContent = r.chapter;
    $("qCount").textContent = cardPractice ? "カードから解き直し" : qi + 1 + " / " + queue.length;
    $("qYear").textContent = C.dateValue(r);
    $("qYearSuffix").textContent = C.dateSuffix(r);
    $("qYear").parentElement.classList.toggle("period-date", !!r.dateLabel);
    $("qTitle").innerHTML = ds[r.era].ruby[r.name] || E(r.question);
    $("qInstruction").textContent =
      mode === "choice"
        ? "〇に入ることばを選んでね。"
        : "〇の部分を、ひらがなで答えてね。";
    const choices = C.choiceAnswers(r, records);
    $("choices").innerHTML = choices
      .map(
        (a, i) =>
          `<button data-answer="${E(a)}"><span>${["A", "B", "C", "D"][i]}</span><span>${E(a)}</span></button>`,
      )
      .join("");
    $("choices").hidden = mode !== "choice";
    $("answerForm").hidden = mode !== "type";
  }
  function check(raw, btn) {
    if (answered) return;
    const r = currentQuestion();
    if (!r) return;
    if (!C.tokens(raw).length) {
      notify("答えを入力してね。");
      $("answerInput").focus();
      return;
    }
    const ok = C.answerOK(raw, r.answers);
    let rewardFailed = false;
    if (ok) {
      recordActivity("quiz",{id:r.id,era:r.era,mode,replay:!!cardPractice});
      answered = true;
      const fresh = !got(r);
      state.got[r.era][r.name] = true;
      delete state.wrong[r.id];
      const reward = mode === "type" ? 20 : 10;

      $("quizFeedback").className = "feedback";
      $("quizFeedback").innerHTML =
        `<strong>正解！ ${fresh ? "カードをゲット · ＋" + reward + "両" + (mode === "type" ? "（入力ボーナス2倍！）" : "") : "よく覚えていたね！"}</strong><span>${r.titleHTML}</span><p>${E(r.text)}</p>`;
      $("choices")
        .querySelectorAll("button")
        .forEach((b) => {
          b.disabled = true;
          if (C.answerOK(b.dataset.answer, r.answers))
            b.classList.add("correct");
        });
      $("answerInput").disabled = true;
      $("answerForm").querySelector("button").disabled = true;
      $("hintBtn").disabled = true;
      if (fresh) W.adjust(reward, () => { save(); renderStats(); }, () => {
        rewardFailed = true;
        delete state.got[r.era][r.name];
        save(); renderStats(); renderCards();
        if (state.era === r.era && (currentQuestion() === r || !currentQuestion())) {
          rebuildQueue(r.id);
          $("quizFeedback").className = "feedback wrong";
          $("quizFeedback").textContent = "両を保存できませんでした。この問題にもう一度答えると受け取れます。";
          $("quizFeedback").hidden = false;
        }
        $("saveWarning").hidden = false;
      });
    } else {
      if (!got(r)) state.wrong[r.id] = true;
      if (btn) {
        btn.classList.add("incorrect");
        btn.disabled = true;
      }
      $("quizFeedback").className = "feedback wrong";
      $("quizFeedback").innerHTML =
        "<strong>もう一度考えてみよう。</strong>ヒント：" + E(r.text);
    }
    $("quizFeedback").hidden = false;
    save();
    if (rewardFailed) $("saveWarning").hidden = false;
    renderStats();
    renderCards();
    if (ok && got(r) && !cardPractice && eraRecords().every(got)) {
      const feedback = $("quizFeedback").innerHTML;
      rebuildQueue();
      $("quizFeedback").innerHTML = feedback;
      $("quizFeedback").hidden = false;
    } else updateQuizNavigation();
  }
  function cardHTML(r) {
    const done = got(r);
    return `<button class="history-card ${done ? "done" : ""}" data-card="${E(r.id)}"><span class="card-top"><span class="card-year ${r.dateLabel ? "period-date" : ""}">${E(C.dateValue(r))}<small>${C.dateSuffix(r)}</small></span><span>${done ? "✓" : "？"}</span></span><div class="card-title"><span class="card-icon" aria-hidden="true">${r.icon}</span>${done ? r.titleHTML : ds[r.era].ruby[r.name] || E(r.question)}</div><span class="card-foot ${done ? "card-done" : ""}">${done ? "収集済み · 解説・解き直し" : E(r.chapter) + " · クイズに挑戦"}</span></button>`;
  }
  function renderCards() {
    $("collection").innerHTML = eraRecords().map(cardHTML).join("");
    if (view === "book") renderBook();
  }
  function renderBook() {
    const q = C.normalize($("bookSearch").value),
      chapter = $("chapterFilter").value,
      f = $("cardFilter").value;
    const arr = eraRecords().filter(
      (r) =>
        (chapter === "all" || r.chapter === chapter) &&
        (f === "all" || (f === "got" ? got(r) : !got(r))) &&
        C.normalize([r.name, r.title, r.text, ...r.answers].join(" ")).includes(
          q,
        ),
    );
    $("bookCount").textContent = arr.length + "枚";
    $("bookGrid").innerHTML = arr.length
      ? arr.map(cardHTML).join("")
      : '<div class="empty">見つからなかったよ。ことばや条件を変えてみてね。</div>';
  }
  function renderTimeline() {
    $("timeline").innerHTML = eraRecords()
      .sort((a, b) => a.year - b.year)
      .map(
        (r) =>
          `<div class="timeline-row"><span class="timeline-year ${r.dateLabel ? "period-date" : ""}">${E(C.dateText(r))}</span><button data-detail="${E(r.id)}"><strong>${r.titleHTML}</strong><p>${E(r.text)}</p></button></div>`,
      )
      .join("");
  }
  const labels = {
    learn: ["LET’S EXPLORE HISTORY", "歴史の冒険をはじめよう。"],
    book: ["THE HISTORY COLLECTION", "知ったことが、宝ものになる。"],
    timeline: ["A JOURNEY THROUGH TIME", "歴史を、ひとつながりに。"],
    town: ["LEARN & BUILD", "わたしだけの町をつくろう。"],
    rebirth: ["REBIRTH / A NEW CHAPTER", "両を超えて、次の境地へ。"],
    games: ["TIME TO PLAY", "遊びながら、もっと夢中に。"],
    notifications: ["NOTIFICATIONS", "通知"],
    howto: ["HOW TO PLAY", "両をゲットして、自分の町を作ろう。"],
    privacy: ["PRIVACY POLICY", "プライバシーポリシー"],
    operator: ["SITE INFORMATION", "運営者情報"],
    missions: ["DAILY MISSIONS", "今日の挑戦で、町を育てよう。"],
  };
  function setView(v, updateHash = true) {
    if (!labels[v]) v = "learn";
    const previousView = view;
    if(previousView === "learn" && v !== "learn") { cardPractice = null; answered = false; rebuildQueue(); }
    view = v;
    document
      .querySelectorAll(".view")
      .forEach((el) => (el.hidden = el.id !== "view-" + v));
    const navView = v === "book" ? "games" : v === "missions" ? "learn" : v;
    document.querySelectorAll(".nav [data-view]").forEach((b) => {
      b.classList.toggle("active", b.dataset.view === navView);
      if (b.dataset.view === navView) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    });
    $("pageEyebrow").textContent = labels[v][0];
    $("pageTitle").textContent = labels[v][1];
    $("eraSection").hidden = ["town", "games", "rebirth", "notifications", "howto", "missions", "privacy", "operator"].includes(v);
    $("missionBar").hidden=v!=="learn";
    if(v==="missions") renderActivities();
    if (v === "book") renderBook();
    if (v === "timeline") renderTimeline();
    if (v === "town") {
      recordActivity("town");
      renderTown();
      window.dispatchEvent(new CustomEvent("hk-town-open"));
      // Keep the town usable if module/CDN/WebGL support is unavailable.
      setTimeout(() => {
        if (view !== "town" || window.HKTownReady) return;
        $("town2d").click();
        $("townCanvas").innerHTML = '<div class="town-loading">マス目で町を表示しています。<br>建物を選んで配置・移動できます。</div>';
      }, 1500);
    }
    if (updateHash) history.replaceState(null, "", "#" + v);
    window.dispatchEvent(new CustomEvent("hk-view-change",{detail:v}));
    if (previousView !== v && (["howto","privacy","operator"].includes(previousView) || ["howto","privacy","operator"].includes(v))) window.scrollTo(0, 0);
  }
  function setEra(era) {
    if (!ds[era]) return;
    state.era = era;
    $("practiceFilter").value = "new";
    save();
    $("chapterFilter").innerHTML =
      '<option value="all">すべての章</option>' +
      Object.keys(ds[era].chapters)
        .map((ch) => `<option>${E(ch)}</option>`)
        .join("");
    renderStats();
    rebuildQueue();
    renderCards();
    if (view === "timeline") renderTimeline();
  }
  function openDialog(title, html) {
    $("dialogTitle").textContent = title;
    $("dialogBody").innerHTML = html;
    if (!$("dialog").open) $("dialog").showModal();
  }
  $("redeemCodeBtn").onclick = () => {
    openDialog("コードを入力", '<form id="redeemCodeForm"><label for="redeemCodeInput">コードを入力してね</label><div class="input-row"><input id="redeemCodeInput" type="password" inputmode="numeric" autocomplete="off" maxlength="16" aria-describedby="redeemCodeStatus" required><button class="primary" type="submit">受け取る</button></div><p id="redeemCodeStatus" role="status" aria-live="polite"></p><p class="small muted">繰り返し受け取れる特典と、一度限りの特典があります。一度限りの受け取り記録はこのブラウザに保存されます。</p></form>');
    $("redeemCodeInput").focus();
  };
  $("dialogBody").addEventListener("submit", (e) => {
    if (e.target.id !== "redeemCodeForm") return;
    e.preventDefault();
    const form = e.target, input = form.querySelector("input"), button = form.querySelector("button"), status = form.querySelector('[role="status"]');
    if (button.disabled) return;
    const code = input.value.normalize("NFKC").trim(), repeat = code === "9836478597", amount = repeat ? "1"+"0".repeat(68) : code === "2026" ? 50000 : code === "1940" ? 20 : 0;
    if(!amount&&/^\d{8}$/.test(code)&&window.HKAdmin){
      input.disabled=button.disabled=true;status.textContent='コードを確認しています…';
      window.HKAdmin.claim(code).then(()=>{
        input.value='';if(!form.isConnected)return;button.textContent='管理者になりました';status.textContent='管理者権限を付与しました。';const link=document.createElement('a');link.href='./wealth-ranking.html#admin';link.textContent='管理画面を開く →';link.className='primary';status.append(document.createElement('br'),link);notify('管理者権限を付与しました。');
      }).catch(error=>{if(form.isConnected){input.disabled=button.disabled=false;status.textContent=window.HKAdmin.errorText(error);}});
      return;
    }
    if (!amount) {
      status.textContent = "コードが違うよ。もう一度入力してね。";
      input.focus();
      return;
    }
    input.disabled = button.disabled = true;
    status.textContent = "受け取り中…";
    const success = result => {
      save(); renderStats();
      const credited = repeat ? result.credited : amount, capped = repeat && M.cmp(credited,amount)<0;
      const message = M.cmp(credited,0)===0 ? "所持金は上限の9999無量大数です。" : M.format(credited)+"両ゲット！"+(repeat ? "このコードは何度でも使えます。"+(capped ? "所持金は上限の9999無量大数です。" : "") : code === "2026" ? "この特典は1プレイヤーにつき1回です。" : "町づくりに使ってね。");
      if (form.isConnected) {
        status.textContent = message;
        button.textContent = repeat ? "もう一度受け取る" : "受け取りました";
        if(repeat) input.disabled = button.disabled = false;
      }
      notify(M.cmp(credited,0)>0 ? "＋"+M.format(credited)+"両ゲット！" : message);
    }, failure = error => {
      if (form.isConnected) {
        if (error.message === "code-used") {
          status.textContent = "このコードは受け取り済みです。1プレイヤーにつき1回だけ受け取れます。";
          button.textContent = "受け取り済み";
          return;
        }
        input.disabled = button.disabled = false;
        status.textContent = "両を保存できませんでした。もう一度お試しください。";
      }
    };
    if (repeat || code === "2026") W.redeem(code, success, failure);
    else W.adjust(amount, success, failure);
  });
  function detail(r, fromCard = true) {
    if (!r) return;
    if(fromCard && got(r)) recordActivity("read",{id:r.id});
    openDialog(
      "歴史カード",
      `<div class="detail-year ${r.dateLabel ? "period-date" : ""}">${E(C.dateValue(r))}<small>${C.dateSuffix(r)}</small></div><span class="chip">${E(ds[r.era].title)} · ${E(r.chapter)}</span><h3 class="detail-title">${r.titleHTML}</h3><p class="detail-reading">こたえ：${E(r.answers.join("・"))}</p><p class="detail-text">${E(r.text)}</p>${r.source ? `<a href="${E(r.source)}" target="_blank" rel="noopener">資料で詳しく読む</a>` : ""}${fromCard || !got(r) ? `<div class="dialog-actions"><button class="primary" data-practice="${E(r.id)}">${got(r) ? "この問題を解き直す" : "この問題に挑戦"}</button></div>` : '<p class="muted">解き直すときは、時代カードをタップしてね。</p>'}`,
    );
  }
  let shopQuantity = 1, shopCategory = "all";
  const validQuantity = n => Number.isInteger(n) && n >= 1 && n <= 100;
  function updateShopQuantity() {
    const quantity=Number($("shopQuantity").value);shopQuantity=quantity;
    $("shopQuantityHint").textContent=validQuantity(quantity)?"建物は1個ずつ好きな場所に配置。置いた分だけ支払い、住民はまとめて迎えます。":"数量は1〜100の整数で選んでね。";
    for(const item of C.items){
      const button=$("dialogBody").querySelector(`[data-buy="${item.id}"]`), total=$("dialogBody").querySelector(`[data-shop-total="${item.id}"]`);
      if(!button)continue;
      const cost=item.price*quantity, limit=item.cat==="resident"&&state.residents.length+quantity>100, short=M.cmp(cost,W.snapshot().balance)>0;
      total.textContent=validQuantity(quantity)?"合計 "+M.format(cost)+"両":"合計 —";
      button.disabled=walletPurchase||!validQuantity(quantity)||short||limit;
      button.textContent=!validQuantity(quantity)?"数量を選んでね":limit?"住民は100人まで":short?"両が足りない":item.cat==="resident"?quantity+"人を迎える":quantity+"個を配置";
    }
  }
  function sengokuRewardShop() {
    if (!window.HKSengokuTown?.available()) return "";
    const placed = state.city.some(b => b.type === "unificationCastle");
    return `<article class="sengoku-town-reward"><span aria-hidden="true">🏯</span><div><small>戦国天下統一 · 永久報酬</small><h3>天下統一城</h3><p>47地域を制覇した、あなたの一城。6×6マス・設置は無料。リボーン後も残ります。</p><button data-place-sengoku-castle ${placed ? "disabled" : ""}>${placed ? "町に設置済み" : "特別報酬を配置する"}</button></div></article>`;
  }
  function shop(cat = shopCategory) {
    shopCategory=cat;
    openDialog(
      "町づくりショップ",
      `${sengokuRewardShop()}<p>所持金 <b>${M.format(state.money)}両</b> · はじめての正解は、選択で10両・入力で2倍の20両！</p><div class="shop-bulk"><label for="shopQuantity">まとめ買いの数量 <input id="shopQuantity" type="number" min="1" max="100" step="1" inputmode="numeric" value="${validQuantity(shopQuantity)?shopQuantity:1}"></label><div><button data-shop-quantity="1">1個</button><button data-shop-quantity="5">5個</button><button data-shop-quantity="10">10個</button></div><p id="shopQuantityHint">建物は1個ずつ好きな場所に配置。置いた分だけ支払い、住民はまとめて迎えます。</p></div><div class="town-tools"><button data-shopcat="all" class="${cat === "all" ? "active" : ""}">すべて</button><button data-shopcat="building" class="${cat === "building" ? "active" : ""}">建物</button><button data-shopcat="nature" class="${cat === "nature" ? "active" : ""}">自然</button><button data-shopcat="infrastructure" class="${cat === "infrastructure" ? "active" : ""}">道・橋</button><button data-shopcat="resident" class="${cat === "resident" ? "active" : ""}">住民</button></div><div class="shop-grid">${C.items
        .filter((i) => !i.reward && (cat === "all" || cat === i.cat))
        .map(
          (i) =>
            `<article class="shop-item"><span aria-hidden="true">${i.icon}</span><h3>${i.name}</h3><small>1${i.cat==="resident"?"人":"個"} ${i.price}両${i.cat !== "resident" ? " · " + i.width + "×" + i.depth + "マス" : ""}</small><strong data-shop-total="${i.id}"></strong><button data-buy="${i.id}">選んで購入</button>${i.credit ? `<small><a href="./Credits.html#${E(i.credit)}" target="_blank" rel="noopener">モデルの作者・ライセンス</a></small>` : ""}</article>`,
        )
        .join("")}</div>`,
    );
    $("shopQuantity").oninput=updateShopQuantity;
    updateShopQuantity();
  }
  function renderTown() {
    $("townExtent").textContent = C.town.width + "×" + C.town.height + "マス · " + (C.town.width * C.town.height).toLocaleString("ja-JP") + "マスの町";
    $("placeX").max = C.town.width; $("placeY").max = C.town.height;
    $("buildingCount").textContent = "建物 " + state.city.length + " 個 · 住民 " + state.residents.length + " 人";
    renderResidents();
    $("townBuildings").innerHTML = state.city.length
      ? state.city
          .map((b) => {
            const item = C.items.find((i) => i.id === b.type);
            const f = C.footprint(b);
            return `<div class="building-item"><span>${item.icon} ${item.name}<small>${f.width}×${f.depth}マス · 横 ${b.x + 1} · 縦 ${b.y + 1}</small></span><button data-move="${E(b.id)}">移動</button><button data-rotate="${E(b.id)}">回転</button><button data-delete="${E(b.id)}">削除</button></div>`;
          })
          .join("")
      : '<div class="empty">まだ建物がないよ。クイズに正解して、ショップで選んでみよう！</div>';
    if (!$("townGrid").hidden) renderGrid();
    window.dispatchEvent(new CustomEvent("hk-town-change"));
  }
  function renderGrid() {
    const occupied = new Map(), highlighted = new Set(), g = C.gridStyle;
    for (const b of state.city) for (const c of C.occupiedCells(b)) occupied.set(c.x + "," + c.y, b);
    const valid = pending && C.canPlace(state.city, pending.x, pending.y, pending.id, pending.type, pending.rot);
    if (pending) for (const c of C.occupiedCells(pending)) highlighted.add(c.x + "," + c.y);
    let html = `<div class="grid-map ${pending ? "placing" : ""}" role="group" aria-label="町の配置マス" style="--town-columns:${C.town.width};--town-cell:${g.cell}px;--town-gap:${g.gap}px">`;
    for (let y = 0; y < C.town.height; y++)
      for (let x = 0; x < C.town.width; x++) {
        const k = x + "," + y, b = occupied.get(k), item = b && C.items.find((i) => i.id === b.type);
        html += `<button class="grid-cell ${b ? "occupied" : ""} ${highlighted.has(k) ? valid ? "pending" : "pending blocked" : ""}" data-cell="${k}" aria-label="横${x + 1} 縦${y + 1}${item ? " " + item.name + "の敷地" : " 空き地"}"></button>`;
      }
    for (const b of state.city) {
      const f = C.footprint(b), item = C.items.find((i) => i.id === b.type);
      html += `<button class="map-building ${f.width * f.depth === 1 ? "compact" : ""} type-${b.type}" data-building="${E(b.id)}" style="left:${b.x * g.pitch}px;top:${b.y * g.pitch}px;width:${f.width * g.pitch - g.gap}px;height:${f.depth * g.pitch - g.gap}px" aria-label="${item.name} ${f.width}×${f.depth}マス 横${b.x + 1} 縦${b.y + 1}"><span aria-hidden="true">${item.icon}</span><small>${item.name}<br>${f.width}×${f.depth}</small></button>`;
    }
    html += '<div id="residentMapLayer" aria-hidden="true"></div><div id="townEventMapLayer" aria-hidden="true"></div></div>';
    $("townGrid").innerHTML = html;
    updateResidentMap(residentEngine?.snapshot() || []);
    eventMapSignature="";renderTownEventMap();
  }
  let walletPurchase = false;
  function walletError(error) {
    if (error?.message === "purchase-cancelled") return;
    if (error?.message === "insufficient") { renderStats(); notify("両が足りないよ。残高を確認してね。"); return; }
    $("saveWarning").hidden = false; notify("両の更新ができませんでした。ブラウザの保存設定を確認してね。");
  }
  function addResident(type="farmer", quantity=1) {
    const residentType=C.items.find(i=>i.cat==="resident" && i.id===type);
    if(!residentType) return;
    if (walletPurchase || !validQuantity(quantity)) return;
    state.money = W.snapshot().balance;
    const cost=residentType.price*quantity;
    if (!residentEngine || M.cmp(state.money,cost)<0) { notify(residentType.name+"を"+quantity+"人迎えるには"+cost+"両が必要だよ。"); return; }
    if (state.residents.length+quantity > 100) { notify("この町の住民は100人までです。"); return; }
    residentEngine.sync(state.residents, state.city);
    const findSpawns=()=>{
      residentEngine.sync(state.residents,state.city);
      const cells=[];
      for(let y=0;y<C.town.height;y++)for(let x=0;x<C.town.width;x++)if(residentEngine.free(x,y))cells.push({x,y});
      cells.sort((a,b)=>(Math.abs(a.x-C.town.width/2)+Math.abs(a.y-C.town.height/2))-(Math.abs(b.x-C.town.width/2)+Math.abs(b.y-C.town.height/2)));
      return cells.slice(0,quantity);
    };
    let spawns=findSpawns();
    if (spawns.length<quantity) { notify("住民が歩ける空きマスをつくってね。"); return; }
    walletPurchase = true;
    W.buy(cost, () => {spawns=findSpawns();return state.residents.length+quantity<=100&&spawns.length===quantity;}, () => {
      walletPurchase = false;
      const newcomers=spawns.map(spawn=>({id:crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random(),type,x:spawn.x,y:spawn.y}));
      state.residents.push(...newcomers);
      save(); renderStats(); $("dialog").close(); setView("town");
      notify(residentType.name+"を"+quantity+"人迎えたよ！"+cost+"両 · 暮らしを眺めよう。"); watchResident(newcomers[0].id);
    }, error => { walletPurchase = false; walletError(error); });
  }
  function dismissResident(id) {
    const resident = state.residents.find((r) => r.id === id);
    if (!resident) return;
    state.residents = state.residents.filter((r) => r.id !== id); save(); renderTown();
    notify("住民が町を出ました。", () => {
      if (!state.residents.some((r) => r.id === id) && state.residents.length < 100) { state.residents.push(resident); save(); renderTown(); }
    });
  }
  function watchResident(id) {
    if (!state.residents.some((r) => r.id === id)) return;
    $("town3d").click();
    window.dispatchEvent(new CustomEvent("hk-resident-watch", { detail: id }));
    const actor = residentEngine?.snapshot().find((r) => r.id === id);
    if (!window.HKTownReady && actor) $("townGrid").querySelector(`[data-cell="${Math.round(actor.x)},${Math.round(actor.y)}"]`)?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }
  function renderResidents() {
    if (!residentEngine) return;
    residentEngine.sync(state.residents, state.city);
    $("residentCount").textContent = state.residents.length + "人";
    $("residentPause").disabled = !state.residents.length;
    $("residentList").innerHTML = state.residents.length ? state.residents.map((r, i) => {
      const role=C.items.find(item=>item.id===(r.type || "farmer"));
      return `<div class="resident-item"><span class="resident-avatar" aria-hidden="true">${role.icon}</span><div><b>${role.name} ${i + 1}</b><small data-resident-status="${E(r.id)}"></small></div><button data-watch-resident="${E(r.id)}">${role.name}を見る</button><button data-dismiss-resident="${E(r.id)}" class="text-button">帰す</button></div>`;
    }).join("") : '<p class="muted small">ショップの「住民」から、農民・商人・武士・僧侶を各10両で迎えられるよ。</p>';
    updateResidentUI(residentEngine.snapshot()); startResidentLoop();
  }
  function updateResidentUI(actors) {
    $("residentList").querySelectorAll("[data-resident-status]").forEach((el) => {
      const actor = actors.find((a) => a.id === el.dataset.residentStatus);
      if (actor) el.textContent = (actor.phase === "walk" ? "🚶" : actor.icon) + " " + actor.text;
    });
  }
  function updateResidentMap(actors) {
    const layer = $("residentMapLayer");
    if (!layer || $("townGrid").hidden) return;
    const ids = new Set(actors.map((a) => a.id));
    for (const el of [...layer.children]) if (!ids.has(el.dataset.person)) el.remove();
    for (const actor of actors) {
      let el = [...layer.children].find((e) => e.dataset.person === actor.id);
      if (!el) { el = document.createElement("span"); el.className = "map-resident"; el.dataset.person = actor.id; layer.append(el); }
      el.textContent = (C.items.find(i=>i.id===actor.type)?.icon || "👨‍🌾") + (actor.phase === "walk" ? "" : actor.icon);
      el.style.transform = `translate(${C.gridStyle.cell / 2 + actor.x * C.gridStyle.pitch}px,${C.gridStyle.cell / 2 + actor.y * C.gridStyle.pitch}px)`;
      el.title = actor.text;
    }
  }
  function startResidentLoop() {
    if (residentFrame !== null || !residentEngine || view !== "town" || residentPaused || document.hidden || !state.residents.length) return;
    residentLastTime = null;
    const frame = (time) => {
      residentFrame = null;
      if (view !== "town" || residentPaused || document.hidden || !state.residents.length) return;
      if (residentLastTime === null) residentLastTime = time;
      if (time - residentLastTime >= 32) {
        const actors = residentEngine.tick((time - residentLastTime) / 1000); residentLastTime = time;
        window.dispatchEvent(new CustomEvent("hk-residents-frame", { detail: actors }));
        updateResidentMap(actors);
        if (time - residentLastUI > 400) { updateResidentUI(actors); residentLastUI = time; }
      }
      residentFrame = requestAnimationFrame(frame);
    };
    residentFrame = requestAnimationFrame(frame);
  }
  $("residentPause").onclick = () => {
    residentPaused = !residentPaused; residentLastTime = null; $("residentPause").textContent = residentPaused ? "動きを再開" : "動きを止める";
    $("residentPause").setAttribute("aria-pressed", String(residentPaused)); startResidentLoop();
  };
  document.addEventListener("visibilitychange", () => { residentLastTime = null; startResidentLoop(); });
  function startPlacement(type, id = null, quantity = 1, batch = null) {
    $("dialog").close(); setView("town");
    const item = C.items.find(i => i.id === type), building = id && state.city.find(b => b.id === id);
    state.money = W.snapshot().balance;
    if (!item || !validQuantity(quantity)) return;
    if (item.reward && !id && (!window.HKSengokuTown?.available() || quantity !== 1 || state.city.some(b => b.type === type))) { notify("天下統一の報酬は、町に1城まで設置できます。"); return; }
    if (!id && M.cmp(state.money,item.price * quantity)<0) { notify("残りの配置に必要な両が足りないよ。数量を選び直してね。"); return; }
    const rot = building?.rot ?? batch?.rot ?? 0;
    const cell = building || C.findPlot(state.city, type, rot, batch?.preferred);
    if (!cell) { notify("この建物が入る空き地がないよ。残りの分の両は引かれていません。"); return; }
    pending = { type, id, rot, x: cell.x, y: cell.y, remaining: quantity, total: batch?.total || quantity, placed: batch?.placed || 0 };
    $("placement").hidden = false;
    $("placeX").value = cell.x + 1; $("placeY").value = cell.y + 1;
    updatePlacement();
    $("placement").scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  function updatePlacement() {
    if (!pending) return;
    pending.x = Number($("placeX").value) - 1; pending.y = Number($("placeY").value) - 1;
    const f = C.footprint(pending), item = C.items.find(i => i.id === pending.type), valid = C.canPlace(state.city, pending.x, pending.y, pending.id, pending.type, pending.rot);
    const step = pending.placed + 1, bulk = !pending.id && pending.total > 1;
    $("placementTitle").textContent = item.name + (pending.id ? "を移動" : item.reward ? "を配置 · 特別報酬・無料" : "を配置 · " + step + " / " + pending.total + "個 · 1個 " + item.price + "両");
    $("placeConfirm").textContent = bulk ? step + "個目をここに置く" : "ここに置く";
    $("placeCancel").textContent = bulk ? "残りの配置をやめる" : "キャンセル";
    $("placeConfirm").disabled = !valid || walletPurchase;
    $("placementHint").textContent = valid
      ? f.width + "×" + f.depth + "マス · 横 " + (pending.x + 1) + " · 縦 " + (pending.y + 1) + (bulk ? " · あと" + pending.remaining + "個。1個ずつ好きな場所を選んでね。" : " から置きます。")
      : "建物が町の中の空き地に入るよう、場所や向きを変えてね。";
    if (!$("townGrid").hidden) renderGrid();
    window.dispatchEvent(new CustomEvent("hk-placement", { detail: pending }));
  }
  function cancelPlacement() {
    pending = null;
    $("placement").hidden = true;
    window.dispatchEvent(new CustomEvent("hk-placement", { detail: null }));
    renderTown();
  }
  function commitPlacement() {
    if (!pending || walletPurchase) return;
    const p = pending, item = C.items.find(i => i.id === p.type);
    if (!C.canPlace(state.city, p.x, p.y, p.id, p.type, p.rot)) { updatePlacement(); return; }
    if (p.id) {
      const b = state.city.find(b => b.id === p.id); if (!b) return;
      Object.assign(b, { x: p.x, y: p.y, rot: p.rot }); save(); renderStats(); cancelPlacement(); notify(item.name + "を移動したよ！"); return;
    }
    if (item.reward) { commitSengokuCastle(p, plotForReward(p), JSON.stringify(p)); return; }
    // Confirm just this chosen plot; cancellation or edits before the wallet lock spend nothing.
    const plot = { type: p.type, x: p.x, y: p.y, rot: p.rot }, signature = JSON.stringify(p);
    walletPurchase = true; $("placeConfirm").disabled = true;
    W.buy(item.price, () => pending === p && JSON.stringify(p) === signature && C.canPlace(state.city, p.x, p.y, p.id, p.type, p.rot), () => {
      walletPurchase = false;
      state.city.push({ id: crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random(), type: plot.type, x: plot.x, y: plot.y, rot: plot.rot });
      save(); renderStats(); cancelPlacement();
      if (p.remaining > 1) {
        const f = C.footprint(p);
        startPlacement(p.type, null, p.remaining - 1, { total: p.total, placed: p.placed + 1, rot: p.rot, preferred: { x: p.x + f.width, y: p.y } });
        if (pending) notify(item.name + "を置いたよ！あと" + (p.remaining - 1) + "個。次の場所を選んでね。");
      } else notify(item.name + "を" + p.total + "個置いたよ！");
    }, error => { walletPurchase = false; updatePlacement(); walletError(error); });
  }
  function plotForReward(p) { return {type:p.type,x:p.x,y:p.y,rot:p.rot}; }
  async function commitSengokuCastle(p,plot,signature) {
    walletPurchase=true; $("placeConfirm").disabled=true;
    const work=()=>{
      window.HKAccountSync?.assertActive();
      if (!window.HKSengokuTown?.available() || pending!==p || JSON.stringify(p)!==signature) throw Error("purchase-cancelled");
      const city=JSON.parse(localStorage.getItem("city_v1")||"[]");
      if (!Array.isArray(city) || city.some(b=>b.type==="unificationCastle") || !C.canPlace(city,plot.x,plot.y,null,plot.type,plot.rot)) throw Error("purchase-cancelled");
      const next=[...city,{id:"sengoku-unification-castle",...plot}];
      localStorage.setItem("city_v1",JSON.stringify(next)); state.city=next; save();
    };
    try {
      let entered=false;
      try { if(navigator.locks?.request) await navigator.locks.request("historykids-wallet",()=>{entered=true;work();}); else {entered=true;work();} }
      catch(error) { if(!entered&&["SecurityError","NotSupportedError"].includes(error?.name))work();else throw error; }
      walletPurchase=false;renderStats();cancelPlacement();notify("天下統一城を置いたよ！天下人の証は、リボーンしても残ります。");
    } catch(error) {walletPurchase=false;updatePlacement();walletError(error);}
  }
  function deleteBuilding(id) {
    const b = state.city.find((b) => b.id === id);
    if (!b) return;
    if (pending?.id === id) cancelPlacement();
    state.city = state.city.filter((b) => b.id !== id);
    save();
    renderTown();
    notify("建物を削除したよ。", () => {
      if (C.canPlace(state.city, b.x, b.y, null, b.type, b.rot)) {
        state.city.push(b);
        save();
        renderTown();
        notify("建物を元に戻したよ。");
      } else notify("元の場所に建物があるため戻せません。");
    });
  }
  function settings() {
    openDialog(
      "記録・設定",
      `<div class="settings-row"><h3>記録の保存</h3><p>ゲストの記録はこのブラウザに保存されます。アカウントへログインすると、カード・両・町・リボーン回数を保存して、別の端末でも続けられます。</p><p>両と成金スコアの上限は9999無量大数。表示は上位3単位までですが、値は1両単位で保存されます。</p></div><div class="settings-row"><p><a href="./account.html">ログイン・アカウントの管理 →</a></p><h3>最初から遊ぶ</h3><p>すべての時代のカード・復習記録・両・町・リボーン回数が初期化されます。一度限りの特典の受け取り記録は残ります。</p><button id="resetRequest">記録をリセット</button></div>`,
    );
  }
  document.addEventListener("click", (e) => {
    const guideLink = e.target.closest("a[data-guide-target]");
    if (guideLink) {
      e.preventDefault();
      const target = document.getElementById(guideLink.dataset.guideTarget);
      target?.scrollIntoView({behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start"});
      return;
    }
    if(e.target.closest("[data-privacy-link]")){e.preventDefault();$("dialog").close();setView("privacy");return;}
    if(e.target.closest("[data-operator-link]")){e.preventDefault();$("dialog").close();setView("operator");return;}
    const b = e.target.closest("button");
    if (!b) return;
    if(b.hasAttribute("data-contact-open")){$("contactBtn").click();return;}
    if(b.dataset.startMission) {startMission(b.dataset.startMission);return;}
    if(b.dataset.claimMission) {b.disabled=true;recordActivity("claim",{id:b.dataset.claimMission,day:b.dataset.missionDate});return;}
    if(b.dataset.eventWatch) {$("town3d").click();window.dispatchEvent(new CustomEvent("hk-event-watch"));$("townCanvas").scrollIntoView({behavior:"smooth",block:"center"});return;}
    if(b.dataset.eventQuiz || b.dataset.eventNext) {openEventQuiz();return;}
    if(b.dataset.eventAnswer) {answerEvent(b.dataset.eventAnswer,b);return;}
    if (b.dataset.view) {
      setView(b.dataset.view);
      return;
    }
    if (b.dataset.era) {
      setEra(b.dataset.era);
      return;
    }
    if (b.dataset.mode) {
      mode = b.dataset.mode;
      document.querySelectorAll("[data-mode]").forEach((a) => {
        a.classList.toggle("active", a === b);
        a.setAttribute("aria-pressed", a === b);
      });
      renderQuestion();
      return;
    }
    if (b.dataset.answer) {
      check(b.dataset.answer, b);
      return;
    }
    if (b.dataset.card) {
      const r = records.find((r) => r.id === b.dataset.card);
      if (!r) return;
      if (got(r)) detail(r);
      else {
        setEra(r.era);
        rebuildQueue(r.id);
        setView("learn");
        $("quizPanel").scrollIntoView({ block: "center" });
      }
      return;
    }
    if (b.dataset.detail) {
      detail(records.find((r) => r.id === b.dataset.detail), false);
      return;
    }
    if (b.dataset.practice) {
      const r = records.find((r) => r.id === b.dataset.practice);
      if (!r) return;
      $("dialog").close();
      setEra(r.era);
      if (got(r)) { cardPractice = r; renderQuestion(); }
      else rebuildQueue(r.id);
      setView("learn");
      $("quizPanel").scrollIntoView({ block: "center" });
      return;
    }
    if (b.dataset.shopcat) {
      shop(b.dataset.shopcat);
      return;
    }
    if(b.dataset.shopQuantity){$("shopQuantity").value=b.dataset.shopQuantity;updateShopQuantity();return;}
    if (C.items.some(i=>i.cat==="resident" && i.id===b.dataset.buy)) { addResident(b.dataset.buy,shopQuantity); return; }
    if (b.dataset.watchResident) { watchResident(b.dataset.watchResident); return; }
    if (b.dataset.dismissResident) { dismissResident(b.dataset.dismissResident); return; }
    if (b.hasAttribute("data-place-sengoku-castle")) { startPlacement("unificationCastle",null,1); return; }
    if (b.dataset.buy) {
      startPlacement(b.dataset.buy,null,shopQuantity);
      return;
    }
    if (b.dataset.cell) {
      const [x, y] = b.dataset.cell.split(",").map(Number);
      if (pending) {
        $("placeX").value = x + 1;
        $("placeY").value = y + 1;
        updatePlacement();
      } else {
        const item = state.city.find((a) => C.containsCell(a, x, y));
        if (item) buildingDetail(item.id);
        else notify("ショップで建物を選んでから、置く場所を決めてね。");
      }
      return;
    }
    if (b.dataset.move) {
      const a = state.city.find((a) => a.id === b.dataset.move);
      if (a) startPlacement(a.type, a.id);
      return;
    }
    if (b.dataset.building) { buildingDetail(b.dataset.building); return; }
    if (b.dataset.delete) {
      deleteBuilding(b.dataset.delete);
      return;
    }
    if (b.dataset.rotate) {
      const a = state.city.find((a) => a.id === b.dataset.rotate);
      if (a) {
        const rot = ((a.rot || 0) + 90) % 360;
        if (!C.canPlace(state.city, a.x, a.y, a.id, a.type, rot)) { notify("回転すると敷地が重なります。「移動」から向きと場所を選んでね。"); return; }
        a.rot = rot;
        save();
        renderTown();
      }
      return;
    }
  });
  function buildingDetail(id) {
    const b = state.city.find((a) => a.id === id);
    if (!b) return;
    const item = C.items.find((a) => a.id === b.type);
    openDialog(
      item.icon + " " + item.name,
      `<p>${C.footprint(b).width}×${C.footprint(b).depth}マスの敷地 · 横 ${b.x + 1} · 縦 ${b.y + 1}</p><div class="dialog-actions"><button data-move="${E(id)}">場所を変える</button><button data-rotate="${E(id)}">90度回転</button><button data-delete="${E(id)}">削除</button></div>`,
    );
  }
  $("answerForm").onsubmit = (e) => {
    e.preventDefault();
    if (!e.isComposing) check($("answerInput").value);
  };
  $("answerInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.isComposing) e.preventDefault();
  });
  $("prevBtn").onclick = () => moveQuestion(-1);
  $("nextBtn").onclick = () => moveQuestion(1);
  $("hintBtn").onclick = () => {
    const r = currentQuestion();
    if (!r) return;
    $("hintText").textContent =
      r.text +
      "（答えのはじめは「" +
      r.answers.map((a) => a[0]).join("・") +
      "」）";
    $("hintText").hidden = false;
  };
  $("practiceFilter").onchange = () => rebuildQueue();
  $("bookSearch").oninput = renderBook;
  $("chapterFilter").onchange = renderBook;
  $("cardFilter").onchange = renderBook;
  $("rubyBtn").onclick = () => {
    state.ruby = !state.ruby;
    save();
    renderStats();
  };
  $("walletBtn").onclick = () => shop();
  $("shopBtn").onclick = () => shop();
  $("dialogClose").onclick = () => $("dialog").close();
  $("dialog").addEventListener("click", (e) => {
    if (e.target === $("dialog")) {
      const r = $("dialog").getBoundingClientRect();
      if (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      )
        $("dialog").close();
    }
  });
  $("reviewBtn").onclick = () => {
    const first = records.find((r) => state.wrong[r.id] && !got(r));
    if (!first) {
      notify("間違えた問題はまだないよ。");
      return;
    }
    setEra(first.era);
    $("practiceFilter").value = "wrong";
    rebuildQueue();
    setView("learn");
  };
  $("placeX").oninput = updatePlacement;
  $("placeY").oninput = updatePlacement;
  $("placeRotate").onclick = () => { if (pending) { pending.rot = (pending.rot + 90) % 360; updatePlacement(); } };
  $("placeConfirm").onclick = commitPlacement;
  $("placeCancel").onclick = cancelPlacement;
  $("town2d").onclick = () => {
    $("townCanvas").hidden = true;
    $("townGrid").hidden = false;
    $("town2d").classList.add("active");
    $("town3d").classList.remove("active");
    $("town2d").setAttribute("aria-pressed", "true");
    $("town3d").setAttribute("aria-pressed", "false");
    renderGrid();
    $("townHelp").textContent = "町の地図を横・縦にスクロールできます。建物を選ぶと敷地をまとめて移動できます。";
  };
  $("town3d").onclick = () => {
    $("townCanvas").hidden = false;
    $("townGrid").hidden = true;
    $("townHelp").textContent = "指1本で回転、2本で拡大・移動。建物をタップすると操作できます。";
    $("town3d").classList.add("active");
    $("town2d").classList.remove("active");
    $("town3d").setAttribute("aria-pressed", "true");
    $("town2d").setAttribute("aria-pressed", "false");
    window.dispatchEvent(new CustomEvent("hk-town-open"));
    setTimeout(() => { if (view === "town" && !window.HKTownReady) $("town2d").click(); }, 1500);
  };
  $("cameraReset").onclick = () =>
    window.dispatchEvent(new CustomEvent("hk-camera-reset"));
  $("undoBtn").onclick = () => {
    const f = lastUndo;
    lastUndo = null;
    if (f) f();
  };
  $("settingsBtn").onclick = settings;
  $("mobileSettings").onclick = settings;
  $("aboutBtn").onclick = () => setView("operator");
  $("contactBtn").onclick = () =>
    openDialog(
      "お問い合わせ",
      '<p>ご意見・ご要望・誤字や歴史内容のご指摘は、こちらのフォームからお知らせください。</p><div class="dialog-actions"><a href="https://docs.google.com/forms/d/e/1FAIpQLSdHvqKAszs5j860tNIeesVlE83pMpP_qP9QrNLuJJaZ9g3h5Q/viewform" target="_blank" rel="noopener">お問い合わせフォームを開く</a></div><p class="contact-privacy-note">送信する情報の扱いについては、<a href="#privacy" data-privacy-link>プライバシーポリシー</a>をご確認ください。</p>',
    );
  $("dialogBody").addEventListener("click", (e) => {
    const id = e.target.id;
    if (id === "resetRequest")
      openDialog(
        "記録をリセットしますか？",
        '<p>カード、復習記録、両、町、リボーン回数がすべて消えます。この操作は元に戻せません。一度限りの特典の受け取り記録は残ります。</p><div class="dialog-actions"><button id="resetConfirm" class="primary">すべてリセットする</button><button id="resetCancel">やめる</button></div>',
      );
    if (id === "resetCancel") settings();
    if (id === "resetConfirm") {
      W.replace(0, () => {
      for (const era of Object.keys(ds)) state.got[era] = {};
      state.money = 0;
      state.city = [];
      state.residents = [];
      C.town.height = C.town.minHeight;
      state.wrong = {};
      save();
      $("dialog").close();
      cancelPlacement();
      renderStats();
      rebuildQueue();
      renderCards();
      notify("記録をリセットしたよ。");
      }, walletError);
    }
    if (e.target.dataset.delete) $("dialog").close();
  });
  window.addEventListener("hashchange", () =>
    setView(location.hash.slice(1), false),
  );
  window.addEventListener("hk-wallet-change", () => {
    state.money = W.snapshot().balance; renderStats();
    if (view === "town") renderTown();
    if ($("dialog").open && $("dialogBody").querySelector("[data-buy]")) shop();
  });
  window.addEventListener("hk-sengoku-reward",()=>{if($("dialog").open&&$("dialogBody").querySelector(".shop-bulk"))shop();});
  window.addEventListener("storage", e => {
    if (e.key !== "hk_wallet_v2" && e.key !== "money_v1") notify("別のタブで記録が更新されました。読み直すと反映されます。");
  });
  window.HK = {
    state,
    records,
    get townEvent() { const s=A?.summary(W.snapshot().activities);return s?.event && Date.now()<s.event.end ? s.event : null; },
    get pending() {
      return pending;
    },
    setCell(x, y) {
      if (!pending) return;
      $("placeX").value = x + 1;
      $("placeY").value = y + 1;
      updatePlacement();
    },
    buildingDetail,
    watchResident,
    get residentActors() { return residentEngine?.snapshot() || []; },
    notify,
  };
  const unresolved = W.snapshot().pending;
  if (unresolved && !["bitcoin","poker","horse"].includes(unresolved.game)) W.finish(unresolved.id, () => { renderStats(); }, walletError);
  const reviewParams = new URLSearchParams(location.search);
  if ((legacyTown && (state.city.length || state.residents.length)) || arrangedTown.moved) save();
  const reviewing = reviewParams.get("review") === "1";
  setEra(reviewing && ds[reviewParams.get("era")] ? reviewParams.get("era") : state.era);
  if (reviewing) { $("practiceFilter").value = "wrong"; rebuildQueue(); }
  setView(reviewing ? "learn" : location.hash.slice(1) || "learn", false);
  if(A) {
    setInterval(()=>{
      if(document.hidden) return;
      const s=A.summary(W.snapshot().activities);
      if(view==="town" && (!s.event || Date.now()>=s.nextEventAt)) recordActivity("town");
      else renderActivities();
    },1000);
  }
})();
