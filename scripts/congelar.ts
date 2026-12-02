// Congela a rodada: salva a resposta final da ESPN em web/public/final.json.
// Depois do apito final o site passa a ler esse arquivo (FROZEN em engine/dados.ts) e deixa
// de depender da fonte, então o painel e a volta no tempo continuam funcionando para sempre.
//
//   npm run congelar

import { writeFileSync } from 'node:fs';

import { ROUND_DATE } from '../engine/dados.ts';
import { parseScoreboard } from '../engine/espn.ts';
import { roundOver } from '../engine/replay.ts';

const SITE = 'https://quem-cai.vercel.app/api/live';
const ESPN = `https://site.api.espn.com/apis/site/v2/sports/soccer/bra.1/scoreboard?dates=${ROUND_DATE}`;

// a resposta enxuta do próprio site já tem só os campos usados; a ESPN direta é o plano B
let json: unknown;
try {
  const r = await fetch(SITE);
  if (!r.ok) throw new Error(String(r.status));
  json = await r.json();
} catch {
  json = await (await fetch(ESPN, { headers: { 'user-agent': 'Mozilla/5.0' } })).json();
}

const round = parseScoreboard(json);
if (!roundOver(round) && !process.argv.includes('--mesmo-assim')) {
  console.error('A rodada ainda não terminou. Use --mesmo-assim para congelar o estado atual');
  process.exit(1);
}
writeFileSync(new URL('../web/public/final.json', import.meta.url), JSON.stringify(json));
for (const m of round) console.log(`${m.home} ${m.hg} x ${m.ag} ${m.away}  (${m.events.filter((e) => e.kind === 'gol').length} gols listados)`);
console.log('Salvo em web/public/final.json. Agora troque FROZEN para true em engine/dados.ts e publique');
