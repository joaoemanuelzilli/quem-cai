// Placar ao vivo da rodada, vindo da ESPN e servido com cache curto na borda do Vercel.
// Todo mundo que abre o site lê a mesma resposta, então a ESPN recebe no máximo uma chamada
// a cada poucos segundos, não importa quanta gente esteja assistindo.

export const config = { runtime: 'edge' };

const SOURCE = 'https://site.api.espn.com/apis/site/v2/sports/soccer/bra.1/scoreboard?dates=20261202';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Mantém só o que o site usa: a resposta original passa de 100 kB. */
function slim(json: any) {
  return {
    events: (json?.events ?? []).map((e: any) => {
      const comp = e.competitions?.[0] ?? {};
      const status = comp.status ?? e.status ?? {};
      return {
        id: e.id,
        date: e.date,
        competitions: [
          {
            status: {
              clock: status.clock,
              displayClock: status.displayClock,
              period: status.period,
              type: { name: status.type?.name, state: status.type?.state, completed: status.type?.completed },
            },
            competitors: (comp.competitors ?? []).map((c: any) => ({
              homeAway: c.homeAway,
              score: c.score,
              team: { id: c.team?.id },
            })),
            details: (comp.details ?? []).map((d: any) => ({
              clock: { value: d.clock?.value, displayValue: d.clock?.displayValue },
              team: { id: d.team?.id },
              scoringPlay: d.scoringPlay,
              redCard: d.redCard,
              yellowCard: d.yellowCard,
              ownGoal: d.ownGoal,
              penaltyKick: d.penaltyKick,
              athletesInvolved: (d.athletesInvolved ?? []).slice(0, 1).map((a: any) => ({ shortName: a.shortName })),
            })),
          },
        ],
      };
    }),
  };
}

export default async function handler(): Promise<Response> {
  try {
    const upstream = await fetch(SOURCE, { headers: { accept: 'application/json' } });
    if (!upstream.ok) throw new Error(`ESPN respondeu ${upstream.status}`);
    const body = JSON.stringify(slim(await upstream.json()));
    return new Response(body, {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'public, max-age=0, s-maxage=5, stale-while-revalidate=20',
        'access-control-allow-origin': '*',
      },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 502,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
}
