// What a reply draws from numbers (agents-design D90): the account's computers as live cards, read from their own status
// reports, and a chart of numbers the agent found elsewhere, as bars, a meter, a line or a table. The agent gives the
// numbers and the words; the app lays them out and colours them from the data's own limits (sage fine, ochre tight,
// clay past the limit), with the exact figures on hover. Styles: `src/styles/reply-visuals.css`.
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Check, HardDrive, MemoryStick, Monitor } from "lucide-react";
import type { Chart } from "../model.ts";
import type { ComputerSeen } from "../../supabase/functions/agent/contract.ts";
import { computerStatuses } from "../computers.ts";
import { formatNumber } from "../dates.ts";

type Level = "ok" | "tight" | "low";

const gb = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(1)} GB`;
const percent = (part: number, whole: number) => whole ? Math.round(part / whole * 100) : 0;
/** A drive runs tight under 20% free and low under 10%, as computer_status words it. */
const driveLevel = (free: number, total: number): Level => !total || free / total < 0.1 ? "low" : free / total < 0.2 ? "tight" : "ok";
/** Memory runs tight from 75% in use and low from 90%. */
const memoryLevel = (used: number, total: number): Level => !total || used / total >= 0.9 ? "low" : used / total >= 0.75 ? "tight" : "ok";
/** "2 min ago", "3 h ago", "4 days ago". */
function ago(iso: string, now: number) {
  const ms = Math.max(0, now - Date.parse(iso));
  return ms < 90 * 60_000 ? `${Math.max(1, Math.round(ms / 60_000))} min ago` : ms < 48 * 3_600_000 ? `${Math.round(ms / 3_600_000)} h ago`
    : `${Math.round(ms / 86_400_000)} days ago`;
}

function Meter({ label, icon, level, fill, value, title }: { label: string; icon: ReactNode; level: Level; fill: number; value: string; title: string }) {
  return (
    <div className="visual-row" data-level={level} title={title}>
      <span className="visual-key">{icon}{label}</span>
      <span className="visual-bar"><span style={{ width: `${Math.min(100, Math.max(0, fill))}%` }} /></span>
      <span className="visual-value">{value}</span>
    </div>
  );
}

/** One card per computer: on or off and since when, then its memory and every drive as a bar of what's used. */
export function ComputerCards({ computers, now }: { computers: ComputerSeen[]; now: number }) {
  return <>{computers.map((computer) => {
    const status = computer.status;
    const state = computer.on ? `on${status ? ` · ${ago(status.at, now)}` : ""}` : computer.seen ? `off · ${ago(computer.seen, now)}` : "off";
    const used = status ? status.memory.total - status.memory.free : 0;
    return (
      <section key={computer.name} className="visual-card" data-kind="computer" aria-label={computer.name}>
        <header className="visual-head"><Monitor size={16} /><b>{computer.name}</b>
          <span className="visual-aside"><i className="visual-dot" data-on={computer.on || undefined} />{state}</span></header>
        {status ? (
          <div className="visual-body">
            <Meter label="RAM" icon={<MemoryStick size={14} />} level={memoryLevel(used, status.memory.total)} fill={percent(used, status.memory.total)}
              value={`${gb(status.memory.free)} free`} title={`${gb(used)} used of ${gb(status.memory.total)} (${percent(used, status.memory.total)}%)`} />
            {status.drives.map((drive) => (
              <Meter key={drive.name} label={drive.name} icon={<HardDrive size={14} />} level={driveLevel(drive.free, drive.total)}
                fill={100 - percent(drive.free, drive.total)} value={`${gb(drive.free)} free`}
                title={`${gb(drive.free)} free of ${gb(drive.total)} (${percent(drive.free, drive.total)}% free)`} />
            ))}
          </div>
        ) : <p className="visual-note">No status yet: its desktop app reports once it has updated.</p>}
        {status && <footer className="visual-foot">Drives run tight under 20% free, memory from 75% in use</footer>}
      </section>
    );
  })}</>;
}

/**
 * The computers a reply named, as they are now: read when it shows and again every minute while it's on screen (they
 * report every five). A computer gone from the account since says so in one quiet line.
 */
export function ShownComputers({ names }: { names: string[] }) {
  const [seen, setSeen] = useState<{ computers: ComputerSeen[]; at: number } | "failed">();
  useEffect(() => {
    let live = true;
    const read = () => computerStatuses().then((computers) => { if (live) setSeen({ computers, at: Date.now() }); },
      () => { if (live) setSeen("failed"); });
    read();
    const every = setInterval(read, 60_000);
    return () => { live = false; clearInterval(every); };
  }, []);
  if (!seen) return <p className="visual-note">Reading your computers…</p>;
  if (seen === "failed") return <p className="visual-note">Your computers' status couldn't be read just now.</p>;
  const wanted = names.map((name) => name.toLowerCase());
  const shown = seen.computers.filter((computer) => wanted.includes(computer.name.toLowerCase()));
  const gone = names.length - shown.length;
  return (
    <>
      <ComputerCards computers={shown} now={seen.at} />
      {gone > 0 && <p className="message-gone">{seen.computers.length
        ? gone === 1 ? "One computer shown here is no longer in your account." : `${gone} computers shown here are no longer in your account.`
        : "Your computers show here once you're signed in on this device."}</p>}
    </>
  );
}

const currency = /^[€$£¥₹]$/;
/** A value in the chart's unit: "€1,149", "79.4 kg", "77%". */
export function amount(value: number, unit?: string) {
  const digits = formatNumber(value, { maximumFractionDigits: Math.abs(value) < 100 ? 1 : 0 });
  return !unit ? digits : currency.test(unit) ? `${unit}${digits}` : unit === "%" ? `${digits}%` : `${digits} ${unit}`;
}

/** Past the chart's limit on its bad side: clay. The limit is the person's or the data's, never the agent's taste. */
const pastLimit = (chart: Chart, value: number) => !!chart.limit && (chart.limit.bad === "below" ? value < chart.limit.value : value > chart.limit.value);
/** A meter is low once it reaches its total, tight past its mark (or from 75% with none), else fine. */
export function meterLevel(chart: Chart): Level {
  const value = chart.items[0]?.value ?? 0, total = chart.total ?? 0;
  if (!total || value >= total) return "low";
  return (chart.mark ? value > chart.mark.value : value / total >= 0.75) ? (value / total >= 0.9 ? "low" : "tight") : "ok";
}

/** Bars: each item's name and value over a full-width bar, so a narrow panel keeps the bars long; the limit is a tick on each. */
function Bars({ chart }: { chart: Chart }) {
  const top = Math.max(...chart.items.map((item) => item.value ?? 0), chart.limit?.value ?? 0) || 1;
  const limit = chart.limit && `${chart.limit.value / top * 100}%`;
  return (
    <div className="visual-bars">
      {chart.items.map((item) => (
        <div key={item.label} className="visual-stack" data-level={pastLimit(chart, item.value!) ? "low" : "ok"} data-best={item.label === chart.best || undefined}
          title={`${item.label}: ${amount(item.value!, chart.unit)}`}>
          <span className="visual-key">{item.label === chart.best && <Check size={12} />}{item.label}{item.note && <small>{item.note}</small>}</span>
          <span className="visual-value">{amount(item.value!, chart.unit)}</span>
          <span className="visual-bar"><span style={{ width: `${Math.max(0, item.value!) / top * 100}%` }} />
            {limit && <i className="visual-tick" style={{ left: limit }} />}</span>
        </div>
      ))}
      {chart.limit && <p className="visual-legend"><i className="visual-tick" />{chart.limit.label ?? amount(chart.limit.value, chart.unit)}</p>}
    </div>
  );
}

function MeterChart({ chart }: { chart: Chart }) {
  const value = chart.items[0].value!, total = chart.total!;
  return (
    <div className="visual-meter" data-level={meterLevel(chart)}>
      <p className="visual-figure"><b>{amount(value, chart.unit)}</b> of {amount(total, chart.unit)}
        <span>{value <= total ? `${amount(total - value, chart.unit)} left` : `${amount(value - total, chart.unit)} over`}</span></p>
      <div className="visual-track" title={`${chart.items[0].label}: ${percent(value, total)}% of ${amount(total, chart.unit)}`}>
        <span className="visual-bar"><span style={{ width: `${Math.min(100, percent(value, total))}%` }} /></span>
        {chart.mark && <i className="visual-mark" style={{ left: `${Math.min(100, chart.mark.value / total * 100)}%` }}
          title={chart.mark.label ?? amount(chart.mark.value, chart.unit)}><span>{chart.mark.label ?? amount(chart.mark.value, chart.unit)}</span></i>}
      </div>
    </div>
  );
}

function Line({ chart }: { chart: Chart }) {
  const values = chart.items.map((item) => item.value!);
  const bounds = chart.limit ? [...values, chart.limit.value] : values;
  const low = Math.min(...bounds), high = Math.max(...bounds), pad = (high - low) * 0.12 || 1;
  const [bottom, top] = [low - pad, high + pad];
  const width = 300, height = 130, left = 30, right = 8, above = 8, below = 18;
  const x = (index: number) => left + index * (width - left - right) / Math.max(1, values.length - 1);
  const y = (value: number) => above + (top - value) / (top - bottom) * (height - above - below);
  const path = values.map((value, index) => `${index ? "L" : "M"}${x(index).toFixed(1)} ${y(value).toFixed(1)}`).join(" ");
  // Gridlines at round values (1, 2 or 5 times a power of ten), three to five of them.
  const rough = (top - bottom) / 4, power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((times) => times * power).find((size) => size >= rough)!;
  const ticks = Array.from({ length: Math.floor(top / step) - Math.ceil(bottom / step) + 1 }, (_, index) => (Math.ceil(bottom / step) + index) * step);
  const every = Math.ceil(values.length / 8);
  return (
    <svg className="visual-line" viewBox={`0 0 ${width} ${height}`} role="img"
      aria-label={chart.items.map((item) => `${item.label} ${amount(item.value!, chart.unit)}`).join(", ")}>
      {ticks.map((tick) => (
        <g key={tick}><line className="visual-grid" x1={left} x2={width} y1={y(tick)} y2={y(tick)} />
          <text x={0} y={y(tick) + 3}>{amount(tick, chart.unit === "%" ? "%" : undefined)}</text></g>
      ))}
      {chart.limit && <g><line className="visual-goal" x1={left} x2={width} y1={y(chart.limit.value)} y2={y(chart.limit.value)} />
        <text x={left + 4} y={y(chart.limit.value) - 4}>{chart.limit.label ?? amount(chart.limit.value, chart.unit)}</text></g>}
      <path className="visual-area" d={`${path} L${x(values.length - 1).toFixed(1)} ${height - below} L${left} ${height - below} Z`} />
      <path className="visual-path" d={path} />
      {chart.items.map((item, index) => (
        <g key={item.label}>
          <title>{`${item.label}: ${amount(item.value!, chart.unit)}`}</title>
          <circle className="visual-hit" cx={x(index)} cy={y(item.value!)} r={9} />
          <circle className="visual-point" data-level={pastLimit(chart, item.value!) ? "low" : undefined} data-last={index === values.length - 1 || undefined}
            cx={x(index)} cy={y(item.value!)} r={index === values.length - 1 ? 4 : 2.5} />
          {index % every === 0 && <text x={x(index)} y={height - 4} textAnchor="middle">{item.label.slice(0, 6)}</text>}
        </g>
      ))}
    </svg>
  );
}

function Table({ chart }: { chart: Chart }) {
  const cellsOf = (item: Chart["items"][number]) => (item.cells?.length ?? 0) + (item.value !== undefined ? 1 : 0);
  const width = Math.max(chart.columns?.length ?? 0, 1 + Math.max(...chart.items.map(cellsOf)));
  return (
    <div className="visual-table">
      <table>
        {chart.columns && <thead><tr>{Array.from({ length: width }, (_, index) => <th key={index}>{chart.columns![index] ?? ""}</th>)}</tr></thead>}
        <tbody>
          {chart.items.map((item) => {
            const cells = [...item.cells ?? [], ...item.value !== undefined ? [amount(item.value, chart.unit)] : []];
            return (
              <tr key={item.label} data-best={item.label === chart.best || undefined}>
                <td>{item.label === chart.best && <Check size={12} />}{item.label}</td>
                {Array.from({ length: width - 1 }, (_, index) => <td key={index}>{cells[index] ?? ""}</td>)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** A chart a reply shows (D90), drawn by its kind under its title and where its numbers came from. */
export function ReplyChart({ chart }: { chart: Chart }) {
  return (
    <figure className="visual-card" data-kind="chart">
      <header className="visual-head"><b>{chart.title}</b>{chart.source && <span className="visual-aside">{chart.source}</span>}</header>
      <div className="visual-body">
        {chart.kind === "bars" ? <Bars chart={chart} /> : chart.kind === "meter" ? <MeterChart chart={chart} />
          : chart.kind === "line" ? <Line chart={chart} /> : <Table chart={chart} />}
      </div>
    </figure>
  );
}
