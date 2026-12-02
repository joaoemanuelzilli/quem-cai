// Quem cai: enumeração exata dos cenários.
//
// Duas vagas do Z4 estão abertas e cinco clubes podem ocupá-las. O destino deles depende de
// quatro jogos: Remo x Corinthians, Grêmio x Mirassol, Santos x Botafogo e Cruzeiro x Inter.
// Para cada combinação de placares finais desses jogos montamos a classificação dos cinco,
// aplicamos os critérios de desempate do regulamento e vemos quem fica nas duas últimas
// posições. A chance de cada cenário é o produto das chances dos quatro placares.
//
// Para a conta caber num celular, três jogos são enumerados placar a placar e o quarto
// (o do Corinthians) entra de forma analítica: dado o que aconteceu nos outros três, só
// importa em que faixa da classificação o Corinthians termina, e a massa de cada faixa sai
// de uma soma acumulada. O resultado é idêntico ao da força bruta (ver test/).

import { CARDS, CARD_RATES, FIXTURE, TEAM, THREATENED, h2h } from './dados.ts';
import { cardShare, finalScores, poisson, type ScoreState } from './model.ts';
import type { Code, Forecast, LiveMatch, Result, TeamForecast } from './types.ts';

/** Massa de probabilidade descartada por jogo enumerado (placares absurdos). */
export const DROP = 1e-5;

const N = THREATENED.length; // 5
const IDX: Record<Code, number> = Object.fromEntries(THREATENED.map((c, i) => [c, i]));
const COR = IDX.COR;
const MIR = IDX.MIR;
const BOT = IDX.BOT;
const INT = IDX.INT;
const GRE = IDX.GRE;

/**
 * Campanha final de um time num único número, já na ordem do regulamento:
 * pontos, vitórias, saldo de gols, gols pró. Quem tem o número maior fica na frente.
 */
export function rankKey(pts: number, wins: number, gd: number, gf: number): number {
  return ((pts * 64 + wins) * 256 + (gd + 128)) * 256 + gf;
}

export interface Outcome {
  key: number;
  type: Result;
  p: number;
}

/** Campanha final de `code` se o jogo dele terminar `gf` a `ga`. */
export function outcome(code: Code, gf: number, ga: number, p = 1): Outcome {
  const t = TEAM[code];
  const type: Result = gf > ga ? 2 : gf === ga ? 1 : 0;
  const pts = t.pts + (type === 2 ? 3 : type);
  const wins = t.w + (type === 2 ? 1 : 0);
  return { key: rankKey(pts, wins, t.gf - t.ga + gf - ga, t.gf + gf), type, p };
}

/** Quem leva a melhor quando dois clubes empatam em pontos, vitórias, saldo e gols pró. */
export interface TieOdds {
  /** N x N: chance de a linha ficar à frente da coluna. */
  above: Float64Array;
  /** N x N: 1 se o confronto direto não resolve e a decisão vai para cartões ou sorteio. */
  cards: Uint8Array;
}

/**
 * Probabilidade de o Grêmio terminar à frente do Mirassol nos cartões: menos vermelhos e,
 * se continuar igual, menos amarelos. Persistindo o empate a CBF sorteia, então vale 50%.
 * Os cartões que ainda podem sair no jogo seguem Poisson com a média do campeonato.
 */
export function cardEdge(gm: LiveMatch | undefined): number {
  const left = gm ? cardShare(gm) : 1;
  const live = gm ?? { redsHome: 0, redsAway: 0, yellowsHome: 0, yellowsAway: 0 };
  const ahead = (baseA: number, baseB: number, rate: number): [number, number] => {
    // chance de A terminar com menos cartões que B, e chance de terminarem iguais
    const dist = poisson(rate * left);
    let less = 0;
    let same = 0;
    for (let i = 0; i < dist.length; i++)
      for (let j = 0; j < dist.length; j++) {
        const a = baseA + i;
        const b = baseB + j;
        if (a < b) less += dist[i] * dist[j];
        else if (a === b) same += dist[i] * dist[j];
      }
    return [less, same];
  };
  const [redLess, redSame] = ahead(CARDS.GRE.reds + live.redsHome, CARDS.MIR.reds + live.redsAway, CARD_RATES.reds);
  const [yelLess, yelSame] = ahead(
    CARDS.GRE.yellows + live.yellowsHome,
    CARDS.MIR.yellows + live.yellowsAway,
    CARD_RATES.yellows,
  );
  return redLess + redSame * (yelLess + 0.5 * yelSame);
}

/** Monta a matriz de desempate entre dois clubes: confronto direto e, depois, cartões. */
export function tieOdds(edgeGreMir: number): TieOdds {
  const above = new Float64Array(N * N).fill(0.5);
  const cards = new Uint8Array(N * N);
  for (let a = 0; a < N; a++)
    for (let b = 0; b < N; b++) {
      if (a === b) continue;
      const d = h2h(THREATENED[a], THREATENED[b]);
      // confronto direto igual: decide nos cartões. Só temos a contagem de Grêmio e Mirassol,
      // os outros pares ficam em 50% (ver README, limitações)
      above[a * N + b] = d > 0 ? 1 : d < 0 ? 0 : 0.5;
      cards[a * N + b] = d === 0 ? 1 : 0;
    }
  above[GRE * N + MIR] = edgeGreMir;
  above[MIR * N + GRE] = 1 - edgeGreMir;
  return { above, cards };
}

/** Resultado de `bottomTwo`: até 6 jeitos de preencher as duas vagas, cada um com seu peso. */
export interface Split {
  n: number;
  mask: Int32Array;
  w: Float64Array;
  /** A vaga foi decidida nos cartões ou no sorteio? */
  tie: boolean;
}

export const newSplit = (): Split => ({ n: 0, mask: new Int32Array(10), w: new Float64Array(10), tie: false });

const order = new Int32Array(N);

/**
 * Dadas as campanhas finais dos cinco, diz quem ocupa as duas últimas posições.
 * Quase sempre a resposta é única. Quando há empate completo bem na linha de corte,
 * o peso é dividido conforme o critério seguinte do regulamento.
 */
export function bottomTwo(keys: ArrayLike<number>, odds: TieOdds, out: Split): void {
  // ordenação por inserção, do pior para o melhor
  for (let i = 0; i < N; i++) {
    let j = i;
    while (j > 0 && keys[order[j - 1]] > keys[i]) {
      order[j] = order[j - 1];
      j--;
    }
    order[j] = i;
  }
  const cut = keys[order[1]];
  if (cut !== keys[order[2]]) {
    out.n = 1;
    out.mask[0] = (1 << order[0]) | (1 << order[1]);
    out.w[0] = 1;
    out.tie = false;
    return;
  }

  // empate em todos os critérios de campo entre o penúltimo e o antepenúltimo
  const below = keys[order[0]] < cut ? 1 << order[0] : 0;
  const first = below ? 1 : 0;
  let last = 2;
  while (last + 1 < N && keys[order[last + 1]] === cut) last++;
  const size = last - first + 1;
  const slots = below ? 1 : 2;

  if (size === 2) {
    // empate entre dois: confronto direto e cartões
    const a = order[first];
    const b = order[last];
    const aAbove = odds.above[a * N + b];
    out.tie = odds.cards[a * N + b] === 1;
    out.n = 2;
    out.mask[0] = below | (1 << a);
    out.w[0] = 1 - aAbove;
    out.mask[1] = below | (1 << b);
    out.w[1] = aAbove;
    return;
  }

  // três ou mais empatados: o regulamento pula o confronto direto e vai aos cartões.
  // Sem a contagem de todos, cada um tem a mesma chance (cenário raríssimo)
  out.tie = true;
  out.n = 0;
  if (slots === 1) {
    for (let i = first; i <= last; i++) {
      out.mask[out.n] = below | (1 << order[i]);
      out.w[out.n++] = 1 / size;
    }
  } else {
    const combos = (size * (size - 1)) / 2;
    for (let i = first; i <= last; i++)
      for (let j = i + 1; j <= last; j++) {
        out.mask[out.n] = (1 << order[i]) | (1 << order[j]);
        out.w[out.n++] = 1 / combos;
      }
  }
}

function lowerBound(a: Float64Array, n: number, x: number): number {
  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (a[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

interface Segment {
  n: number;
  keys: Float64Array;
  /** cum[i] = massa das campanhas piores que keys[i]; cum[n] = massa total. */
  cum: Float64Array;
}

function segment(list: Outcome[]): Segment {
  const sorted = [...list].sort((a, b) => a.key - b.key);
  const keys = new Float64Array(sorted.length);
  const cum = new Float64Array(sorted.length + 1);
  sorted.forEach((o, i) => {
    keys[i] = o.key;
    cum[i + 1] = cum[i] + o.p;
  });
  return { n: sorted.length, keys, cum };
}

export interface Inputs {
  /** Placares finais possíveis de cada jogo decisivo. */
  cor: ScoreState[]; // Remo x Corinthians
  gm: ScoreState[]; // Grêmio x Mirassol
  bot: ScoreState[]; // Santos x Botafogo
  int: ScoreState[]; // Cruzeiro x Inter
  odds: TieOdds;
}

/** Tira o ruído de ponto flutuante das pontas: 0,9999999999 é 1. */
const snap = (p: number) => (p > 1 - 1e-9 ? 1 : p < 1e-15 ? 0 : p);

/** Acumulador comum à enumeração rápida e à força bruta. */
export class Tally {
  pair = new Float64Array(1 << N);
  /** relBy[time * 3 + resultado] = massa em que o time cai com aquele resultado. */
  relBy = new Float64Array(N * 3);
  resBy = new Float64Array(N * 3);
  tie = 0;

  add(split: Split, weight: number, types: ArrayLike<number>): void {
    for (let s = 0; s < split.n; s++) {
      const w = weight * split.w[s];
      if (w === 0) continue;
      const mask = split.mask[s];
      this.pair[mask] += w;
      for (let t = 0; t < N; t++) if (mask & (1 << t)) this.relBy[t * 3 + types[t]] += w;
    }
    if (split.tie) this.tie += weight;
  }

  /** Caso sem empate na linha de corte: caem `a` e `b`, sem divisão de peso. */
  addPair(mask: number, a: number, b: number, w: number, types: ArrayLike<number>): void {
    this.pair[mask] += w;
    this.relBy[a * 3 + types[a]] += w;
    this.relBy[b * 3 + types[b]] += w;
  }

  result(cardEdgeValue: number): Forecast {
    const teams: TeamForecast[] = THREATENED.map((code, t) => {
      const pResult: [number, number, number] = [this.resBy[t * 3], this.resBy[t * 3 + 1], this.resBy[t * 3 + 2]];
      const rel = [this.relBy[t * 3], this.relBy[t * 3 + 1], this.relBy[t * 3 + 2]];
      const relIf = rel.map((r, i) => (pResult[i] > 0 ? snap(r / pResult[i]) : NaN)) as [number, number, number];
      return { code, pRel: snap(rel[0] + rel[1] + rel[2]), pResult, relIf };
    });
    const pairs: Forecast['pairs'] = [];
    for (let a = 0; a < N; a++)
      for (let b = a + 1; b < N; b++) {
        const p = this.pair[(1 << a) | (1 << b)];
        if (p > 0) pairs.push({ a: THREATENED[a], b: THREATENED[b], p });
      }
    pairs.sort((x, y) => y.p - x.p);
    return { teams, pairs, pTiebreak: this.tie, cardEdge: cardEdgeValue };
  }
}

function sideOutcomes(scores: ScoreState[], code: Code, home: boolean): Outcome[] {
  return scores.map((s) => (home ? outcome(code, s.hg, s.ag, s.p) : outcome(code, s.ag, s.hg, s.p)));
}

function marginals(tally: Tally, t: number, list: Outcome[]): void {
  for (const o of list) tally.resBy[t * 3 + o.type] += o.p;
}

/** Enumeração exata. Três jogos placar a placar, o do Corinthians por soma acumulada. */
export function enumerate(inp: Inputs, cardEdgeValue = inp.odds.above[GRE * N + MIR]): Forecast {
  const tally = new Tally();
  const corAll = sideOutcomes(inp.cor, 'COR', false);
  const gre = sideOutcomes(inp.gm, 'GRE', true);
  const mir = sideOutcomes(inp.gm, 'MIR', false);
  const bot = sideOutcomes(inp.bot, 'BOT', false);
  const int = sideOutcomes(inp.int, 'INT', false);
  marginals(tally, COR, corAll);
  marginals(tally, GRE, gre);
  marginals(tally, MIR, mir);
  marginals(tally, BOT, bot);
  marginals(tally, INT, int);

  // Corinthians separado por resultado (derrota, empate, vitória), cada grupo ordenado
  const corSeg = [0, 1, 2].map((type) => segment(corAll.filter((o) => o.type === type)));

  const keys = new Float64Array(N);
  const types = new Int32Array(N);
  const split = newSplit();
  const odds = inp.odds;

  for (let g = 0; g < gre.length; g++) {
    const pg = gre[g].p;
    keys[GRE] = gre[g].key;
    keys[MIR] = mir[g].key;
    types[GRE] = gre[g].type;
    types[MIR] = mir[g].type;
    for (let i = 0; i < int.length; i++) {
      const pgi = pg * int[i].p;
      keys[INT] = int[i].key;
      types[INT] = int[i].type;
      for (let b = 0; b < bot.length; b++) {
        const p = pgi * bot[b].p;
        keys[BOT] = bot[b].key;
        types[BOT] = bot[b].type;

        // as duas piores campanhas entre os outros quatro (e a terceira, para saber se há empate no corte)
        let r1 = Infinity;
        let r2 = Infinity;
        let r3 = Infinity;
        let t1 = 0;
        let t2 = 0;
        for (let t = 1; t < N; t++) {
          const k = keys[t];
          if (k < r1) {
            r3 = r2;
            r2 = r1;
            t2 = t1;
            r1 = k;
            t1 = t;
          } else if (k < r2) {
            r3 = r2;
            r2 = k;
            t2 = t;
          } else if (k < r3) r3 = k;
        }
        // sem empate na linha de corte, os dois piores já são a resposta quando o Corinthians fica acima
        const cutClear = r2 < r3;
        const bottom = (1 << t1) | (1 << t2);

        for (let type = 0; type < 3; type++) {
          const seg = corSeg[type];
          if (seg.n === 0) continue;
          types[COR] = type;
          const total = seg.cum[seg.n];

          // atalho: Corinthians acima da linha de corte em todos os placares desse grupo
          if (seg.keys[0] > r2) {
            if (cutClear) tally.addPair(bottom, t1, t2, p * total, types);
            else {
              keys[COR] = r2 + 0.5;
              bottomTwo(keys, odds, split);
              tally.add(split, p * total, types);
            }
            continue;
          }

          const i1 = lowerBound(seg.keys, seg.n, r1);
          const eq1 = i1 < seg.n && seg.keys[i1] === r1 ? 1 : 0;
          const i2 = r2 > r1 ? lowerBound(seg.keys, seg.n, r2) : i1 + eq1;
          const eq2 = r2 > r1 && i2 < seg.n && seg.keys[i2] === r2 ? 1 : 0;

          const below = seg.cum[i1]; // pior que todos
          const atR1 = seg.cum[i1 + eq1] - seg.cum[i1]; // empatado com o pior
          const between = seg.cum[i2] - seg.cum[i1 + eq1]; // entre o pior e o segundo pior
          const atR2 = seg.cum[i2 + eq2] - seg.cum[i2]; // empatado com o segundo pior
          const above = total - seg.cum[i2 + eq2]; // acima da linha de corte

          if (below > 0) {
            if (r1 < r2) tally.addPair((1 << COR) | (1 << t1), COR, t1, p * below, types);
            else {
              keys[COR] = r1 - 1;
              bottomTwo(keys, odds, split);
              tally.add(split, p * below, types);
            }
          }
          if (atR1 > 0) {
            keys[COR] = r1;
            bottomTwo(keys, odds, split);
            tally.add(split, p * atR1, types);
          }
          if (between > 0) tally.addPair((1 << COR) | (1 << t1), COR, t1, p * between, types);
          if (atR2 > 0) {
            keys[COR] = r2;
            bottomTwo(keys, odds, split);
            tally.add(split, p * atR2, types);
          }
          if (above > 0) {
            if (cutClear) tally.addPair(bottom, t1, t2, p * above, types);
            else {
              keys[COR] = r2 + 0.5;
              bottomTwo(keys, odds, split);
              tally.add(split, p * above, types);
            }
          }
        }
      }
    }
  }
  return tally.result(cardEdgeValue);
}

/** Força bruta sobre os quatro jogos. Lenta, existe para conferir a enumeração rápida. */
export function bruteForce(inp: Inputs, cardEdgeValue = inp.odds.above[GRE * N + MIR]): Forecast {
  const tally = new Tally();
  const cor = sideOutcomes(inp.cor, 'COR', false);
  const gre = sideOutcomes(inp.gm, 'GRE', true);
  const mir = sideOutcomes(inp.gm, 'MIR', false);
  const bot = sideOutcomes(inp.bot, 'BOT', false);
  const int = sideOutcomes(inp.int, 'INT', false);
  marginals(tally, COR, cor);
  marginals(tally, GRE, gre);
  marginals(tally, MIR, mir);
  marginals(tally, BOT, bot);
  marginals(tally, INT, int);
  const keys = new Float64Array(N);
  const types = new Int32Array(N);
  const split = newSplit();
  for (let g = 0; g < gre.length; g++)
    for (let i = 0; i < int.length; i++)
      for (let b = 0; b < bot.length; b++)
        for (let c = 0; c < cor.length; c++) {
          keys[GRE] = gre[g].key;
          keys[MIR] = mir[g].key;
          keys[INT] = int[i].key;
          keys[BOT] = bot[b].key;
          keys[COR] = cor[c].key;
          types[GRE] = gre[g].type;
          types[MIR] = mir[g].type;
          types[INT] = int[i].type;
          types[BOT] = bot[b].type;
          types[COR] = cor[c].type;
          bottomTwo(keys, inp.odds, split);
          tally.add(split, gre[g].p * int[i].p * bot[b].p * cor[c].p, types);
        }
  return tally.result(cardEdgeValue);
}

const DECISIVE_OF = { cor: '401841345', gm: '401841347', bot: '401841346', int: '401841340' } as const;

/** Previsão a partir do estado dos jogos (qualquer lista que contenha os quatro decisivos). */
export function forecast(matches: LiveMatch[], drop = DROP): Forecast {
  const byId = new Map(matches.map((m) => [m.id, m]));
  const scores = (id: string, d: number) => {
    const m = byId.get(id);
    if (!m) throw new Error(`jogo ${id} ausente`);
    return finalScores(m, FIXTURE[id].rates, d);
  };
  const edge = cardEdge(byId.get(DECISIVE_OF.gm));
  return enumerate({
    cor: scores(DECISIVE_OF.cor, 0), // entra por soma acumulada, não precisa cortar nada
    gm: scores(DECISIVE_OF.gm, drop),
    bot: scores(DECISIVE_OF.bot, drop),
    int: scores(DECISIVE_OF.int, drop),
    odds: tieOdds(edge),
  });
}

export { IDX as THREATENED_INDEX };

/**
 * Quem ainda pode cair, sem olhar para probabilidade: troca os placares prováveis por uma
 * grade de placares possíveis (até 13 gols a mais para cada lado) e vê se existe algum
 * cenário em que o time termina no Z4. Serve para só cravar "livre" ou "rebaixado" quando
 * é matemático, e não quando a chance apenas ficou pequena demais para aparecer.
 */
export function possible(matches: LiveMatch[]): Record<Code, { canFall: boolean; canStay: boolean }> {
  const byId = new Map(matches.map((m) => [m.id, m]));
  const extra = [0, 1, 2, 3, 4, 6, 9, 13];
  const grid = (id: string): ScoreState[] => {
    const m = byId.get(id)!;
    if (m.phase === 'fim') return [{ hg: m.hg, ag: m.ag, p: 1 }];
    const out: ScoreState[] = [];
    for (const i of extra) for (const j of extra) out.push({ hg: m.hg + i, ag: m.ag + j, p: 1 / (extra.length * extra.length) });
    return out;
  };
  // Com Grêmio x Mirassol em andamento os cartões ainda podem mudar, então as duas saídas do
  // desempate contam como possíveis. Depois do apito a contagem é definitiva (ou vai a sorteio)
  const gm = byId.get(DECISIVE_OF.gm);
  const odds = tieOdds(gm?.phase === 'fim' ? cardEdge(gm) : 0.5);
  const f = enumerate({ cor: grid(DECISIVE_OF.cor), gm: grid(DECISIVE_OF.gm), bot: grid(DECISIVE_OF.bot), int: grid(DECISIVE_OF.int), odds });
  return Object.fromEntries(f.teams.map((t) => [t.code, { canFall: t.pRel > 1e-12, canStay: t.pRel < 1 - 1e-12 }]));
}
