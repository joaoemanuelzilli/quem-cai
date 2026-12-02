// Modelo de gols de um jogo em andamento.
//
// Cada time marca seguindo um processo de Poisson. A média do jogo inteiro vem das cotações
// (dados.ts) e o que falta do jogo define quanto dessa média ainda está por vir. Um cartão
// vermelho muda o ritmo dos dois lados.

import type { LiveMatch, Phase, Rates } from './types.ts';

/** Duração esperada de cada tempo, já com acréscimos. */
const FIRST_HALF = 48;
const SECOND_HALF = 52;

/** Sai mais gol no segundo tempo: cerca de 44% antes do intervalo e 56% depois. */
const GOALS_FIRST_HALF = 0.44;

/** Cartão tem ainda mais peso no fim: cerca de 35% antes do intervalo. */
const CARDS_FIRST_HALF = 0.35;

/** Efeito de um jogador a menos (Vecer, Kopriva e Ichiba, 2009). */
const RED_OWN = 0.67;
const RED_OPPONENT = 1.25;

type Clock = { phase: Phase; minute: number; added: number };

function share(c: Clock, firstHalfWeight: number): number {
  const second = 1 - firstHalfWeight;
  switch (c.phase) {
    case 'pre':
      return 1;
    case '1T': {
      const elapsed = Math.min(c.minute, 45) + c.added;
      // dentro dos acréscimos sempre sobra pelo menos um minuto de bola rolando
      const left = Math.max(FIRST_HALF - elapsed, c.added > 0 ? 1 : 0);
      return (firstHalfWeight * left) / FIRST_HALF + second;
    }
    case 'int':
      return second;
    case '2T': {
      const elapsed = Math.min(c.minute, 90) - 45 + c.added;
      const left = Math.max(SECOND_HALF - elapsed, 1);
      return (second * left) / SECOND_HALF;
    }
    case 'fim':
      return 0;
  }
}

/** Fração dos gols esperados que ainda pode sair. */
export const goalShare = (c: Clock) => share(c, GOALS_FIRST_HALF);

/** Fração dos cartões esperados que ainda pode sair. */
export const cardShare = (c: Clock) => share(c, CARDS_FIRST_HALF);

/** Probabilidades de Poisson de 0 até cobrir praticamente toda a massa. */
export function poisson(lambda: number, eps = 1e-11, max = 15): number[] {
  const out = [Math.exp(-lambda)];
  let acc = out[0];
  for (let k = 1; k <= max && 1 - acc > eps; k++) {
    out.push((out[k - 1] * lambda) / k);
    acc += out[k];
  }
  return out;
}

/** Gols esperados de cada lado daqui até o apito final. */
export function remainingRates(m: LiveMatch, rates: Rates): Rates {
  const left = goalShare(m);
  const diff = Math.max(-2, Math.min(2, m.redsHome - m.redsAway)); // > 0: mandante com menos gente
  const home = diff >= 0 ? RED_OWN ** diff : RED_OPPONENT ** -diff;
  const away = diff >= 0 ? RED_OPPONENT ** diff : RED_OWN ** -diff;
  return { home: rates.home * left * home, away: rates.away * left * away };
}

export interface ScoreState {
  /** Placar final nesse cenário. */
  hg: number;
  ag: number;
  p: number;
}

/**
 * Todos os placares finais possíveis de um jogo, com a chance de cada um.
 *
 * `drop` é a massa de probabilidade que pode ficar de fora: os placares mais improváveis
 * (um 9 a 7, por exemplo) são descartados até esse limite e o resto é renormalizado.
 */
export function finalScores(m: LiveMatch, rates: Rates, drop = 0): ScoreState[] {
  if (m.phase === 'fim') return [{ hg: m.hg, ag: m.ag, p: 1 }];
  const r = remainingRates(m, rates);
  const ph = poisson(r.home);
  const pa = poisson(r.away);
  let out: ScoreState[] = [];
  for (let i = 0; i < ph.length; i++)
    for (let j = 0; j < pa.length; j++) out.push({ hg: m.hg + i, ag: m.ag + j, p: ph[i] * pa[j] });
  if (drop > 0) {
    out.sort((a, b) => b.p - a.p);
    let acc = 0;
    let n = 0;
    while (n < out.length && acc < 1 - drop) acc += out[n++].p;
    out = out.slice(0, n);
  }
  let total = 0;
  for (const s of out) total += s.p;
  for (const s of out) s.p /= total;
  return out;
}
