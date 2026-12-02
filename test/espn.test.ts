import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { V_END, V_HALFTIME, eventV, fromV, parseClock, toV } from '../engine/clock.ts';
import { DECISIVE, FIXTURE, FIXTURES, TEAM } from '../engine/dados.ts';
import { parseScoreboard } from '../engine/espn.ts';
import { goalShare } from '../engine/model.ts';
import { forecast } from '../engine/relegation.ts';
import { matchAt, roundAt, roundV, signature } from '../engine/replay.ts';
import { liveTable } from '../engine/table.ts';

// Respostas reais da ESPN (jogos de outras ligas em andamento em 02/12/2026 e um jogo
// encerrado da 37ª rodada), enxugadas para os campos que o site usa.
const samples = JSON.parse(readFileSync(new URL('./fixtures/espn.json', import.meta.url), 'utf8'));

/** Veste uma resposta real com o id e os times de um jogo da rodada. */
function dress(sample: any, fixtureId: string) {
  const f = FIXTURE[fixtureId];
  const copy = structuredClone(sample);
  const comp = copy.competitions[0];
  const ids: Record<string, string> = {};
  for (const c of comp.competitors) {
    const ours = TEAM[c.homeAway === 'home' ? f.home : f.away].espnId;
    ids[c.team.id] = ours;
    c.team.id = ours;
  }
  for (const d of comp.details) d.team.id = ids[d.team.id];
  copy.id = fixtureId;
  return copy;
}

const only = (fixtureId: string, sample: any) => parseScoreboard({ events: [dress(sample, fixtureId)] }).find((m) => m.id === fixtureId)!;

test('relógio: ida e volta do minuto virtual', () => {
  assert.deepEqual(parseClock("67'"), { minute: 67, added: 0 });
  assert.deepEqual(parseClock("45'+2'"), { minute: 45, added: 2 });
  assert.deepEqual(parseClock("90'+12'"), { minute: 90, added: 12 });
  assert.equal(toV('pre', 0, 0), 0);
  assert.equal(toV('1T', 0, 0), 1);
  assert.equal(toV('1T', 45, 3), 48);
  assert.equal(toV('int', 45, 0), V_HALFTIME);
  assert.equal(toV('2T', 46, 0), 51);
  assert.equal(toV('2T', 90, 0), 95);
  assert.equal(toV('2T', 90, 12), 105);
  assert.equal(toV('fim', 90, 0), V_END);
  assert.equal(eventV(45, 2), 47);
  assert.equal(eventV(46, 0), 51);
  assert.equal(eventV(90, 4), 99);
  for (let v = 0; v <= V_END; v++) {
    const c = fromV(v);
    assert.equal(toV(c.phase, c.minute, c.added), v, `v=${v}`);
  }
  // o que falta de jogo só diminui
  let last = 2;
  for (let v = 0; v <= V_END; v++) {
    const share = goalShare(fromV(v));
    assert.ok(share <= last + 1e-12, `v=${v}`);
    last = share;
  }
  assert.equal(last, 0);
});

test('jogo no segundo tempo', () => {
  const m = only('401841340', samples.segundoTempo);
  assert.equal(m.phase, '2T');
  assert.equal(m.minute, 76);
  assert.equal(m.added, 0);
  assert.deepEqual([m.hg, m.ag], [2, 1]);
  assert.equal(m.events.filter((e) => e.kind === 'gol').length, 3);
  assert.equal(m.events.filter((e) => e.kind === 'gol' && e.side === 'home').length, 2);
  assert.ok(m.events.every((e) => e.v >= 1 && e.v <= toV(m.phase, m.minute, m.added)));
});

test('acréscimos do segundo tempo', () => {
  const m = only('401841347', samples.acrescimos);
  assert.equal(m.phase, '2T');
  assert.deepEqual([m.minute, m.added], [90, 3]);
  assert.deepEqual([m.hg, m.ag], [1, 2]);
  assert.equal(toV(m.phase, m.minute, m.added), 98);
  assert.equal(m.yellowsHome + m.yellowsAway, m.events.filter((e) => e.kind === 'amarelo').length);
});

test('expulsão entra na conta', () => {
  const m = only('401841346', samples.expulsao);
  assert.equal(m.redsHome + m.redsAway, 1);
});

test('jogo encerrado e gol contra creditado ao time certo', () => {
  const m = only('401841345', samples.encerrado);
  assert.equal(m.phase, 'fim');
  assert.deepEqual([m.hg, m.ag], [3, 1]);
  const goals = m.events.filter((e) => e.kind === 'gol');
  assert.equal(goals.filter((e) => e.side === 'home').length, 3);
  assert.equal(goals.find((e) => e.note === 'contra')?.side, 'home');
});

test('jogo agendado e jogos ausentes ficam como ainda não iniciados', () => {
  const round = parseScoreboard({ events: [samples.agendado] });
  assert.equal(round.length, FIXTURES.length);
  assert.ok(round.every((m) => m.phase === 'pre' && m.hg === 0 && m.ag === 0));
  assert.equal(roundV(round), 0);
  assert.equal(parseScoreboard({}).length, FIXTURES.length);
});

test('evento com times trocados é descartado', () => {
  const wrong = dress(samples.segundoTempo, '401841340');
  wrong.competitions[0].competitors.reverse().forEach((c: any, i: number) => (c.homeAway = i === 0 ? 'home' : 'away'));
  assert.equal(parseScoreboard({ events: [wrong] }).find((m) => m.id === '401841340')!.phase, 'pre');
});

test('voltar no tempo reconstrói o placar a partir dos lances', () => {
  const round = parseScoreboard({
    events: [
      dress(samples.segundoTempo, '401841340'),
      dress(samples.acrescimos, '401841347'),
      dress(samples.expulsao, '401841346'),
      dress(samples.encerrado, '401841345'),
    ],
  });
  assert.equal(roundV(round), V_END);
  for (const m of round.filter((x) => DECISIVE.includes(x.id))) {
    assert.deepEqual([matchAt(m, 0).hg, matchAt(m, 0).ag], [0, 0]);
    // no minuto atual de cada jogo o estado é o próprio jogo
    assert.equal(matchAt(m, toV(m.phase, m.minute, m.added)), m);
    // os gols só aumentam com o tempo
    let goals = 0;
    for (let v = 0; v <= V_END; v++) {
      const at = matchAt(m, v);
      assert.ok(at.hg + at.ag >= goals);
      goals = at.hg + at.ag;
    }
    assert.equal(goals, m.hg + m.ag);
  }
  // a previsão roda em qualquer minuto e sempre soma dois rebaixados
  const seen = new Set<string>();
  for (let v = 0; v <= V_END; v += 7) {
    const past = roundAt(round, v);
    seen.add(signature(past, DECISIVE));
    const f = forecast(past);
    assert.ok(Math.abs(f.teams.reduce((s, t) => s + t.pRel, 0) - 2) < 1e-9, `v=${v}`);
  }
  assert.ok(seen.size > 10);
  // e a tabela ao vivo tem os vinte, sem posição repetida
  const table = liveTable(round);
  assert.deepEqual(table.map((r) => r.pos), Array.from({ length: 20 }, (_, i) => i + 1));
});
