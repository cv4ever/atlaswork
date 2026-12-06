// Calendar leaves, round two: how the conversation you read looks (P1 frame, P2 ruled paper, P3 the leaf becomes the
// page) and what the leaves do in the live chat (R1 full row, R2 stubs that unfold, R3 only the Previous tab).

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
  { title: "How's it going?", day: "Sun 6 Dec, 15:50", wd: "Sun", n: "6", mo: "Dec", ago: "earlier today", outcome: "Nothing changed", open: 0,
    msgs: [["you", "15:50", "How's it going?"], ["atlas", "15:50", "Going well, Carlos. How's your Sunday going?"]] },
];
const now = [["you", "17:20", "Can you move the car service to Friday?"], ["atlas", "17:20", "Moved it to Friday at 09:00. Anything else for the week?"]];

/** V1 turns; `old` drops the live marks (Seen). */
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

const head = (title, meta) => `
  <header class="chat-head">
    <button type="button" class="conv">${icon("history")}<span>${esc(title)}</span>${icon("chevron-down", "s14")}</button>
    <span class="meta">${meta}</span><span class="acts"><button type="button" class="ib" aria-label="Find">${icon("search")}</button>
    <button type="button" class="new">${icon("square-pen")}New</button><button type="button" class="ib" aria-label="About Atlas">${icon("info")}</button></span>
  </header>`;
const composer = `
  <form class="composer"><div class="box"><div class="model">Atlas on <b>GPT-6.2 Sol</b> · ${icon("sprout", "s12")} Balanced</div>
    <textarea rows="1" aria-label="Message Atlas" placeholder="Reply to Atlas"></textarea>
    <div class="tools"><button type="button" class="ib" aria-label="Attach">${icon("paperclip")}</button><button type="button" class="ib" aria-label="Speak">${icon("mic")}</button>
    <button type="submit" class="send" aria-label="Send">${icon("arrow-up")}</button></div></div></form>`;

/** The row of leaves: full while reading (P3 leaves a gap where the open leaf hung); in the live chat as the R variant says. */
function leaves(st) {
  const reading = st.index !== null;
  const mode = reading ? "full" : st.row === "r2" ? "stubs" : st.row === "r3" ? "none" : "full";
  if (mode === "none") return `<div class="prev-tab-row"><button type="button" class="prev-tab" data-read="${earlier.length - 1}">${icon("chevron-up", "s14")}Previous: <b>${esc(earlier.at(-1).title)}</b><small>· 15:50</small></button></div>`;
  const items = earlier.map((c, i) => {
    const open = st.index === i;
    if (open && st.page === "p3") return `<span class="cal-gap" aria-hidden="true"><span>${c.wd} ${c.n}</span></span>`;
    return `<button type="button" class="cal-leaf${open ? " torn" : ""}" data-read="${i}" aria-pressed="${open}" aria-label="${c.day}: ${esc(c.title)}, ${c.outcome}">
      <span class="leaf-mo"><span class="stub-day">${c.wd} ${c.n}</span><span class="full-day"> ${c.mo}</span></span><b>${esc(c.title)}</b><small>${c.outcome}</small></button>`;
  }).join("");
  const row = `<nav class="leaves ${mode}${st.page === "p2" ? " paper" : ""}" aria-label="Conversations">${items}
    <button type="button" class="cal-leaf now${reading ? "" : " torn"}" data-now aria-pressed="${!reading}"><span class="leaf-mo"><span class="stub-day">Now</span><span class="full-day"> · today</span></span><b>Can you move the car…</b><small>2 messages</small></button></nav>`;
  // Folded, the stubs hold a 38px slot; unfolded they lie over the transcript on a raised panel, as the top bar's domain bars do.
  return mode === "stubs" ? `<div class="leaves-slot">${row}</div>` : row;
}

function page(st, c) {
  const msgs = transcript(c.msgs, true);
  if (st.page === "p1") return `<div class="transcript"><div class="flow framed ${st.turn}"><span class="frame-label">${icon("history", "s12")}${c.day} · read only</span>${msgs}</div></div>`;
  if (st.page === "p2") return `<div class="transcript album"><div class="flow ${st.turn}"><div class="date-stamp"><span>${c.day}</span><small>${c.ago} · read only</small></div>${msgs}</div></div>`;
  return `<div class="transcript"><article class="big-leaf ${st.turn}">
    <header class="big-band"><span class="big-date">${c.day}</span><small>${c.ago} · read only</small></header>
    <div class="big-body">${msgs}</div></article></div>`;
}

function frameHTML(st) {
  if (st.index === null) return `<div class="app o3">${head("Can you move the car service?", "2 messages")}${leaves(st)}
    <div class="transcript"><div class="flow">${st.continued ? `<div class="handed">${icon("corner-down-left", "s14")}Continuing <b>${esc(earlier[st.continued - 1].title)}</b> · Atlas has it</div>` : ""}
    <div class="day">Today</div>${transcript(now, false)}</div></div>${composer}</div>`;
  const c = earlier[st.index];
  return `<div class="app o3 ${st.page}">${head(c.title, c.day)}${leaves(st)}${page(st, c)}
    <div class="ended">${icon("list-checks", "s14")}<span>Ended ${c.ago} · <b>${c.outcome}</b>${c.open ? ` · ${c.open} still open` : ""}</span>
      <button type="button" class="continue" data-continue>${icon("corner-down-left", "s14")}Continue it</button>
      <button type="button" class="now-btn" data-now>Back to now${icon("arrow-up", "s14")}</button></div></div>`;
}

const frames = [];
function render(st) {
  st.el.innerHTML = frameHTML(st);
  const scroller = st.el.querySelector(".transcript");
  if (scroller) scroller.scrollTop = st.index === null ? scroller.scrollHeight : 0;
  st.turn = "";
}
function mount(host, spec, caption) {
  const figure = document.createElement("figure");
  const el = document.createElement("div");
  el.className = "frame";
  figure.append(el);
  figure.insertAdjacentHTML("beforeend", `<figcaption>${caption}</figcaption>`);
  host.append(figure);
  const st = { ...spec, el, continued: 0, turn: "", initial: spec.index };
  frames.push(st);
  el.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    if (button.dataset.read) { st.turn = "turn-on"; st.index = Number(button.dataset.read); }
    else if ("now" in button.dataset) st.index = null;
    else if ("continue" in button.dataset) { st.continued = st.index + 1; st.index = null; }
    else return;
    render(st);
  });
  el.addEventListener("submit", (event) => event.preventDefault());
  render(st);
}
for (const host of document.querySelectorAll("[data-frame]")) {
  const key = host.dataset.frame;
  if (key.startsWith("p")) mount(host, { page: key, row: "r1", index: 1 }, "<b>Reading Plan the week.</b> Pick another leaf, Continue it, or Back to now.");
  else mount(host, { page: "p3", row: key, index: null }, key === "r2"
    ? "<b>The live chat.</b> Point at the stubs to unfold them, then pick a leaf." : "<b>The live chat.</b> Open an earlier conversation from here.");
}

document.querySelector("[data-reset]").addEventListener("click", () => {
  for (const st of frames) { Object.assign(st, { index: st.initial, continued: 0, turn: "" }); render(st); }
});
document.querySelectorAll("[data-theme-pick]").forEach((button) => button.addEventListener("click", () => {
  document.documentElement.dataset.theme = button.dataset.themePick;
  document.querySelectorAll("[data-theme-pick]").forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
}));
