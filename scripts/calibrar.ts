// Calibra os gols esperados de cada jogo a partir das cotações do mercado.
//
// A casa de apostas publica a cotação do favorito e a do empate. Tirando a margem da casa
// sobram três probabilidades (mandante, empate, visitante). Procuramos o par de médias de
// Poisson (gols do mandante, gols do visitante) que reproduz essas três probabilidades.
//
//   npm run calibrar

interface Odds {
  jogo: string;
  favorito: 'casa' | 'fora';
  mlFavorito: number; // cotação americana
  mlEmpate: number;
}

// Cotações DraftKings publicadas pela ESPN em 02/12/2026, 18h20 (Brasília)
const ODDS: Odds[] = [
  { jogo: 'CRU x INT', favorito: 'casa', mlFavorito: -105, mlEmpate: 300 },
  { jogo: 'GRE x MIR', favorito: 'casa', mlFavorito: -125, mlEmpate: 275 },
  { jogo: 'SAN x BOT', favorito: 'casa', mlFavorito: -140, mlEmpate: 320 },
  { jogo: 'REMO x COR', favorito: 'fora', mlFavorito: -125, mlEmpate: 250 },
  { jogo: 'VAS x VIT', favorito: 'casa', mlFavorito: -230, mlEmpate: 380 },
  { jogo: 'CAP x SAO', favorito: 'casa', mlFavorito: -210, mlEmpate: 320 },
  { jogo: 'BAH x CAM', favorito: 'casa', mlFavorito: 100, mlEmpate: 285 },
  { jogo: 'FLA x CHA', favorito: 'casa', mlFavorito: -1400, mlEmpate: 1200 },
  { jogo: 'PAL x CFC', favorito: 'fora', mlFavorito: 155, mlEmpate: 250 },
  { jogo: 'BRA x FLU', favorito: 'casa', mlFavorito: -180, mlEmpate: 340 },
];

/** Margem típica da casa no mercado de resultado (soma das três probabilidades brutas). */
const OVERROUND = 1.06;

const implied = (ml: number) => (ml < 0 ? -ml / (-ml + 100) : 100 / (ml + 100));

function poisson(lambda: number, max: number): number[] {
  const out = [Math.exp(-lambda)];
  for (let k = 1; k <= max; k++) out.push((out[k - 1] * lambda) / k);
  return out;
}

function outcome(home: number, away: number): [number, number, number] {
  const ph = poisson(home, 14);
  const pa = poisson(away, 14);
  let h = 0;
  let d = 0;
  let a = 0;
  for (let i = 0; i <= 14; i++)
    for (let j = 0; j <= 14; j++) {
      const p = ph[i] * pa[j];
      if (i > j) h += p;
      else if (i === j) d += p;
      else a += p;
    }
  return [h, d, a];
}

for (const o of ODDS) {
  const fav = implied(o.mlFavorito);
  const draw = implied(o.mlEmpate);
  const other = Math.max(0.02, OVERROUND - fav - draw);
  const sum = fav + draw + other;
  const target: [number, number, number] =
    o.favorito === 'casa' ? [fav / sum, draw / sum, other / sum] : [other / sum, draw / sum, fav / sum];

  let best = { home: 1.3, away: 1.1, err: Infinity };
  for (let home = 0.3; home <= 4.5; home += 0.01)
    for (let away = 0.15; away <= 3.5; away += 0.01) {
      const [h, d, a] = outcome(home, away);
      const err = (h - target[0]) ** 2 + (d - target[1]) ** 2 + (a - target[2]) ** 2;
      if (err < best.err) best = { home, away, err };
    }
  const pct = (x: number) => (100 * x).toFixed(1).padStart(5);
  console.log(
    `${o.jogo.padEnd(11)} mercado ${pct(target[0])} ${pct(target[1])} ${pct(target[2])}   ` +
      `rates: { home: ${best.home.toFixed(2)}, away: ${best.away.toFixed(2)} }   total ${(best.home + best.away).toFixed(2)}`,
  );
}
