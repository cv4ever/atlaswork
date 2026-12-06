// Reading an earlier conversation: three mockups (O1 album page, O2 lifted notebook page, O3 calendar leaves) on the
// chat's own parts (V1 faces, ../chat-voices-prototypes/prototypes.css). Each frame renders from its own state.

const ATLAS = "/atlas.webp";
const icon = (name, cls = "") => `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
const esc = (text) => text.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
const atlasFace = (cls = "") => `<img class="face sq ${cls}" src="${ATLAS}" alt="Atlas" />`;
const me = `<span class="face me" role="img" aria-label="You, Carlos">C</span>`;

const earlier = [
  { title: "Which subscriptions did I use?", day: "Tue 24 Nov", wd: "Tue", n: "24", mo: "Nov", ago: "12 days ago", outcome: "1 task added", open: 0,
    msgs: [["you", "16:39", "Which subscriptions did I actually use last month?"],
      ["atlas", "16:40", "Music and cloud storage every week, the meditation app twice, the video service not since August. Cancelling that one saves 13.99 a month."],
      ["you", "16:41", "Cancel the video one, keep the rest."],
      ["atlas", "16:41", "I can't cancel it for you, but it's on your list for this week."]] },
  { title: "Plan the week", day: "Sun 29 Nov", wd: "Sun", n: "29", mo: "Nov", ago: "a week ago", outcome: "3 tasks added", open: 1,
    msgs: [["you", "19:02", "Plan the week with me? Mia's dentist is Tuesday and the car needs its service."],
      ["atlas", "19:03", "Dentist on Tuesday at 16:30, car service Thursday morning, and a quiet Friday evening. I added all three."],
      ["you", "19:05", "Perfect, thanks."]] },
  { title: "Budget check?", day: "Tue 1 Dec", wd: "Tue", n: "1", mo: "Dec", ago: "5 days ago", outcome: "Nothing changed", open: 0,
    msgs: [["you", "08:12", "Budget check?"], ["atlas", "08:12", "You're at 62% of December's budget with 25 days to go. Groceries are running a little high."]] },
  { title: "How's it going?", day: "Today, 15:50", wd: "Sun", n: "6", mo: "Dec", ago: "earlier today", outcome: "Nothing changed", open: 0,
    msgs: [["you", "15:50", "How's it going?"], ["atlas", "15:50", "Going well, Carlos. How's your Sunday going?"]] },
];
const now = [["you", "17:20", "Can you move the car service to Friday?"], ["atlas", "17:20", "Moved it to Friday at 09:00. Anything else for the week?"]];

/** V1 turns: an agent's face and name in the margin, yours round beside your bubble; `old` drops the live marks. */
function transcript(msgs, old) {
  const turns = [];
  for (const [who, t, text] of msgs) {
    const last = turns.at(-1);
    if (last && last.who === who) last.items.push(text);
    else turns.push({ who, t, items: [text] });
  }
  return turns.map((turn, i) => turn.who === "atlas" ? `
    <div class="t1 atlas">${atlasFace()}<div class="stack"><div class="line"><b>Atlas</b><time style="opacity:1">${turn.t}</time></div>
      ${turn.items.map((text) => `<p class="b">${esc(text)}</p>`).join("")}</div></div>` : `
    <div class="t1 you"><div class="stack">${turn.items.map((text) => `<p class="b">${esc(text)}</p>`).join("")}
      ${!old && i === turns.length - 2 ? `<span class="seen">${atlasFace("tiny")}Seen</span>` : ""}</div>${me}</div>`).join("");
}

const head = (title, extra = "") => `
  <header class="chat-head">
    <button type="button" class="conv">${icon("history")}<span>${esc(title)}</span>${icon("chevron-down", "s14")}</button>
    ${extra}<span class="acts"><button type="button" class="ib" aria-label="Find">${icon("search")}</button>
    <button type="button" class="new">${icon("square-pen")}New</button><button type="button" class="ib" aria-label="About Atlas">${icon("info")}</button></span>
  </header>`;
const composer = `
  <form class="composer"><div class="box"><div class="model">Atlas on <b>GPT-6.2 Sol</b> · ${icon("sprout", "s12")} Balanced</div>
    <textarea rows="1" aria-label="Message Atlas" placeholder="Reply to Atlas"></textarea>
    <div class="tools"><button type="button" class="ib" aria-label="Attach">${icon("paperclip")}</button><button type="button" class="ib" aria-label="Speak">${icon("mic")}</button>
    <button type="submit" class="send" aria-label="Send">${icon("arrow-up")}</button></div></div></form>`;
const liveFlow = (st) => `${st.continued ? `<div class="handed">${icon("corner-down-left", "s14")}Continuing <b>${esc(earlier[st.continued - 1].title)}</b> · Atlas has it</div>` : ""}
  <div class="day">Today</div>${transcript(now, false)}`;
const previousTab = (st) => `<div class="prev-tab-row"><button type="button" class="prev-tab" data-read="${earlier.length - 1}">${icon("chevron-up", "s14")}Previous: <b>${esc(earlier.at(-1).title)}</b><small>· 15:50</small></button></div>`;
const counter = (st) => `<span class="pager"><button type="button" class="ib" data-step="-1" aria-label="Earlier conversation" ${st.index === 0 ? "disabled" : ""}>${icon("chevron-left")}</button>
  <span>${st.index + 1} of ${earlier.length}</span><button type="button" class="ib" data-step="1" aria-label="Later conversation" ${st.index === earlier.length - 1 ? "disabled" : ""}>${icon("chevron-right")}</button></span>`;
const outcome = (c) => `${icon("list-checks", "s14")}<span>Ended ${c.ago} · <b>${c.outcome}</b>${c.open ? ` · ${c.open} still open` : ""}</span>`;

const options = {
  /** O1: the old conversation on an album page: ruled paper, an inked date stamp, faded faces, a reading ribbon for a header. */
  o1(st) {
    if (st.index === null) return `<div class="app">${head("Can you move the car service?", '<span class="meta">2 messages</span>')}${previousTab(st)}
      <div class="transcript"><div class="flow">${liveFlow(st)}</div></div>${composer}</div>`;
    const c = earlier[st.index];
    return `<div class="app o1">
      <header class="chat-head ribbon">
        <button type="button" class="back" data-now>${icon("arrow-left", "s14")}Back to now</button>
        <span class="ribbon-title">${icon("history", "s14")}<b>${esc(c.title)}</b></span>
        <span class="acts">${counter(st)}</span>
      </header>
      <div class="transcript album"><div class="flow ${st.turn}">
        <div class="date-stamp"><span>${c.day}</span><small>${c.ago}</small></div>
        ${transcript(c.msgs, true)}
      </div></div>
      <div class="ended">${outcome(c)}<button type="button" class="continue" data-continue>${icon("corner-down-left", "s14")}Continue it</button></div>
    </div>`;
  },
  /** O2: the old conversation lifts out of a stack of pages over the dimmed live chat; arrows on its sides turn the page. */
  o2(st) {
    const live = `${head("Can you move the car service?", '<span class="meta">2 messages</span>')}${st.index === null ? previousTab(st) : ""}
      <div class="transcript"><div class="flow">${liveFlow(st)}</div></div>${composer}`;
    if (st.index === null) return `<div class="app">${live}</div>`;
    const c = earlier[st.index];
    return `<div class="app o2"><div class="under" aria-hidden="true" inert>${live}</div>
      <div class="lift" role="dialog" aria-label="Earlier conversation: ${esc(c.title)}">
        <button type="button" class="turn left" data-step="-1" aria-label="Earlier conversation" ${st.index === 0 ? "disabled" : ""}>${icon("chevron-left")}</button>
        <div class="sheaf" style="--behind:${earlier.length - 1 - st.index}">
          <article class="page-sheet ${st.turn}">
            <header>
              <span class="leaf"><span class="leaf-mo">${c.mo}</span><span class="leaf-n">${c.n}</span><span class="leaf-wd">${c.wd}</span></span>
              <span class="sheet-title"><b>${esc(c.title)}</b><small>${c.ago} · page ${st.index + 1} of ${earlier.length}</small></span>
              <button type="button" class="ib close" data-now aria-label="Back to now">${icon("x")}</button>
            </header>
            <div class="sheet-body">${transcript(c.msgs, true)}</div>
            <footer>${outcome(c)}<button type="button" class="continue" data-continue>${icon("corner-down-left", "s14")}Continue it</button></footer>
          </article>
        </div>
        <button type="button" class="turn right" data-step="1" aria-label="Later conversation" ${st.index === earlier.length - 1 ? "disabled" : ""}>${icon("chevron-right")}</button>
      </div></div>`;
  },
  /** O3: every conversation a tear-off leaf under the header, Now at the end; the one you read torn out and tilted. */
  o3(st) {
    const leaves = `<nav class="leaves" aria-label="Conversations">${earlier.map((c, i) => `
      <button type="button" class="cal-leaf${st.index === i ? " torn" : ""}" data-read="${i}" aria-pressed="${st.index === i}">
        <span class="leaf-mo">${c.wd} ${c.n} ${c.mo}</span><b>${esc(c.title)}</b><small>${c.outcome}</small></button>`).join("")}
      <button type="button" class="cal-leaf now${st.index === null ? " torn" : ""}" data-now aria-pressed="${st.index === null}"><span class="leaf-mo">Today</span><b>Now</b><small>2 messages</small></button></nav>`;
    if (st.index === null) return `<div class="app o3">${head("Can you move the car service?", '<span class="meta">2 messages</span>')}${leaves}
      <div class="transcript"><div class="flow">${liveFlow(st)}</div></div>${composer}</div>`;
    const c = earlier[st.index];
    return `<div class="app o3">${head(c.title, `<span class="meta">${c.day}</span>`)}${leaves}
      <div class="transcript"><div class="flow framed ${st.turn}"><span class="frame-label">${icon("history", "s12")}${c.day} · read only</span>${transcript(c.msgs, true)}</div></div>
      <div class="ended">${outcome(c)}<button type="button" class="continue" data-continue>${icon("corner-down-left", "s14")}Continue it</button>
        <button type="button" class="now-btn" data-now>Back to now${icon("arrow-up", "s14")}</button></div></div>`;
  },
};

const frames = [];
function render(st) {
  st.el.innerHTML = options[st.opt](st);
  const scroller = st.el.querySelector(".transcript, .sheet-body");
  if (scroller) scroller.scrollTop = st.index === null ? scroller.scrollHeight : 0;
  st.turn = "";
}
function mount(host, opt) {
  const figure = document.createElement("figure");
  const el = document.createElement("div");
  el.className = "frame";
  figure.append(el);
  figure.insertAdjacentHTML("beforeend", "<figcaption><b>Live:</b> tap Previous, turn with the arrows, Continue it or go back to now.</figcaption>");
  host.append(figure);
  const st = { opt, el, index: earlier.length - 1, continued: 0, turn: "" };
  frames.push(st);
  el.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    if (button.dataset.step) { const step = Number(button.dataset.step); st.turn = step < 0 ? "turn-back" : "turn-on"; st.index = Math.min(earlier.length - 1, Math.max(0, st.index + step)); }
    else if (button.dataset.read) { st.turn = "turn-on"; st.index = Number(button.dataset.read); }
    else if ("now" in button.dataset) st.index = null;
    else if ("continue" in button.dataset) { st.continued = st.index + 1; st.index = null; }
    else return;
    render(st);
  });
  el.addEventListener("submit", (event) => event.preventDefault());
  render(st);
}
for (const host of document.querySelectorAll("[data-frame]")) mount(host, host.dataset.frame);

document.querySelector("[data-reset]").addEventListener("click", () => {
  for (const st of frames) { Object.assign(st, { index: earlier.length - 1, continued: 0, turn: "" }); render(st); }
});
document.querySelectorAll("[data-theme-pick]").forEach((button) => button.addEventListener("click", () => {
  document.documentElement.dataset.theme = button.dataset.themePick;
  document.querySelectorAll("[data-theme-pick]").forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
}));
