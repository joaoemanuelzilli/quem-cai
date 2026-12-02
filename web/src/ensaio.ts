// Ensaio: uma noite fictícia para testar o painel sem jogo rolando (abra com ?ensaio).
// Os placares daqui são inventados e o site avisa isso no topo.

import { V_END, eventV } from '../../engine/clock.ts';
import { FIXTURES, KICKOFF } from '../../engine/dados.ts';
import { roundAt } from '../../engine/replay.ts';
import type { LiveMatch, MatchEvent } from '../../engine/types.ts';

type Lance = [minuto: number, lado: 'home' | 'away', tipo?: MatchEvent['kind'], acrescimo?: number];

const ROTEIRO: Record<string, Lance[]> = {
  // Cruzeiro x Inter
  '401841340': [[12, 'away'], [38, 'home'], [58, 'away', 'amarelo'], [71, 'away'], [90, 'home', 'gol', 4]],
  // Grêmio x Mirassol
  '401841347': [
    [18, 'away', 'amarelo'], [27, 'away'], [36, 'home', 'amarelo'], [55, 'home'], [62, 'away', 'amarelo'],
    [70, 'home', 'amarelo'], [79, 'away', 'amarelo'], [83, 'home'], [88, 'away', 'amarelo'],
  ],
  // Santos x Botafogo
  '401841346': [[9, 'home'], [49, 'away'], [66, 'home', 'vermelho'], [88, 'away']],
  // Remo x Corinthians
  '401841345': [[33, 'away'], [67, 'home']],
  '401841342': [[21, 'home'], [45, 'home', 'gol', 2], [80, 'away']],
  '401841338': [[52, 'home']],
  '401841339': [[30, 'away'], [61, 'home']],
  '401841341': [[5, 'home'], [29, 'home'], [64, 'home'], [77, 'away']],
  '401841343': [[41, 'away'], [73, 'home']],
  '401841344': [[15, 'home'], [57, 'away'], [86, 'home']],
};

const NOITE: LiveMatch[] = FIXTURES.map((f) => {
  const events: MatchEvent[] = (ROTEIRO[f.id] ?? []).map(([minute, side, kind = 'gol', added = 0]) => ({
    v: eventV(minute, added),
    label: added ? `${minute}+${added}'` : `${minute}'`,
    kind,
    side,
  }));
  const n = (kind: string, side: string) => events.filter((e) => e.kind === kind && e.side === side).length;
  return {
    id: f.id,
    home: f.home,
    away: f.away,
    hg: n('gol', 'home'),
    ag: n('gol', 'away'),
    phase: 'fim',
    minute: 90,
    added: 0,
    redsHome: n('vermelho', 'home'),
    redsAway: n('vermelho', 'away'),
    yellowsHome: n('amarelo', 'home'),
    yellowsAway: n('amarelo', 'away'),
    events,
    kickoff: KICKOFF,
  };
});

/**
 * `?ensaio` roda a noite inteira em cerca de dois minutos.
 * `?ensaio=70` congela no minuto virtual 70 (útil para capturas de tela).
 */
export function ensaio(param: string): () => Promise<LiveMatch[]> {
  const fixo = param === '' ? null : Number(param);
  const inicio = Date.now();
  return async () => {
    const v = fixo ?? Math.min(V_END, Math.floor((Date.now() - inicio) / 1100));
    return roundAt(NOITE, v);
  };
}
