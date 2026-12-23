// Gewichtsdiagramm: Einzelmessungen als Punkte, Trend als Linie, Zielgewicht gestrichelt, Zeitraum wählbar. Tippen, Zeigen oder Pfeiltasten zeigen die Werte eines Tages.

import { type KeyboardEvent, type PointerEvent, useMemo, useState } from "react";
import { CHART_RANGES, type ChartRange, type WeightChart as Chart, formatChartDay, formatChartKg, mapTo, safeRange, weightChart } from "../domain/chart";
import { formatDate, formatKg, formatOneDecimal } from "../domain/format";
import type { WeightMeasurement } from "../domain/model";
import { type LogicalDate, daysBetween } from "../domain/time";

const W = 340;
const H = 200;
const LEFT = 34;
const RIGHT = 26;
const TOP = 10;
const BOTTOM = 24;
const PLOT_W = W - LEFT - RIGHT;
const PLOT_H = H - TOP - BOTTOM;
/** Ab so vielen Messungen werden die Punkte kleiner gezeichnet. */
const DENSE = 60;
const TARGET_NOTE = { INSIDE: "", BELOW: " (weiter unten)", ABOVE: " (weiter oben)" };

export function WeightChart({ weights, today, targetKg }: { weights: WeightMeasurement[]; today: LogicalDate; targetKg: number | null }) {
  const [range, setRange] = useState<ChartRange>("1W");
  const chart = useMemo(() => weightChart(range, today, weights, targetKg), [range, today, weights, targetKg]);
  return (
    <>
      <div className="segments" role="group" aria-label="Zeitraum">
        {CHART_RANGES.map((r) => (
          <button key={r.key} aria-pressed={r.key === range} aria-label={r.name} onClick={() => setRange(r.key)}>{r.label}</button>
        ))}
      </div>
      <div className="card chart">
        {chart ? <Plot key={range} chart={chart} rangeName={CHART_RANGES.find((r) => r.key === range)!.name} />
          : <p className="empty muted">Keine Messung in diesem Zeitraum</p>}
      </div>
    </>
  );
}

function Plot({ chart, rangeName }: { chart: Chart; rangeName: string }) {
  const { start, today, points, trend, target, xTicks, yTicks } = chart;
  const [picked, setPicked] = useState<LogicalDate | null>(null);
  const span = daysBetween(start, today);
  const [x0, x1] = safeRange(0, span);
  const x = (date: LogicalDate) => LEFT + mapTo(daysBetween(start, date), x0, x1, PLOT_W);
  const y = (kg: number) => TOP + PLOT_H - mapTo(kg, yTicks[0]!, yTicks.at(-1)!, PLOT_H);
  const step = yTicks[1]! - yTicks[0]!;
  // Jeder Messtag hat einen Trendpunkt, dazu kommt der Trend am linken Rand.
  const selected = trend.find((p) => p.date === picked) ?? null;
  const dense = points.length > DENSE;

  const point = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const at = ((e.clientX - box.left) / box.width) * W;
    setPicked(trend.reduce((best, p) => (Math.abs(x(p.date) - at) < Math.abs(x(best.date) - at) ? p : best)).date);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") return setPicked(null);
    const by = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!by) return;
    e.preventDefault();
    const i = selected ? trend.indexOf(selected) + by : trend.length - 1;
    setPicked(trend[Math.min(Math.max(i, 0), trend.length - 1)]!.date);
  };

  const label = `Gewichtsdiagramm, Zeitraum ${rangeName}, Trend ${formatKg(chart.lastTrendKg)}, ${points.length} ${points.length === 1 ? "Messung" : "Messungen"} im Zeitraum${target ? `, Zielgewicht ${formatKg(target.kg)}` : ""}`;
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} tabIndex={0} onKeyDown={onKeyDown}
        onPointerDown={point} onPointerMove={point} onPointerLeave={(e) => e.pointerType === "mouse" && setPicked(null)}>
        {yTicks.map((kg) => (
          <g key={kg}>
            <line className="grid" x1={LEFT} x2={W - RIGHT} y1={y(kg)} y2={y(kg)} />
            <text x={LEFT - 6} y={y(kg)} textAnchor="end" dominantBaseline="central">{formatChartKg(kg, step)}</text>
          </g>
        ))}
        {xTicks.map((d) => <text key={d} x={x(d)} y={H - 6} textAnchor="middle">{formatChartDay(d, span)}</text>)}
        {target?.place === "INSIDE" && <line className="target" x1={LEFT} x2={W - RIGHT} y1={y(target.kg)} y2={y(target.kg)} />}
        {selected && <line className="cross" x1={x(selected.date)} x2={x(selected.date)} y1={TOP} y2={TOP + PLOT_H} />}
        {points.map((p, i) => <circle key={i} className={dense ? "point dense" : "point"} cx={x(p.date)} cy={y(p.kg)} r={dense ? 2 : 4} />)}
        <polyline className="trend" points={trend.map((p) => `${x(p.date)},${y(p.trendKg)}`).join(" ")} />
        {trend.length === 1 && <line className="trend" x1={x(trend[0]!.date) - 8} x2={x(trend[0]!.date) + 8} y1={y(trend[0]!.trendKg)} y2={y(trend[0]!.trendKg)} />}
        {selected && <circle className="mark" cx={x(selected.date)} cy={y(selected.trendKg)} r={4} />}
      </svg>
      <p className="readout" aria-live="polite">
        {selected ? readout(selected.date, selected.trendKg, points) : <span className="muted">Diagramm antippen, um Werte zu sehen</span>}
      </p>
      <ul className="keys muted" aria-hidden="true">
        <li><svg viewBox="0 0 16 10"><circle className="point" cx="8" cy="5" r="4" /></svg>Messung</li>
        <li><svg viewBox="0 0 16 10"><line className="trend" x1="0" x2="16" y1="5" y2="5" /></svg>Trend</li>
        {target && (
          <li>
            {target.place === "INSIDE" && <svg viewBox="0 0 16 10"><line className="target" x1="0" x2="16" y1="5" y2="5" /></svg>}
            Ziel {formatKg(target.kg)}{TARGET_NOTE[target.place]}
          </li>
        )}
      </ul>
    </>
  );
}

function readout(date: LogicalDate, trendKg: number, points: Chart["points"]): string {
  const kgs = points.filter((p) => p.date === date).map((p) => formatOneDecimal(p.kg));
  return `${formatDate(date)}: ${kgs.length ? `Messung ${kgs.join(" / ")} kg, ` : ""}Trend ${formatKg(trendKg)}`;
}
