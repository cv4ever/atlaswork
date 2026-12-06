// Who's talking: welcome (W) and voice (V) mockups for the chat. Every frame renders from its own state, so each one
// can be typed into, answered and reset on its own. Plain DOM, no build: served as-is by the dev server.

const ATLAS = "/atlas.webp";
const crew = ["compass", "counsel", "forge", "helm", "hearth", "ledger", "muse", "quill"];
const domains = [["☀️", "Everyday"], ["🌿", "Health"], ["🏡", "Family"], ["💼", "Work"], ["💰", "Money"], ["📚", "Learning"]];
const seedMessages = () => [
  { id: 1, who: "you", t: "14:42", text: "How's it going?" },
  { id: 2, who: "atlas", t: "14:42", text: "Going well, Carlos. How's your Sunday going?", model: "GPT-6.2 Sol" },
  { id: 3, who: "you", t: "14:50", text: "Slow one. I still need to plan the week, and Mia's dentist is on Tuesday." },
  { id: 4, who: "you", t: "14:50", text: "Oh, and remind me to call the bank about the card." },
  { id: 5, who: "atlas", t: "14:51", text: "Done: the dentist is on Tuesday at 16:30, and the bank call sits on Monday morning. Shall I hold an hour tonight to plan the rest of the week?",
    answers: ["Yes, at 20:00", "Tomorrow morning"] },
];
const replies = ["Noted. I'll fold that into tonight's plan.", "Got it. That's on Monday's list now.", "Good to know. Anything else on your plate?"];

const icon = (name, cls = "") => `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
const esc = (text) => text.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
const clock = () => new Date().toTimeString().slice(0, 5);
/** Your face: your initial on your colour (X3 opens a menu from it), or a dashed ring while you have no picture. */
const me = (st = {}, cls = "") => st.meMode === "none"
  ? `<button type="button" class="face me none ${cls}" data-me aria-label="Add your picture">${icon("user", "s14")}</button>`
  : st.x === "x3" ? `<button type="button" class="face me ${cls}" data-me aria-label="You, Carlos: your picture">C</button>`
  : `<span class="face me ${cls}" role="img" aria-label="You, Carlos">C</span>`;
const atlasFace = (cls = "") => `<img class="face sq ${cls}" src="${ATLAS}" alt="Atlas" />`;

/** Each frame's state: which welcome and voice it shows, how wide, and its conversation. */
const frames = [];
function makeState(spec) {
  const messages = spec.slice ? seedMessages().slice(...spec.slice) : seedMessages();
  return { ...spec, written: spec.written ?? true, messages, nextId: 10, fresh: 0, typing: spec.pose === "seen", picked: "", other: false, noteOpen: false, duck: false, replyIndex: 0,
    menu: spec.menu ?? false, arrive: false };
}

/* ---------- Welcome ---------- */

function welcome(st) {
  if (st.w === "w1" && !st.written) return `
    <div class="hello">
      ${atlasFace("big wave")}
      <div>
        <p class="hello-hi">Hi Carlos</p>
        <p class="hello-q">What's on your plate this week?</p>
        <div class="starters">${["Plan my week", "Something's on my mind", "What can you do?"].map((s) => `<button type="button" data-say="${s}">${s}</button>`).join("")}</div>
      </div>
    </div>`;
  if (st.w === "w2") {
    const note = `
      <div class="note${st.written ? " floating" : ""}" ${st.written ? 'role="dialog" aria-label="Atlas\'s note"' : ""}>
        <span class="tape" aria-hidden="true"></span>
        <span class="postage">${atlasFace()}</span>
        <p class="note-hi">Hi Carlos, I'm Atlas.</p>
        <p>Tell me what's on your plate this week. A few lines is plenty, and I'll sort it into tasks for you to approve. Anything else can wait.</p>
        <div class="setup">
          <span class="lbl">Looking after</span>
          <span class="seeds">${domains.map(([emoji, name]) => `<span class="seed" title="${name}">${emoji}</span>`).join("")}</span>
          <span class="lbl">Crew</span>
          <span class="stackfaces">${crew.map((name) => `<img src="/agents/${name}.webp" alt="" title="${name[0].toUpperCase() + name.slice(1)}" />`).join("")}</span>
        </div>
      </div>`;
    if (!st.written) return note;
    return `<button type="button" class="dogear${st.noteOpen ? " open" : ""}" data-note aria-expanded="${st.noteOpen}" aria-label="Atlas's note">
        <span class="dogear-face">${atlasFace()}</span></button>${st.noteOpen ? note : ""}`;
  }
  if (st.w === "w3" && !st.written) return `<div class="sprig" aria-hidden="true"></div>`;
  return "";
}

/* ---------- Voices ---------- */

function turnsOf(messages) {
  const out = [];
  for (const message of messages) {
    const last = out.at(-1);
    if (last && last.who === message.who) last.items.push(message);
    else out.push({ who: message.who, items: [message] });
  }
  return out;
}

function answers(st, message) {
  if (!message.answers) return "";
  const last = st.messages.findLast((item) => item.who === "atlas");
  if (message !== last) return "";
  if (st.picked) return `<div class="answers"><span class="pill picked">${icon("check", "s14")}${esc(st.picked)}</span></div>`;
  return `<div class="answers">${message.answers.map((a) => `<button type="button" class="pill" data-pick="${a}">${a}</button>`).join("")}
    <button type="button" class="pill else" data-else>Something else</button></div>`;
}

const bubble = (st, message, cls = "b") => `<p class="${cls}${message.id === st.fresh ? " fresh" : ""}">${esc(message.text)}</p>`;
const seenAfter = (st, turn) => {
  const lastYou = st.messages.findLast((item) => item.who === "you");
  return turn.items.includes(lastYou) && (st.typing || st.messages.at(-1).who === "atlas");
};

/** X3: what your face opens. */
const meMenu = () => `
  <span class="me-menu" role="menu">
    <span class="me-head"><span class="face me big-me">C</span><span><b>Carlos</b><small>Your picture marks your messages</small></span></span>
    <button type="button" role="menuitem">${icon("square-pen", "s14")}Change picture</button>
    <button type="button" role="menuitem">${icon("user", "s14")}Open your profile</button>
  </span>`;

/** X4: the earlier conversation, as today's full-width rule or as a tab hanging from the header. */
function previous(st) {
  if (st.prev === "rule") return `<div class="prev-rule"><span>${icon("chevron-up", "s14")}Previous: <b>How's it going?</b> · 14:42</span></div>`;
  if (st.prev === "tab") return `<button type="button" class="prev-tab">${icon("chevron-up", "s14")}<span>Previous</span><b>How's it going?</b><small>14:42</small></button>`;
  return "";
}

/** The extras' frames: each pair or storyboard shows one extra on W1 and V1. */
const extras = {
  x1: [
    { slice: [1, 4], pose: "sent", narrow: true, short: true, caption: "<b>1 · You send.</b> No one has it yet." },
    { slice: [1, 4], pose: "arriving", narrow: true, short: true, caption: "<b>2 · Atlas's face drops</b> from his last turn and nods once." },
    { slice: [1, 4], pose: "seen", narrow: true, short: true, caption: "<b>3 · Seen,</b> while he writes." },
    { caption: "<b>Live:</b> type a message and press Enter to watch Atlas's face arrive under it." },
  ],
  x2: [
    { slice: [0, 4], times: "always", short: true, caption: "<b>Without X2:</b> every turn shows its time." },
    { slice: [0, 4], hoverTurn: 1, short: true, caption: "<b>With X2:</b> only the turn you point at shows its time (here Atlas's reply). Live: point at any turn." },
  ],
  x3: [
    { menu: true, short: true, caption: "<b>Click your face:</b> change your picture or open your profile. Live: click any of your faces." },
    { meMode: "none", short: true, caption: "<b>No picture yet:</b> a dashed ring, and once, after your first send, a hint." },
  ],
  x4: [
    { slice: [0, 2], prev: "rule", short: true, caption: "<b>Today:</b> Previous is a rule across the whole transcript." },
    { slice: [0, 2], prev: "tab", short: true, caption: "<b>With X4:</b> a small tab hanging from the header; the day is the first divider." },
  ],
};

const voices = {
  v1(st) {
    const lastYou = turnsOf(st.messages).findLastIndex((turn) => turn.who === "you");
    return turnsOf(st.messages).map((turn, i) => {
      const first = turn.items[0];
      const hover = st.hoverTurn === i ? " hover" : "";
      if (turn.who === "atlas") return `
        <div class="t1 atlas${hover}">
          ${atlasFace(st.nod === first.id ? "nod" : "")}
          <div class="stack">
            <div class="line"><b>Atlas</b>${first.model ? `<span class="stamp">on ${first.model}</span>` : ""}<time>${first.t}</time></div>
            ${turn.items.map((m) => bubble(st, m) + answers(st, m)).join("")}
          </div>
        </div>`;
      const seen = st.pose ? st.pose !== "sent" && i === lastYou : seenAfter(st, turn);
      const pose = st.pose === "arriving" ? " arriving" : st.arrive ? " arrive" : "";
      return `
        <div class="t1 you${hover}">
          <div class="stack">
            <div class="line"><time>${first.t}</time></div>
            ${turn.items.map((m) => bubble(st, m)).join("")}
            ${seen || (st.meMode === "none" && i === lastYou) ? `<span class="under">
              ${st.meMode === "none" && i === lastYou ? `<button type="button" class="me-hint" data-me>${icon("user", "s12")}Add your picture</button>` : ""}
              ${seen ? `<span class="seen${pose}">${atlasFace("tiny")}<span>Seen</span></span>` : ""}</span>` : ""}
          </div>
          <span class="me-slot">${me(st)}${st.menu && i === lastYou ? meMenu() : ""}</span>
        </div>`;
    }).join("");
  },
  v2(st) {
    return turnsOf(st.messages).map((turn, i) => {
      const first = turn.items[0];
      const tilt = i % 2 ? "tilt-r" : "tilt-l";
      const fresh = turn.items.some((m) => m.id === st.fresh) ? " fresh" : "";
      if (turn.who === "atlas") return `
        <article class="slip atlas ${tilt}${fresh}">
          <span class="postage">${atlasFace()}</span>
          ${turn.items.map((m) => `<p>${esc(m.text)}</p>${answers(st, m)}`).join("")}
          <footer><span class="sig">Atlas</span>${first.model ? `<span class="stamp">on ${first.model}</span>` : ""}<time>${first.t}</time></footer>
        </article>`;
      return `
        <article class="slip you ${tilt}${fresh}">
          <span class="seal" role="img" aria-label="You, Carlos">C</span>
          ${turn.items.map((m) => `<p>${esc(m.text)}</p>`).join("")}
          <footer><time>${first.t}</time></footer>
          ${seenAfter(st, turn) ? `<span class="postmark" aria-label="Read by Atlas">${atlasFace()}<span>Read</span></span>` : ""}
        </article>`;
    }).join("");
  },
  v3(st) {
    return `<span class="stem" aria-hidden="true"></span>` + turnsOf(st.messages).map((turn) => {
      const first = turn.items[0];
      if (turn.who === "atlas") return `
        <div class="t3 atlas">
          <span class="bud">${atlasFace()}</span>
          <div class="leaves">
            <div class="line"><b>Atlas</b><time>${first.t}</time>${first.model ? `<span class="stamp">on ${first.model}</span>` : ""}</div>
            ${turn.items.map((m) => bubble(st, m, "leaf") + answers(st, m)).join("")}
          </div>
        </div>`;
      return `
        <div class="t3 you">
          <span class="bud">${me()}</span>
          <div class="leaves">
            <div class="line"><time>${first.t}</time></div>
            ${turn.items.map((m) => bubble(st, m, "leaf")).join("")}
            ${seenAfter(st, turn) ? `<span class="seen">${atlasFace("tiny")}Seen</span>` : ""}
          </div>
        </div>`;
    }).join("");
  },
};

function typing(st) {
  if (!st.typing) return "";
  if (st.v === "v2") return `<article class="slip atlas typing-slip"><span class="postage">${atlasFace()}</span><span class="dots"><i></i><i></i><i></i></span></article>`;
  if (st.v === "v3") return `<div class="t3 atlas"><span class="bud">${atlasFace()}</span><div class="leaves"><p class="leaf"><span class="dots"><i></i><i></i><i></i></span></p></div></div>`;
  return `<div class="t1 atlas">${atlasFace()}<div class="stack"><p class="b"><span class="dots"><i></i><i></i><i></i></span></p></div></div>`;
}

/* ---------- Frame ---------- */

function frameHTML(st) {
  const count = st.written ? st.messages.length : 0;
  const title = st.written ? "How's it going?" : "New conversation";
  const asked = st.written && !st.picked && !st.typing && st.messages.at(-1).answers;
  const head = st.narrow ? `
    <header class="chat-head narrow">
      <div class="who-head"><span class="name">Atlas</span>
        <button type="button" class="conv">${esc(title)}${icon("chevron-down", "s14")}</button></div>
      <span class="acts"><button type="button" class="ib" aria-label="Find">${icon("search")}</button><button type="button" class="ib" aria-label="About Atlas">${icon("info")}</button></span>
    </header>` : `
    <header class="chat-head">
      <button type="button" class="conv">${icon("history")}<span>${esc(title)}</span>${icon("chevron-down", "s14")}</button>
      ${count ? `<span class="meta">${count} messages</span>` : ""}
      ${asked ? `<span class="asked"><i></i>Asked you: Shall I hold an hour tonight…</span>` : ""}
      <span class="acts"><button type="button" class="ib" aria-label="Find">${icon("search")}</button>
        ${count ? `<button type="button" class="new">${icon("square-pen")}New</button>` : ""}
        <button type="button" class="ib" aria-label="About Atlas">${icon("info")}</button></span>
    </header>`;
  const body = st.written ? `${previous(st)}<div class="day">Today</div>${voices[st.v](st)}${typing(st)}` : "";
  const placeholder = st.written ? "Reply to Atlas" : st.w === "w3" ? "A few lines is plenty. I'll sort them into tasks you approve." : "Tell Atlas what's on your plate…";
  const peek = st.w === "w3" && !st.written ? `
    <div class="peek${st.duck ? " duck" : ""}">${atlasFace()}<p class="peek-say">Hi Carlos! What's on your plate this week?</p></div>` : "";
  return `
    <div class="app ${st.v} ${st.w}${st.narrow ? " narrow" : ""}${st.short ? " short" : ""}${st.times === "always" ? " times-always" : ""}">
      ${head}
      <div class="transcript"><div class="flow">${welcome(st)}${body}</div></div>
      <form class="composer">
        ${peek}
        <div class="box">
          <div class="model">Atlas on <b>GPT-6.2 Sol</b> · ${icon("sprout", "s12")} Balanced</div>
          <textarea rows="1" aria-label="Message Atlas" placeholder="${placeholder}"></textarea>
          <div class="tools"><button type="button" class="ib" aria-label="Attach">${icon("paperclip")}</button>
            <button type="button" class="ib" aria-label="Speak">${icon("mic")}</button>
            <button type="submit" class="send" aria-label="Send">${icon("arrow-up")}</button></div>
        </div>
      </form>
    </div>`;
}

function render(st, { keepScroll = false } = {}) {
  const old = st.el.querySelector(".transcript");
  const scroll = old?.scrollTop ?? 0;
  st.el.innerHTML = frameHTML(st);
  const transcript = st.el.querySelector(".transcript");
  transcript.scrollTop = keepScroll ? scroll : transcript.scrollHeight;
  if (st.toggle) st.toggle.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.state === "after") === st.written)));
}

function say(st, text) {
  text = text.trim();
  if (!text) return;
  const go = () => {
    st.duck = false;
    st.written = true;
    const id = st.nextId++;
    st.messages.push({ id, who: "you", t: clock(), text });
    st.fresh = id;
    st.typing = true;
    st.arrive = st.x === "x1";
    render(st);
    setTimeout(() => {
      st.typing = false;
      st.arrive = false;
      const reply = { id: st.nextId++, who: "atlas", t: clock(), text: replies[st.replyIndex++ % replies.length] };
      st.messages.push(reply);
      st.fresh = reply.id;
      st.nod = reply.id;
      render(st);
    }, 1300);
  };
  if (st.w === "w3" && !st.written) { st.duck = true; render(st); setTimeout(go, 280); }
  else go();
}

function wire(st) {
  st.el.addEventListener("submit", (event) => {
    event.preventDefault();
    const box = st.el.querySelector("textarea");
    say(st, box.value);
  });
  st.el.addEventListener("keydown", (event) => {
    if (event.target.matches("textarea") && event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      say(st, event.target.value);
    }
  });
  st.el.addEventListener("click", (event) => {
    const target = event.target.closest("button");
    if (!target) {
      if (st.noteOpen && !event.target.closest(".note")) { st.noteOpen = false; render(st, { keepScroll: true }); }
      return;
    }
    if (target.dataset.say) say(st, target.dataset.say);
    else if (target.dataset.pick) { st.picked = target.dataset.pick; st.fresh = 0; render(st, { keepScroll: true }); }
    else if ("else" in target.dataset) { const box = st.el.querySelector("textarea"); box.focus(); box.placeholder = "Your own answer…"; }
    else if ("note" in target.dataset) { st.noteOpen = !st.noteOpen; render(st, { keepScroll: true }); }
    else if ("me" in target.dataset) { st.menu = !st.menu; render(st, { keepScroll: true }); }
  });
}

function mount(host, spec) {
  const figure = document.createElement("figure");
  if (spec.toggle) {
    const toggle = document.createElement("div");
    toggle.className = "seg";
    toggle.setAttribute("role", "group");
    toggle.setAttribute("aria-label", "Chat state");
    toggle.innerHTML = `<button type="button" data-state="empty" aria-pressed="false">Empty chat</button><button type="button" data-state="after" aria-pressed="true">After you write</button>`;
    figure.append(toggle);
    spec.toggle = toggle;
  }
  const el = document.createElement("div");
  el.className = "frame";
  figure.append(el);
  if (spec.caption) figure.insertAdjacentHTML("beforeend", `<figcaption>${spec.caption}</figcaption>`);
  host.append(figure);
  const st = makeState({ ...spec, el });
  st.initial = { written: st.written };
  frames.push(st);
  wire(st);
  if (spec.toggle) spec.toggle.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    Object.assign(st, makeState({ ...spec, el, toggle: spec.toggle, written: button.dataset.state === "after" }));
    render(st);
  });
  render(st);
}

for (const host of document.querySelectorAll("[data-frame]")) {
  const key = host.dataset.frame;
  if (key.startsWith("w")) mount(host, { w: key, v: "v1", written: false, toggle: true });
  else if (key.startsWith("x")) for (const spec of extras[key]) mount(host, { w: "w1", v: "v1", x: key, ...spec });
  else {
    mount(host, { w: "w1", v: key, caption: "<b>Chats page.</b> Type below and press Enter; tap an answer." });
    mount(host, { w: "w1", v: key, narrow: true, caption: "<b>Side panel,</b> 360px." });
  }
}

document.querySelector("[data-reset]").addEventListener("click", () => {
  for (const st of frames) { Object.assign(st, makeState({ ...st, ...st.initial })); render(st); }
});
document.querySelectorAll("[data-theme-pick]").forEach((button) => button.addEventListener("click", () => {
  document.documentElement.dataset.theme = button.dataset.themePick;
  document.querySelectorAll("[data-theme-pick]").forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
}));
