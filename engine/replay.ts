// A rodada num minuto qualquer.
//
// Como os lances chegam com o minuto em que aconteceram, o estado dos dez jogos em qualquer
// ponto da noite é uma função pura dos lances até ali. É isso que alimenta o gráfico minuto a
// minuto e a volta no tempo do site, sem precisar guardar histórico em servidor.

import { V_END, fromV, toV } from './clock.ts';
import type { LiveMatch } from './types.ts';

/** Minuto virtual em que a rodada está: o do jogo mais adiantado. */
export function roundV(matches: LiveMatch[]): number {
  return Math.max(0, ...matches.map((m) => toV(m.phase, m.minute, m.added)));
}

/** Todos os jogos já terminaram? */
export const roundOver = (matches: LiveMatch[]) => matches.every((m) => m.phase === 'fim');

/** O jogo como estava no minuto virtual `v`. */
export function matchAt(m: LiveMatch, v: number): LiveMatch {
  const now = toV(m.phase, m.minute, m.added);
  if (v >= now) return m;
  const events = m.events.filter((e) => e.v <= v);
  const count = (kind: string, side: string) => events.filter((e) => e.kind === kind && e.side === side).length;

  // Se a ESPN ainda não listou algum gol, o placar oficial vale mais que a soma dos lances.
  // Os gols sem minuto conhecido entram só no estado atual, nunca no passado
  const clock = v >= V_END ? { phase: 'fim' as const, minute: 90, added: 0 } : fromV(v);
  return {
    ...m,
    ...clock,
    hg: count('gol', 'home'),
    ag: count('gol', 'away'),
    redsHome: count('vermelho', 'home'),
    redsAway: count('vermelho', 'away'),
    yellowsHome: count('amarelo', 'home'),
    yellowsAway: count('amarelo', 'away'),
    events,
  };
}

export const roundAt = (matches: LiveMatch[], v: number) => matches.map((m) => matchAt(m, v));

/** Assinatura do que importa para a conta: muda só quando a previsão pode mudar. */
export function signature(matches: LiveMatch[], ids: string[]): string {
  return ids
    .map((id) => {
      const m = matches.find((x) => x.id === id)!;
      return [m.phase, m.minute, m.added, m.hg, m.ag, m.redsHome, m.redsAway, m.yellowsHome, m.yellowsAway].join('.');
    })
    .join('|');
}
