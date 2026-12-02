// Vigia: acompanha a rodada pelo terminal e grava a noite num arquivo.
//
//   npx tsx scripts/vigia.ts                  roda até o fim dos jogos
//   npx tsx scripts/vigia.ts --ate=inicio     sai assim que a bola rolar
//   npx tsx scripts/vigia.ts --ate=intervalo  sai quando os jogos decisivos chegarem ao intervalo
//
// Cada mudança de placar, cartão ou minuto vira uma linha em docs/noite/registro.ndjson, com
// o horário de Brasília e a chance de cada time naquele instante.

import { appendFileSync, mkdirSync } from 'node:fs';

import { clockLabel } from '../engine/clock.ts';
import { DECISIVE, ROUND_DATE, TEAM, shortName } from '../engine/dados.ts';
import { parseScoreboard } from '../engine/espn.ts';
import { forecast } from '../engine/relegation.ts';
import { roundOver, roundV, signature } from '../engine/replay.ts';
import type { LiveMatch } from '../engine/types.ts';

const until = process.argv.find((a) => a.startsWith('--ate='))?.split('=')[1] ?? 'fim';
const SITE = 'https://quem-cai.vercel.app/api/live';
const ESPN = `https://site.api.espn.com/apis/site/v2/sports/soccer/bra.1/scoreboard?dates=${ROUND_DATE}`;
const OUT = new URL('../docs/noite/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const now = () =>
  new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date());

async function read(url: string): Promise<LiveMatch[]> {
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error(`${r.status}`);
  return parseScoreboard(await r.json());
}

const score = (m: LiveMatch) => `${shortName(m.home)} ${m.hg}x${m.ag} ${shortName(m.away)}`;

let lastSig = '';
let failures = 0;
let siteFailures = 0;

for (;;) {
  let round: LiveMatch[] | null = null;
  try {
    round = await read(ESPN);
    failures = 0;
  } catch (err) {
    failures++;
    console.log(now(), 'ESPN falhou', String(err));
    if (failures >= 6) {
      console.log('ALERTA: ESPN sem responder há seis tentativas');
      process.exit(2);
    }
  }

  // a API do site precisa estar respondendo o mesmo que a fonte
  try {
    const viaSite = await read(SITE);
    siteFailures = 0;
    if (round && Math.abs(roundV(viaSite) - roundV(round)) > 3) console.log(now(), 'aviso: /api/live atrasada', roundV(viaSite), 'x', roundV(round));
  } catch (err) {
    siteFailures++;
    console.log(now(), '/api/live falhou', String(err));
    if (siteFailures >= 6) {
      console.log('ALERTA: /api/live sem responder há seis tentativas');
      process.exit(3);
    }
  }

  if (round) {
    const sig = signature(round, round.map((m) => m.id));
    if (sig !== lastSig) {
      lastSig = sig;
      const f = forecast(round);
      const decisive = round.filter((m) => DECISIVE.includes(m.id));
      const lead = decisive.reduce((a, b) => (roundV([a]) >= roundV([b]) ? a : b));
      const chances = f.teams.map((t) => `${t.code} ${(100 * t.pRel).toFixed(1)}%`).join('  ');
      console.log(now(), clockLabel(lead.phase, lead.minute, lead.added).padEnd(9), decisive.map(score).join(' | '), ' →', chances);
      appendFileSync(
        new URL('registro.ndjson', OUT),
        JSON.stringify({
          hora: now(),
          v: roundV(round),
          jogos: Object.fromEntries(round.map((m) => [`${m.home}-${m.away}`, { fase: m.phase, min: m.minute, acr: m.added, placar: [m.hg, m.ag], vermelhos: [m.redsHome, m.redsAway], amarelos: [m.yellowsHome, m.yellowsAway] }])),
          cai: Object.fromEntries(f.teams.map((t) => [t.code, Number(t.pRel.toFixed(5))])),
          cartoesOuSorteio: Number(f.pTiebreak.toFixed(5)),
        }) + '\n',
      );
      // placar oficial diferente da soma dos lances: a fonte ainda não listou algum gol
      for (const m of round) {
        const listed = m.events.filter((e) => e.kind === 'gol').length;
        if (m.phase !== 'pre' && listed !== m.hg + m.ag) console.log(now(), `  ${TEAM[m.home].name} x ${TEAM[m.away].name}: placar ${m.hg}x${m.ag}, lances listados ${listed}`);
      }
    }
    const started = round.some((m) => m.phase !== 'pre');
    const half = round.filter((m) => DECISIVE.includes(m.id)).every((m) => m.phase === 'int' || m.phase === '2T' || m.phase === 'fim');
    if (until === 'inicio' && started) {
      console.log('BOLA ROLANDO');
      process.exit(0);
    }
    if (until === 'intervalo' && half) {
      console.log('INTERVALO');
      process.exit(0);
    }
    if (roundOver(round)) {
      console.log('FIM DA RODADA');
      process.exit(0);
    }
  }
  await new Promise((r) => setTimeout(r, 15_000));
}
