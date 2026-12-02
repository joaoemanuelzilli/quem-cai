import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FIRST_LEG_GRE_MIR, FIXTURE, FIXTURES, TEAM, TEAMS, THREATENED } from '../engine/dados.ts';
import { finalScores } from '../engine/model.ts';
import { DROP, bottomTwo, bruteForce, cardEdge, enumerate, forecast, newSplit, outcome, possible, tieOdds } from '../engine/relegation.ts';
import { liveTable } from '../engine/table.ts';
import type { Forecast, LiveMatch, Phase } from '../engine/types.ts';

const match = (id: string, over: Partial<LiveMatch> = {}): LiveMatch => ({
  id,
  home: FIXTURE[id].home,
  away: FIXTURE[id].away,
  hg: 0,
  ag: 0,
  phase: 'pre',
  minute: 0,
  added: 0,
  redsHome: 0,
  redsAway: 0,
  yellowsHome: 0,
  yellowsAway: 0,
  events: [],
  kickoff: '',
  ...over,
});

const round = (over: Record<string, Partial<LiveMatch>> = {}) => FIXTURES.map((f) => match(f.id, over[f.id]));
const COR = '401841345';
const GM = '401841347';
const BOT = '401841346';
const INT = '401841340';
const p = (f: Forecast, code: string) => f.teams.find((t) => t.code === code)!.pRel;

function inputs(matches: LiveMatch[], drop: number) {
  const by = (id: string) => finalScores(matches.find((m) => m.id === id)!, FIXTURE[id].rates, drop);
  return { cor: by(COR), gm: by(GM), bot: by(BOT), int: by(INT), odds: tieOdds(cardEdge(matches.find((m) => m.id === GM))) };
}

function close(a: Forecast, b: Forecast, eps: number) {
  for (const code of THREATENED) {
    const ta = a.teams.find((t) => t.code === code)!;
    const tb = b.teams.find((t) => t.code === code)!;
    assert.ok(Math.abs(ta.pRel - tb.pRel) < eps, `${code}: ${ta.pRel} x ${tb.pRel}`);
    for (let r = 0; r < 3; r++) {
      if (Number.isNaN(ta.relIf[r]) && Number.isNaN(tb.relIf[r])) continue;
      assert.ok(Math.abs(ta.relIf[r] - tb.relIf[r]) < eps, `${code} relIf[${r}]: ${ta.relIf[r]} x ${tb.relIf[r]}`);
    }
  }
  assert.ok(Math.abs(a.pTiebreak - b.pTiebreak) < eps, 'pTiebreak');
  const pair = (f: Forecast) => Object.fromEntries(f.pairs.map((x) => [`${x.a}-${x.b}`, x.p]));
  const pa = pair(a);
  const pb = pair(b);
  for (const k of new Set([...Object.keys(pa), ...Object.keys(pb)])) {
    assert.ok(Math.abs((pa[k] ?? 0) - (pb[k] ?? 0)) < eps, `dupla ${k}`);
  }
}

test('antes da rodada: sempre caem exatamente dois', () => {
  const f = forecast(round());
  const sum = f.teams.reduce((s, t) => s + t.pRel, 0);
  assert.ok(Math.abs(sum - 2) < 1e-9, `soma ${sum}`);
  const pairs = f.pairs.reduce((s, x) => s + x.p, 0);
  assert.ok(Math.abs(pairs - 1) < 1e-9, `duplas ${pairs}`);
  console.log(
    '    pré-jogo:',
    f.teams.map((t) => `${t.code} ${(100 * t.pRel).toFixed(2)}%`).join('  '),
    ` cartões/sorteio ${(100 * f.pTiebreak).toFixed(2)}%`,
  );
});

test('a enumeração rápida bate com a força bruta', () => {
  const states: Record<string, Partial<LiveMatch>>[] = [
    {},
    {
      [COR]: { phase: '2T', minute: 70, hg: 1, ag: 0 },
      [GM]: { phase: '2T', minute: 70, hg: 1, ag: 0 },
      [BOT]: { phase: '2T', minute: 70, hg: 1, ag: 1 },
      [INT]: { phase: '2T', minute: 70, hg: 0, ag: 1 },
    },
    {
      [COR]: { phase: '2T', minute: 60, hg: 2, ag: 0 },
      [GM]: { phase: '2T', minute: 60, hg: 3, ag: 0, redsAway: 1 },
      [BOT]: { phase: '2T', minute: 60, hg: 0, ag: 0 },
      [INT]: { phase: '2T', minute: 60, hg: 0, ag: 1 },
    },
    {
      [COR]: { phase: '2T', minute: 85, hg: 3, ag: 0 },
      [GM]: { phase: '2T', minute: 85, hg: 2, ag: 0 },
      [BOT]: { phase: '2T', minute: 85, hg: 0, ag: 2 },
      [INT]: { phase: '2T', minute: 85, hg: 0, ag: 4 },
    },
    {
      [COR]: { phase: 'fim', hg: 1, ag: 1 },
      [GM]: { phase: 'int', minute: 45, hg: 0, ag: 0 },
      [BOT]: { phase: '1T', minute: 30, hg: 1, ag: 0 },
      [INT]: { phase: '2T', minute: 90, added: 4, hg: 1, ag: 1 },
    },
  ];
  for (const s of states) {
    // corte agressivo só para a força bruta caber no teste; os dois lados recebem os mesmos placares
    const inp = inputs(round(s), 1e-4);
    close(enumerate(inp), bruteForce(inp), 1e-9);
  }
});

test('bate com uma simulação de Monte Carlo independente', () => {
  const matches = round();
  const f = forecast(matches);
  // sorteia placares direto das médias de Poisson, sem passar pelo motor
  let seed = 20261202;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed + 0.5) / 4294967296;
  };
  const draw = (lambda: number) => {
    const limit = Math.exp(-lambda);
    let k = 0;
    let x = rnd();
    while (x > limit) {
      k++;
      x *= rnd();
    }
    return k;
  };
  const odds = tieOdds(cardEdge(undefined));
  const split = newSplit();
  const down = new Float64Array(5);
  const runs = 400_000;
  const keys = new Float64Array(5);
  for (let n = 0; n < runs; n++) {
    const g = [draw(FIXTURE[GM].rates.home), draw(FIXTURE[GM].rates.away)];
    const c = [draw(FIXTURE[COR].rates.home), draw(FIXTURE[COR].rates.away)];
    const b = [draw(FIXTURE[BOT].rates.home), draw(FIXTURE[BOT].rates.away)];
    const i = [draw(FIXTURE[INT].rates.home), draw(FIXTURE[INT].rates.away)];
    keys[0] = outcome('COR', c[1], c[0]).key;
    keys[1] = outcome('MIR', g[1], g[0]).key;
    keys[2] = outcome('BOT', b[1], b[0]).key;
    keys[3] = outcome('INT', i[1], i[0]).key;
    keys[4] = outcome('GRE', g[0], g[1]).key;
    bottomTwo(keys, odds, split);
    for (let s = 0; s < split.n; s++) for (let t = 0; t < 5; t++) if (split.mask[s] & (1 << t)) down[t] += split.w[s];
  }
  THREATENED.forEach((code, t) => {
    const mc = down[t] / runs;
    assert.ok(Math.abs(mc - p(f, code)) < 0.004, `${code}: simulação ${mc.toFixed(4)} x exato ${p(f, code).toFixed(4)}`);
  });
});

test('tudo encerrado: o resultado é certo', () => {
  const fim = (hg: number, ag: number): Partial<LiveMatch> => ({ phase: 'fim' as Phase, minute: 90, hg, ag });
  // Inter vence, Botafogo empata, Grêmio perde: caem Grêmio e Botafogo
  let f = forecast(round({ [INT]: fim(0, 1), [BOT]: fim(1, 1), [GM]: fim(0, 1), [COR]: fim(0, 0) }));
  assert.equal(p(f, 'GRE'), 1);
  assert.equal(p(f, 'BOT'), 1);
  assert.equal(p(f, 'INT'), 0);
  // todos os ameaçados perdem: cai a dupla Gre-Nal
  f = forecast(round({ [INT]: fim(2, 0), [BOT]: fim(2, 0), [GM]: fim(0, 1), [COR]: fim(1, 0) }));
  assert.equal(p(f, 'GRE'), 1);
  assert.equal(p(f, 'INT'), 1);
  // Grêmio 1 x 0 e Inter sem vencer: Inter cai e a outra vaga vai para os cartões
  f = forecast(round({ [INT]: fim(1, 1), [BOT]: fim(0, 1), [GM]: fim(1, 0), [COR]: fim(0, 0) }));
  assert.equal(p(f, 'INT'), 1);
  assert.equal(p(f, 'BOT'), 0);
  assert.equal(f.pTiebreak, 1);
  // mesmos cartões na noite: Mirassol segue com um amarelo a menos e escapa
  assert.equal(p(f, 'GRE'), 1);
  assert.equal(p(f, 'MIR'), 0);
  // Mirassol leva dois amarelos a mais: vira para o Grêmio
  f = forecast(round({ [INT]: fim(1, 1), [BOT]: fim(0, 1), [GM]: { ...fim(1, 0), yellowsAway: 3, yellowsHome: 1 }, [COR]: fim(0, 0) }));
  assert.equal(p(f, 'MIR'), 1);
  // um amarelo a mais para o Mirassol empata tudo: sorteio
  f = forecast(round({ [INT]: fim(1, 1), [BOT]: fim(0, 1), [GM]: { ...fim(2, 1), yellowsAway: 2, yellowsHome: 1 }, [COR]: fim(0, 0) }));
  assert.equal(p(f, 'MIR'), 0.5);
  assert.equal(p(f, 'GRE'), 0.5);
});

test('só crava livre ou rebaixado quando é matemático', () => {
  const fim = (hg: number, ag: number, over: Partial<LiveMatch> = {}): Partial<LiveMatch> => ({ phase: 'fim' as Phase, minute: 90, hg, ag, ...over });
  // antes da rodada todos os cinco podem cair e todos podem ficar
  let can = possible(round());
  for (const code of THREATENED) assert.deepEqual(can[code], { canFall: true, canStay: true }, code);
  // Corinthians vencendo por 3 aos 85: a chance some da tela, mas ainda não é matemático
  can = possible(round({ [COR]: { phase: '2T', minute: 85, hg: 0, ag: 3 } }));
  assert.equal(can.COR.canFall, true);
  // Corinthians venceu: 47 pontos, ninguém mais alcança
  can = possible(round({ [COR]: fim(0, 1) }));
  assert.equal(can.COR.canFall, false);
  // Inter empatou: para nos 42 pontos e só passa o Grêmio, então cai com qualquer combinação
  can = possible(round({ [INT]: fim(1, 1) }));
  assert.deepEqual(can.INT, { canFall: true, canStay: false });
  // Botafogo empatou: fica se Inter e Grêmio não vencerem
  can = possible(round({ [BOT]: fim(1, 1) }));
  assert.deepEqual(can.BOT, { canFall: true, canStay: true });
  // tudo encerrado com Grêmio 2 x 1: decidido nos cartões, sem dúvida
  const done = { [INT]: fim(2, 2), [BOT]: fim(1, 2), [COR]: fim(1, 1) };
  can = possible(round({ ...done, [GM]: fim(2, 1, { yellowsHome: 2, yellowsAway: 4 }) }));
  assert.deepEqual(can.MIR, { canFall: true, canStay: false });
  assert.deepEqual(can.GRE, { canFall: false, canStay: true });
  assert.deepEqual(can.INT, { canFall: true, canStay: false });
  // cartões iguais: sorteio pendente, os dois ainda podem cair
  can = possible(round({ ...done, [GM]: fim(2, 1, { yellowsHome: 2, yellowsAway: 3 }) }));
  assert.deepEqual(can.MIR, { canFall: true, canStay: true });
  assert.deepEqual(can.GRE, { canFall: true, canStay: true });
});

test('vitória do Grêmio por um gol empata os dois em tudo, inclusive no confronto direto', () => {
  for (let m = 0; m <= 6; m++) {
    const g = outcome('GRE', m + 1, m);
    const mi = outcome('MIR', m, m + 1);
    assert.equal(g.key, mi.key, `${m + 1} a ${m}`);
    // confronto direto: três pontos para cada e saldo zero nos dois jogos
    assert.equal(FIRST_LEG_GRE_MIR.mir - FIRST_LEG_GRE_MIR.gre + (m - (m + 1)), 0);
  }
  assert.notEqual(outcome('GRE', 2, 0).key, outcome('MIR', 0, 2).key);
});

test('só os cinco ameaçados podem terminar nas duas vagas abertas', () => {
  // melhor campanha possível de Inter e Grêmio contra a pior possível de quem está acima
  const best = (code: string) => outcome(code, 15, 0).key;
  const worst = (code: string) => outcome(code, 0, 15).key;
  for (const t of TEAMS) {
    if (THREATENED.includes(t.code) || t.code === 'REMO' || t.code === 'CHA') continue;
    assert.ok(worst(t.code) > best('INT') && worst(t.code) > best('GRE'), `${t.code} não pode ser alcançado pela dupla Gre-Nal`);
  }
  // e os dois já rebaixados não saem das duas últimas posições
  for (const code of ['REMO', 'CHA']) for (const c of THREATENED) assert.ok(best(code) < worst(c));
});

test('classificação antes da rodada reproduz a ordem oficial', () => {
  const table = liveTable(round());
  assert.deepEqual(table.map((r) => r.code), TEAMS.map((t) => t.code));
  assert.equal(TEAM.GRE.pts, 41);
});

test('tempo de cálculo', () => {
  const matches = round();
  const t0 = performance.now();
  for (let i = 0; i < 5; i++) forecast(matches);
  const ms = (performance.now() - t0) / 5;
  const sizes = [GM, BOT, INT].map((id) => finalScores(matches[0], FIXTURE[id].rates, DROP).length);
  console.log(`    pré-jogo: ${ms.toFixed(1)} ms por previsão, placares por jogo ${sizes.join(' x ')}`);
  for (const drop of [1e-7, 1e-6, 1e-5, 3e-5, 1e-4]) {
    const t1 = performance.now();
    const f = forecast(matches, drop);
    console.log(`    corte ${drop}: ${(performance.now() - t1).toFixed(1)} ms`, f.teams.map((t) => (100 * t.pRel).toFixed(4)).join(' '));
  }
  assert.ok(ms < 1500);
});
