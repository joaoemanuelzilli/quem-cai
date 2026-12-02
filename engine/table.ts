// Classificação em tempo real: campanha antes da rodada + placares de agora.

import { TEAMS, h2h } from './dados.ts';
import { rankKey } from './relegation.ts';
import type { Code, LiveMatch } from './types.ts';

export interface Row {
  code: Code;
  pos: number;
  /** Posição antes da rodada. */
  was: number;
  pts: number;
  games: number;
  w: number;
  gd: number;
  gf: number;
  /** Está em campo ou já jogou nesta rodada. */
  playing: boolean;
}

export function liveTable(matches: LiveMatch[]): Row[] {
  const delta = new Map<Code, { gf: number; ga: number; on: boolean }>();
  for (const m of matches) {
    const on = m.phase !== 'pre';
    delta.set(m.home, { gf: m.hg, ga: m.ag, on });
    delta.set(m.away, { gf: m.ag, ga: m.hg, on });
  }
  const rows = TEAMS.map((t, i) => {
    const d = delta.get(t.code) ?? { gf: 0, ga: 0, on: false };
    const win = d.on && d.gf > d.ga ? 1 : 0;
    const draw = d.on && d.gf === d.ga ? 1 : 0;
    const row: Row = {
      code: t.code,
      pos: 0,
      was: i + 1,
      pts: t.pts + 3 * win + draw,
      games: t.w + t.d + t.l + (d.on ? 1 : 0),
      w: t.w + win,
      gd: t.gf - t.ga + d.gf - d.ga,
      gf: t.gf + d.gf,
      playing: d.on,
    };
    return { row, key: rankKey(row.pts, row.w, row.gd, row.gf) };
  });
  rows.sort((a, b) => b.key - a.key || -h2h(a.row.code, b.row.code) || a.row.was - b.row.was);
  return rows.map(({ row }, i) => ({ ...row, pos: i + 1 }));
}
