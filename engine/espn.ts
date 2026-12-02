// Leitura do placar da ESPN (site.api.espn.com) para o formato do motor.
// O mesmo código lê a resposta crua da ESPN e a versão enxuta servida por /api/live.

import { eventV, parseClock } from './clock.ts';
import { BY_ESPN_ID, FIXTURES, KICKOFF } from './dados.ts';
import type { LiveMatch, MatchEvent, Phase } from './types.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */

function phaseOf(status: any): Phase {
  const type = status?.type ?? {};
  const name: string = type.name ?? '';
  if (type.state === 'post' || type.completed) {
    // adiado, cancelado ou suspenso não é fim de jogo
    return /POSTPONED|CANCEL|ABANDON|SUSPEND|DELAY/.test(name) ? 'pre' : 'fim';
  }
  if (type.state !== 'in') return 'pre';
  if (/HALFTIME|HALF_TIME/.test(name)) return 'int';
  if (/SECOND_HALF|EXTRA|OVERTIME|END_OF_REGULATION/.test(name)) return '2T';
  if (/FIRST_HALF/.test(name)) return '1T';
  return Number(status.period) >= 2 ? '2T' : '1T';
}

function clockOf(status: any, phase: Phase): { minute: number; added: number } {
  if (phase === 'pre') return { minute: 0, added: 0 };
  if (phase === 'int') return { minute: 45, added: 0 };
  if (phase === 'fim') return { minute: 90, added: 0 };
  const parsed = parseClock(status?.displayClock);
  let minute = parsed?.minute ?? Math.floor(Number(status?.clock ?? 0) / 60);
  let added = parsed?.added ?? 0;
  if (phase === '1T' && minute > 45) {
    added = Math.max(added, minute - 45);
    minute = 45;
  }
  if (phase === '2T') {
    if (minute > 90) {
      added = Math.max(added, minute - 90);
      minute = 90;
    }
    minute = Math.max(minute, 46);
  }
  return { minute, added };
}

function eventsOf(comp: any, homeId: string): MatchEvent[] {
  const out: MatchEvent[] = [];
  for (const d of comp.details ?? []) {
    const kind: MatchEvent['kind'] | null = d.scoringPlay ? 'gol' : d.redCard ? 'vermelho' : d.yellowCard ? 'amarelo' : null;
    if (!kind) continue;
    const clock = parseClock(d.clock?.displayValue) ?? { minute: Math.floor(Number(d.clock?.value ?? 0) / 60), added: 0 };
    out.push({
      v: eventV(clock.minute, clock.added),
      label: clock.added > 0 ? `${clock.minute}+${clock.added}'` : `${clock.minute}'`,
      kind,
      // no gol contra a ESPN já credita o time beneficiado
      side: String(d.team?.id) === homeId ? 'home' : 'away',
      player: d.athletesInvolved?.[0]?.shortName ?? d.athletesInvolved?.[0]?.displayName,
      note: d.ownGoal ? 'contra' : d.penaltyKick ? 'pênalti' : undefined,
    });
  }
  return out.sort((a, b) => a.v - b.v);
}

/** Estado dos dez jogos. Jogo que não vier na resposta aparece como ainda não iniciado. */
export function parseScoreboard(json: any): LiveMatch[] {
  const byId = new Map<string, any>((json?.events ?? []).map((e: any) => [String(e.id), e]));
  return FIXTURES.map((f) => {
    const e = byId.get(f.id);
    const comp = e?.competitions?.[0];
    const blank: LiveMatch = {
      id: f.id,
      home: f.home,
      away: f.away,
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
      kickoff: e?.date ?? KICKOFF,
    };
    if (!comp) return blank;
    const home = comp.competitors?.find((c: any) => c.homeAway === 'home');
    const away = comp.competitors?.find((c: any) => c.homeAway === 'away');
    if (!home || !away) return blank;
    // confere que o evento é mesmo o jogo esperado
    if (BY_ESPN_ID[String(home.team?.id)]?.code !== f.home || BY_ESPN_ID[String(away.team?.id)]?.code !== f.away) return blank;

    const status = comp.status ?? e.status;
    const phase = phaseOf(status);
    const events = phase === 'pre' ? [] : eventsOf(comp, String(home.team.id));
    const count = (kind: MatchEvent['kind'], side: MatchEvent['side']) =>
      events.filter((ev) => ev.kind === kind && ev.side === side).length;
    const score = (c: any) => {
      const n = Number(typeof c.score === 'object' ? c.score?.value ?? c.score?.displayValue : c.score);
      return Number.isFinite(n) ? n : 0;
    };
    return {
      ...blank,
      hg: phase === 'pre' ? 0 : score(home),
      ag: phase === 'pre' ? 0 : score(away),
      phase,
      ...clockOf(status, phase),
      redsHome: count('vermelho', 'home'),
      redsAway: count('vermelho', 'away'),
      yellowsHome: count('amarelo', 'home'),
      yellowsAway: count('amarelo', 'away'),
      events,
    };
  });
}
