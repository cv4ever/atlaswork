// Leaves out of the way: four ways to reach a chat's earlier conversations without a row in every chat. Reuses
// leaves.js (loaded first): its data, transcript, composer, the full leaves row and the P3 reading frame.

const longNow = [
  ["you", "17:02", "Morning check: anything I forgot for the week?"],
  ["atlas", "17:03", "The car service is still on Thursday and the dentist is Tuesday at 16:30. The water bill is due Friday."],
  ["you", "17:10", "Pay the water bill now, please."],
  ["atlas", "17:10", "I can't pay it, but it's first on today's list."],
  ...now,
];

/** The header, with extra controls before Find for A1's leaf. */
const headWith = (title, meta, extra = "", titleToggle = false) => `
  <header class="chat-head">
    <button type="button" class="conv" ${titleToggle ? 'data-toggle aria-haspopup="true"' : ""}>${icon("history")}<span>${esc(title)}</span>${icon("chevron-down", "s14")}</button>
    <span class="meta">${meta}</span><span class="acts">${extra}<button type="button" class="ib" aria-label="Find">${icon("search")}</button>
    <button type="button" class="new">${icon("square-pen")}New</button><button type="button" class="ib" aria-label="About Atlas">${icon("info")}</button></span>
  </header>`;
const fullRow = () => leaves({ index: null, page: "p3", row: "r1" });
const liveBody = (st) => `<div class="day">Today</div>${transcript(longNow, false)}`;

const live = {
  a1: (st) => `<div class="app o3 hide-a1">${headWith("Morning check", "6 messages", `
      <button type="button" class="ib leaf-icon${st.open ? " on" : ""}" data-toggle data-tip-text="${earlier.length} earlier conversations" aria-label="${earlier.length} earlier conversations" aria-expanded="${st.open}">
        <span class="mini-leaf"><span class="mini-band"></span><span class="mini-n">${earlier.length}</span></span></button>`)}
    <div class="drop-slot">${st.open ? `<div class="drop">${fullRow()}</div>` : ""}</div>
    <div class="transcript"><div class="flow">${liveBody(st)}</div></div>${composer}</div>`,
  a2: (st) => `<div class="app o3 hide-a2">${headWith("Morning check", "6 messages", "", true)}
    <div class="drop-slot">${st.open ? `<div class="title-pop" role="menu" aria-label="Conversations with Atlas">${fullRow()}
      <button type="button" class="pop-logbook">${icon("notebook-text", "s14")}Every chat's conversations, in the Logbook</button></div>` : ""}</div>
    <div class="transcript"><div class="flow">${liveBody(st)}</div></div>${composer}</div>`,
  a3: (st) => `<div class="app o3 hide-a3">${headWith("Morning check", "6 messages")}
    <div class="transcript"><div class="flow"><div class="earlier-leaves"><span class="earlier-label">${icon("history", "s12")}Earlier conversations</span>${fullRow()}</div>
      ${liveBody(st)}</div></div>${composer}</div>`,
  a4: (st) => `<div class="app o3 hide-a4">${headWith("Morning check", "6 messages")}
    <div class="edge-slot${st.open ? " open" : ""}"><button type="button" class="page-edge" data-toggle aria-label="${earlier.length} earlier conversations" aria-expanded="${st.open}">
      <span></span><span></span><span></span></button><div class="drop">${fullRow()}</div></div>
    <div class="transcript"><div class="flow">${liveBody(st)}</div></div>${composer}</div>`,
};

const hidden = [];
function draw(st) {
  st.el.innerHTML = st.index === null ? live[st.opt](st) : frameHTML({ ...st, page: "p3", row: "r1", turn: st.turn });
  const scroller = st.el.querySelector(".transcript");
  if (scroller) scroller.scrollTop = st.index === null ? scroller.scrollHeight : 0;
  st.turn = "";
}
for (const host of document.querySelectorAll("[data-hidden]")) {
  const figure = document.createElement("figure");
  const el = document.createElement("div");
  el.className = "frame";
  figure.append(el);
  const opt = host.dataset.hidden;
  figure.insertAdjacentHTML("beforeend", `<figcaption><b>Live:</b> ${{ a1: "click the small leaf beside Find.", a2: "click the conversation's title.",
    a3: "scroll the chat up to its top.", a4: "point at the page edge under the header." }[opt]} Pick a leaf, then Back to now.</figcaption>`);
  host.append(figure);
  const st = { opt, el, index: null, open: false, turn: "", continued: 0 };
  hidden.push(st);
  el.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) { if (st.open && !event.target.closest(".drop, .title-pop")) { st.open = false; draw(st); } return; }
    if (button.dataset.read) { st.turn = "turn-on"; st.index = Number(button.dataset.read); st.open = false; }
    else if ("now" in button.dataset) { st.index = null; st.open = false; }
    else if ("toggle" in button.dataset) st.open = !st.open;
    else if ("continue" in button.dataset) { st.index = null; }
    else return;
    draw(st);
  });
  el.addEventListener("submit", (event) => event.preventDefault());
  draw(st);
}
document.querySelector("[data-reset]").addEventListener("click", () => {
  for (const st of hidden) { Object.assign(st, { index: null, open: false, turn: "" }); draw(st); }
});
