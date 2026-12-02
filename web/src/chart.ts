// Gráfico minuto a minuto. O eixo vertical segue o campo lá de cima: quanto mais embaixo,
// mais perto de cair.

import { V_END, V_HALFTIME } from '../../engine/clock.ts';
import { TEAM, THREATENED } from '../../engine/dados.ts';
import type { Code } from '../../engine/types.ts';

export const COLOR: Record<Code, string> = {
  COR: '#b9c7bf',
  MIR: '#f7cb15',
  BOT: '#ffffff',
  INT: '#ff5a4a',
  GRE: '#5cc4ff',
};

/** Corinthians e Botafogo são alvinegros: o tracejado separa um do outro. */
const DASH: Record<Code, string> = { COR: '5 4' };

export interface Point {
  v: number;
  p: number[]; // na ordem de THREATENED
}

export interface Mark {
  v: number;
}

export interface ChartInput {
  points: Point[];
  marks: Mark[];
  /** Minuto em destaque (o de agora ou o que a pessoa escolheu). */
  cursor: number;
  vNow: number;
}

const M = { top: 14, right: 16, bottom: 26, left: 38 };

const TICKS: [number, string][] = [
  [0, 'início'],
  [15, "15'"],
  [30, "30'"],
  [V_HALFTIME, 'intervalo'],
  [65, "60'"],
  [80, "75'"],
  [95, "90'"],
  [V_END, 'fim'],
];

export function drawChart(el: HTMLElement, input: ChartInput): void {
  const width = Math.max(280, el.clientWidth);
  const height = width < 520 ? 230 : 290;
  const w = width - M.left - M.right;
  const h = height - M.top - M.bottom;
  const x = (v: number) => M.left + (v / V_END) * w;
  const y = (p: number) => M.top + p * h;
  const small = width < 520;

  let s = `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Chance de cair de cada time ao longo da rodada">`;

  // faixa do intervalo e linhas de referência
  s += `<rect x="${x(V_HALFTIME) - 3}" y="${M.top}" width="6" height="${h}" class="g-intervalo"/>`;
  for (const p of [0, 0.25, 0.5, 0.75, 1]) {
    s += `<line x1="${M.left}" x2="${width - M.right}" y1="${y(p)}" y2="${y(p)}" class="${p === 1 ? 'g-corte' : 'g-grade'}"/>`;
    if (p !== 0.25 && p !== 0.75) s += `<text x="${M.left - 8}" y="${y(p) + 4}" class="g-eixo" text-anchor="end">${p * 100}%</text>`;
  }
  for (const [v, label] of TICKS) {
    if (small && (v === 15 || v === 80)) continue;
    s += `<text x="${x(v)}" y="${height - 7}" class="g-eixo" text-anchor="${v === 0 ? 'start' : v === V_END ? 'end' : 'middle'}">${label}</text>`;
  }

  // gols dos jogos que decidem
  for (const m of input.marks) s += `<line x1="${x(m.v)}" x2="${x(m.v)}" y1="${M.top}" y2="${M.top + h}" class="g-gol"/>`;

  // uma linha por time
  if (input.points.length) {
    THREATENED.forEach((code, t) => {
      const d = input.points.map((pt, i) => `${i ? 'L' : 'M'}${x(pt.v).toFixed(1)} ${y(pt.p[t]).toFixed(1)}`).join('');
      s += `<path d="${d}" class="g-linha" stroke="${COLOR[code]}"${DASH[code] ? ` stroke-dasharray="${DASH[code]}"` : ''}><title>${TEAM[code].name}</title></path>`;
    });
    const at = input.points.reduce((best, pt) => (Math.abs(pt.v - input.cursor) < Math.abs(best.v - input.cursor) ? pt : best));
    s += `<line x1="${x(at.v)}" x2="${x(at.v)}" y1="${M.top}" y2="${M.top + h}" class="g-cursor"/>`;
    THREATENED.forEach((code, t) => {
      s += `<circle cx="${x(at.v)}" cy="${y(at.p[t])}" r="4.5" fill="${COLOR[code]}" class="g-ponto"/>`;
    });
  }
  s += '</svg>';
  el.innerHTML = s;
}

/** Converte a posição do ponteiro em minuto virtual. */
export function pointerV(el: HTMLElement, clientX: number): number {
  const box = el.getBoundingClientRect();
  const w = box.width - M.left - M.right;
  const v = Math.round(((clientX - box.left - M.left) / w) * V_END);
  return Math.max(0, Math.min(V_END, v));
}
