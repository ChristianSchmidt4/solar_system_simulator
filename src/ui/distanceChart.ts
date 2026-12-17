import { distanceUnit, formatDistance } from '../simulation/format';
import { nearestSampleIndex } from '../simulation/distanceHistory';
import type { DistanceSample } from '../simulation/distanceHistory';

const PAD = { left: 48, right: 8, top: 20, bottom: 22 };
const LINE_COLOR = '#9fd8ff';
const AXIS_COLOR = 'rgba(159, 216, 255, 0.35)';
const TEXT_COLOR = 'rgba(232, 236, 245, 0.75)';
const TOOLTIP_BG = 'rgba(10, 14, 28, 0.92)';

const hoveredIndex = new WeakMap<HTMLCanvasElement, number>();

/** Zeichnet den Entfernungsverlauf als Liniendiagramm mit Datum auf der Zeitachse. */
export function drawDistanceChart(canvas: HTMLCanvasElement, samples: readonly DistanceSample[]): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  const first = samples[0];
  const last = samples[samples.length - 1];
  if (!first || !last) return;

  const plotWidth = width - PAD.left - PAD.right;
  const plotHeight = height - PAD.top - PAD.bottom;
  const timeSpan = Math.max(last.timeMs - first.timeMs, 1);
  let minKm = Infinity;
  let maxKm = -Infinity;
  for (const s of samples) {
    minKm = Math.min(minKm, s.distanceKm);
    maxKm = Math.max(maxKm, s.distanceKm);
  }
  const kmSpan = Math.max(maxKm - minKm, 1);
  const pointX = (s: DistanceSample): number => PAD.left + ((s.timeMs - first.timeMs) / timeSpan) * plotWidth;
  const pointY = (s: DistanceSample): number => PAD.top + (1 - (s.distanceKm - minKm) / kmSpan) * plotHeight;

  ctx.strokeStyle = AXIS_COLOR;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD.left, PAD.top);
  ctx.lineTo(PAD.left, height - PAD.bottom);
  ctx.lineTo(width - PAD.right, height - PAD.bottom);
  ctx.stroke();

  const unit = distanceUnit(maxKm);
  const tick = (km: number): string =>
    (km / unit.divisor).toLocaleString('de-DE', { minimumFractionDigits: unit.decimals, maximumFractionDigits: unit.decimals });
  ctx.fillStyle = TEXT_COLOR;
  ctx.font = '10px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`Entfernung (${unit.unit})`, 2, 4);
  ctx.textAlign = 'right';
  ctx.fillText(tick(maxKm), PAD.left - 4, PAD.top);
  ctx.textBaseline = 'bottom';
  ctx.fillText(tick(minKm), PAD.left - 4, height - PAD.bottom);

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText(formatDate(first.timeMs), PAD.left, height - PAD.bottom + 4);
  ctx.textAlign = 'right';
  ctx.fillText(formatDate(last.timeMs), width - PAD.right, height - PAD.bottom + 4);

  ctx.strokeStyle = LINE_COLOR;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  samples.forEach((s, i) => {
    if (i === 0) ctx.moveTo(pointX(s), pointY(s));
    else ctx.lineTo(pointX(s), pointY(s));
  });
  ctx.stroke();

  const index = hoveredIndex.get(canvas);
  const hovered = index === undefined ? undefined : samples[index];
  if (!hovered) return;
  const hx = pointX(hovered);
  const hy = pointY(hovered);
  ctx.strokeStyle = AXIS_COLOR;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(hx, PAD.top);
  ctx.lineTo(hx, height - PAD.bottom);
  ctx.stroke();
  ctx.fillStyle = LINE_COLOR;
  ctx.beginPath();
  ctx.arc(hx, hy, 3, 0, Math.PI * 2);
  ctx.fill();
  drawTooltip(ctx, width, hx, [formatDistance(hovered.distanceKm), formatDateTime(hovered.timeMs)]);
}

/** Tooltip neben dem Punkt; wechselt die Seite, wenn er am rechten Rand keinen Platz hätte. */
function drawTooltip(ctx: CanvasRenderingContext2D, canvasWidth: number, x: number, lines: readonly string[]): void {
  ctx.font = '10px system-ui, sans-serif';
  const lineHeight = 13;
  const boxWidth = Math.max(...lines.map((line) => ctx.measureText(line).width)) + 8;
  const boxHeight = lines.length * lineHeight + 6;
  const offset = 6;
  const preferredX = x + offset + boxWidth > canvasWidth ? x - offset - boxWidth : x + offset;
  const boxX = Math.min(Math.max(preferredX, 0), canvasWidth - boxWidth);
  const boxY = PAD.top;
  ctx.fillStyle = TOOLTIP_BG;
  ctx.fillRect(boxX, boxY, boxWidth, boxHeight);
  ctx.strokeStyle = AXIS_COLOR;
  ctx.strokeRect(boxX + 0.5, boxY + 0.5, boxWidth - 1, boxHeight - 1);
  ctx.fillStyle = TEXT_COLOR;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  lines.forEach((line, i) => ctx.fillText(line, boxX + 4, boxY + 3 + i * lineHeight));
}

/** Zeigt beim Überfahren den nächsten Messpunkt mit Entfernung und Zeitpunkt. */
export function attachDistanceHover(canvas: HTMLCanvasElement, getSamples: () => readonly DistanceSample[]): void {
  canvas.addEventListener('mousemove', (event) => {
    const samples = getSamples();
    const first = samples[0];
    const last = samples[samples.length - 1];
    if (!first || !last) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const plotWidth = canvas.width - PAD.left - PAD.right;
    const fraction = Math.min(1, Math.max(0, (x - PAD.left) / plotWidth));
    const timeMs = first.timeMs + fraction * (last.timeMs - first.timeMs);
    hoveredIndex.set(canvas, nearestSampleIndex(samples, timeMs));
    drawDistanceChart(canvas, samples);
  });
  canvas.addEventListener('mouseleave', () => {
    hoveredIndex.delete(canvas);
    drawDistanceChart(canvas, getSamples());
  });
}

function formatDate(timeMs: number): string {
  return new Date(timeMs).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
}

function formatDateTime(timeMs: number): string {
  const text = new Date(timeMs).toLocaleString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  });
  return `${text} UTC`;
}
