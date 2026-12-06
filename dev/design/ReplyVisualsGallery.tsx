// What a reply draws (agents-design D90, D91), at the chat's width: the computers' live cards on sample reports, one
// chart of each kind with its limit, mark and pick, in every level the data's own limits give, and each diagram: the
// demo's cooking project as a plan, live, steps with a fork and a timeline around the pinned day.
import { ComputerCards, ReplyChart } from "../../src/chat/ReplyVisuals.tsx";
import { ReplyDiagram } from "../../src/chat/ReplyDiagram.tsx";
import { useView } from "../../src/appContext.ts";
import { addDays } from "../../src/dates.ts";
import type { Chart, Diagram } from "../../src/model.ts";

const GB = 1024 ** 3;
const now = Date.parse("2026-12-06T12:00:00Z");
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
const computers = [
  { name: "THANOS", on: true, seen: ago(0), lets: [], status: { at: ago(2), cores: 16, uptime: 86_400, memory: { total: 15.9 * GB, free: 3.6 * GB },
    drives: [{ name: "C:", total: 223 * GB, free: 32.7 * GB }, { name: "D:", total: 223.6 * GB, free: 39.5 * GB }, { name: "E:", total: 931.4 * GB, free: 535.1 * GB }] } },
  { name: "Laptop", on: false, seen: ago(180), lets: [], status: { at: ago(185), cores: 8, uptime: 3_600, memory: { total: 27.8 * GB, free: 11.8 * GB },
    drives: [{ name: "C:", total: 474.9 * GB, free: 50.5 * GB }, { name: "D:", total: 63.9 * GB, free: 3.3 * GB }] } },
  { name: "Old PC", on: false, lets: [] },
];
const charts: Chart[] = [
  { kind: "bars", title: "Price today", unit: "€", source: "3 shops", best: "ThinkPad T14", limit: { value: 1200, label: "your €1,200", bad: "above" },
    items: [{ label: "ThinkPad T14", note: "32 GB · 14 in", value: 1149 }, { label: "MacBook Air 13", note: "16 GB · 13.6 in", value: 1199 },
      { label: "XPS 14", note: "32 GB · 14.5 in", value: 1499 }] },
  { kind: "meter", title: "December budget", unit: "€", source: "budget-2026.xlsx", total: 2500, mark: { value: 484, label: "day 6" },
    items: [{ label: "Spent", value: 1840 }] },
  { kind: "line", title: "Weight, 2026", unit: "kg", source: "weight.csv", limit: { value: 78, label: "goal 78 kg", bad: "below" },
    items: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
      .map((label, index) => ({ label, value: [84.2, 83.5, 83.9, 82.6, 81.8, 81, 81.4, 80.7, 80.1, 79.6, 79.9, 79.4][index] })) },
  { kind: "table", title: "Phone plans", source: "comparison site", columns: ["Plan", "Data", "Contract", "Month"], best: "Plus",
    items: [{ label: "Lite", cells: ["10 GB", "none", "€12"] }, { label: "Plus", cells: ["30 GB", "none", "€14"] }, { label: "Max", cells: ["Unlimited", "24 mo", "€22"] }] },
];

export default function ReplyVisualsGallery() {
  const today = useView((view) => view.today);
  const diagrams: Diagram[] = [
    { kind: "plan", place: "demo-cooking" },
    { kind: "steps", title: "Renew a passport", steps: [{ title: "Book an appointment online", note: "About 3 weeks out" },
      { title: "Check your ID card", fork: [{ label: "Valid", then: "Go straight to step 3" }, { label: "Expired", then: "Renew it at the same visit" }] },
      { title: "Bring the old passport and a photo" }, { title: "Pay the fee", note: "€65, or €85 urgent" }, { title: "Collect it", note: "About 5 working days later" }] },
    { kind: "timeline", title: "Lisbon trip", events: [{ day: addDays(today, -3), title: "Book flights" }, { day: addDays(today, 6), title: "Fly out", note: "TP 1234, 07:40" },
      { day: addDays(today, 9), title: "Museum day" }, { day: addDays(today, 13), title: "Fly back" }] },
  ];
  return (
    <div className="ds-visuals">
      <div className="message-shown"><ComputerCards computers={computers} now={now} /></div>
      {charts.map((chart) => <div key={chart.kind} className="message-shown"><ReplyChart chart={chart} /></div>)}
      {diagrams.map((diagram) => <div key={diagram.kind} className="message-shown"><ReplyDiagram diagram={diagram} today={today} /></div>)}
    </div>
  );
}
