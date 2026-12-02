import { FROZEN, ROUND_DATE } from '../../engine/dados.ts';
import { parseScoreboard } from '../../engine/espn.ts';
import type { LiveMatch } from '../../engine/types.ts';

const ESPN = `https://site.api.espn.com/apis/site/v2/sports/soccer/bra.1/scoreboard?dates=${ROUND_DATE}`;

async function get(url: string): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const r = await fetch(url, { cache: 'no-store', signal: ctrl.signal });
    if (!r.ok) throw new Error(`${url} respondeu ${r.status}`);
    const json = await r.json();
    if (!Array.isArray((json as { events?: unknown }).events)) throw new Error('resposta sem jogos');
    return json;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Estado dos dez jogos. Primeiro tenta o próprio site (resposta enxuta e em cache); se
 * falhar, vai direto na ESPN, que aceita chamadas do navegador.
 */
export async function fetchRound(): Promise<LiveMatch[]> {
  if (FROZEN) return parseScoreboard(await get('/final.json'));
  try {
    return parseScoreboard(await get('/api/live'));
  } catch {
    return parseScoreboard(await get(ESPN));
  }
}
