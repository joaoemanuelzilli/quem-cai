// Relógio da rodada.
//
// Os dez jogos começam juntos, então dá para colocar todos numa régua só. O "minuto virtual"
// achata os acréscimos para a régua não depender de quanto cada árbitro deu:
//
//    0        pré-jogo
//    1..45    primeiro tempo
//    46..49   acréscimos do primeiro tempo
//    50       intervalo
//    51..95   segundo tempo (minuto 46 a 90)
//    96..105  acréscimos do segundo tempo
//    106      fim de jogo

import type { Phase } from './types.ts';

export const V_HALFTIME = 50;
export const V_END = 106;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Minuto virtual de um lance a partir do minuto de jogo ("45'+2'" = minute 45, added 2). */
export function eventV(minute: number, added: number): number {
  if (minute <= 45) return added > 0 ? 45 + clamp(added, 1, 4) : clamp(minute, 1, 45);
  if (minute <= 90 && added === 0) return minute + 5;
  return 95 + clamp(added || minute - 90, 1, 10);
}

/** Minuto virtual em que um jogo está agora. */
export function toV(phase: Phase, minute: number, added: number): number {
  switch (phase) {
    case 'pre':
      return 0;
    case '1T':
      return added > 0 || minute > 45 ? 45 + clamp(added || minute - 45, 1, 4) : clamp(minute, 1, 45);
    case 'int':
      return V_HALFTIME;
    case '2T':
      return minute <= 90 && added === 0 ? 50 + clamp(minute - 45, 1, 45) : 95 + clamp(added || minute - 90, 1, 10);
    case 'fim':
      return V_END;
  }
}

/** Caminho de volta: em que ponto do jogo cai um minuto virtual. */
export function fromV(v: number): { phase: Phase; minute: number; added: number } {
  if (v <= 0) return { phase: 'pre', minute: 0, added: 0 };
  if (v <= 45) return { phase: '1T', minute: v, added: 0 };
  if (v < V_HALFTIME) return { phase: '1T', minute: 45, added: v - 45 };
  if (v === V_HALFTIME) return { phase: 'int', minute: 45, added: 0 };
  if (v <= 95) return { phase: '2T', minute: v - 5, added: 0 };
  if (v < V_END) return { phase: '2T', minute: 90, added: v - 95 };
  return { phase: 'fim', minute: 90, added: 0 };
}

/** Texto curto do relógio, do jeito que aparece num placar de TV. */
export function clockLabel(phase: Phase, minute: number, added: number): string {
  switch (phase) {
    case 'pre':
      return '';
    case 'int':
      return 'Intervalo';
    case 'fim':
      return 'Fim';
    default:
      return added > 0 ? `${minute}+${added}'` : `${Math.max(minute, 1)}'`;
  }
}

/** Lê "67'", "45'+2'" ou "90'+12'". */
export function parseClock(display: string | undefined): { minute: number; added: number } | null {
  const m = /(\d+)'?(?:\s*\+\s*(\d+))?/.exec(display ?? '');
  if (!m) return null;
  return { minute: Number(m[1]), added: m[2] ? Number(m[2]) : 0 };
}
