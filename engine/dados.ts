// Retrato do Brasileirão 2026 antes da 38ª rodada (02/12/2026, 21h30).
// Classificação e confrontos: API pública da ESPN, conferidos com a tabela da CBF.

import type { Code, Fixture, Team } from './types.ts';

export const ROUND_DATE = '20261202';

/**
 * Depois do apito final a rodada fica congelada em web/public/final.json (scripts/congelar.ts)
 * e o site para de consultar a fonte.
 */
export const FROZEN = false;
export const KICKOFF = '2026-12-03T00:30:00Z'; // 21h30 em Brasília

// prettier-ignore
export const TEAMS: Team[] = [
  { code: 'FLA',  espnId: '819',  name: 'Flamengo',      pts: 81, w: 24, d: 9,  l: 4,  gf: 76, ga: 33 },
  { code: 'PAL',  espnId: '2029', name: 'Palmeiras',     pts: 74, w: 21, d: 11, l: 5,  gf: 64, ga: 29 },
  { code: 'CRU',  espnId: '2022', name: 'Cruzeiro',      pts: 69, w: 21, d: 6,  l: 10, gf: 60, ga: 50 },
  { code: 'FLU',  espnId: '3445', name: 'Fluminense',    pts: 63, w: 18, d: 9,  l: 10, gf: 57, ga: 43 },
  { code: 'CAP',  espnId: '3458', name: 'Athletico-PR',  pts: 57, w: 16, d: 9,  l: 12, gf: 56, ga: 50 },
  { code: 'BAH',  espnId: '9967', name: 'Bahia',         pts: 57, w: 15, d: 12, l: 10, gf: 52, ga: 47 },
  { code: 'SAN',  espnId: '2674', name: 'Santos',        pts: 53, w: 14, d: 11, l: 12, gf: 54, ga: 53 },
  { code: 'CAM',  espnId: '7632', name: 'Atlético-MG',   pts: 52, w: 14, d: 10, l: 13, gf: 45, ga: 43 },
  { code: 'BRA',  espnId: '6079', name: 'Bragantino',    pts: 50, w: 14, d: 8,  l: 15, gf: 46, ga: 42 },
  { code: 'VAS',  espnId: '3454', name: 'Vasco',         pts: 50, w: 14, d: 8,  l: 15, gf: 49, ga: 52 },
  { code: 'SAO',  espnId: '2026', name: 'São Paulo',     pts: 48, w: 13, d: 9,  l: 15, gf: 43, ga: 42 },
  { code: 'CFC',  espnId: '3456', name: 'Coritiba',      pts: 46, w: 12, d: 10, l: 15, gf: 43, ga: 54 },
  { code: 'VIT',  espnId: '3457', name: 'Vitória',       pts: 44, w: 12, d: 8,  l: 17, gf: 44, ga: 57 },
  { code: 'COR',  espnId: '874',  name: 'Corinthians',   pts: 44, w: 11, d: 11, l: 15, gf: 44, ga: 44 },
  { code: 'MIR',  espnId: '9169', name: 'Mirassol',      pts: 44, w: 11, d: 11, l: 15, gf: 42, ga: 49 },
  { code: 'BOT',  espnId: '6086', name: 'Botafogo',      pts: 43, w: 11, d: 10, l: 16, gf: 48, ga: 60 },
  { code: 'INT',  espnId: '1936', name: 'Internacional', pts: 41, w: 10, d: 11, l: 16, gf: 42, ga: 49 },
  { code: 'GRE',  espnId: '6273', name: 'Grêmio',        pts: 41, w: 10, d: 11, l: 16, gf: 41, ga: 50 },
  { code: 'REMO', espnId: '4936', name: 'Remo',          pts: 32, w: 7,  d: 11, l: 19, gf: 42, ga: 64 },
  { code: 'CHA',  espnId: '9318', name: 'Chapecoense',   pts: 24, w: 5,  d: 9,  l: 23, gf: 37, ga: 74 },
];

export const TEAM: Record<Code, Team> = Object.fromEntries(TEAMS.map((t) => [t.code, t]));
export const BY_ESPN_ID: Record<string, Team> = Object.fromEntries(TEAMS.map((t) => [t.espnId, t]));

/** Nome curto para espaços apertados. */
export const SHORT: Record<Code, string> = { INT: 'Inter', CAP: 'Athletico', CAM: 'Atlético', BRA: 'Bragantino' };
export const shortName = (code: Code) => SHORT[code] ?? TEAM[code].name;

/**
 * Jogos da rodada. `rates` são os gols esperados de cada lado, calibrados pelas cotações
 * do mercado antes de a bola rolar (scripts/calibrar.ts).
 */
// prettier-ignore
export const FIXTURES: Fixture[] = [
  { id: '401841340', home: 'CRU',  away: 'INT', venue: 'Mineirão',        rates: { home: 1.73, away: 1.27 } },
  { id: '401841347', home: 'GRE',  away: 'MIR', venue: 'Arena do Grêmio', rates: { home: 1.58, away: 0.94 } },
  { id: '401841346', home: 'SAN',  away: 'BOT', venue: 'Vila Belmiro',    rates: { home: 1.89, away: 1.13 } },
  { id: '401841345', home: 'REMO', away: 'COR', venue: 'Mangueirão',      rates: { home: 0.79, away: 1.44 } },
  { id: '401841342', home: 'VAS',  away: 'VIT', venue: 'São Januário',    rates: { home: 2.11, away: 0.88 } },
  { id: '401841338', home: 'CAP',  away: 'SAO', venue: 'Arena da Baixada', rates: { home: 1.77, away: 0.67 } },
  { id: '401841339', home: 'BAH',  away: 'CAM', venue: 'Fonte Nova',      rates: { home: 1.62, away: 1.20 } },
  { id: '401841341', home: 'FLA',  away: 'CHA', venue: 'Maracanã',        rates: { home: 4.19, away: 1.08 } },
  { id: '401841343', home: 'PAL',  away: 'CFC', venue: 'Allianz Parque',  rates: { home: 1.24, away: 1.26 } },
  { id: '401841344', home: 'BRA',  away: 'FLU', venue: 'Cícero de Souza Marques', rates: { home: 1.96, away: 0.96 } },
];

export const FIXTURE: Record<string, Fixture> = Object.fromEntries(FIXTURES.map((f) => [f.id, f]));

/**
 * Os cinco que ainda podem cair, na ordem da tabela. Remo e Chapecoense já estão rebaixados,
 * então sobram duas vagas no Z4.
 *
 * Por que só esses cinco: Inter e Grêmio chegam no máximo a 44 pontos e 11 vitórias. O Coritiba
 * já tem 46. O Vitória tem 44 com 12 vitórias, e vitória é o primeiro critério de desempate,
 * então a dupla Gre-Nal nunca passa o Vitória. Sem os dois gaúchos acima dele, o Vitória não
 * tem como terminar entre os dois últimos desse grupo.
 */
export const THREATENED: Code[] = ['COR', 'MIR', 'BOT', 'INT', 'GRE'];
export const ALREADY_DOWN: Code[] = ['REMO', 'CHA'];

/** Os quatro jogos que mexem na conta. */
export const DECISIVE = ['401841345', '401841347', '401841346', '401841340'];

/**
 * Confronto direto entre os ameaçados (4º critério, só vale em empate entre dois clubes):
 * soma dos pontos nos dois jogos e, persistindo, saldo de gols nos dois jogos.
 * +1 quer dizer que o primeiro do par leva a melhor, -1 o segundo, 0 fica igual.
 *
 *   INT x GRE   0-0 e 1-1                     igual
 *   INT x MIR   1-2 e 0-2                     Mirassol
 *   INT x BOT   2-2 e 3-0                     Inter
 *   INT x COR   1-0 e 2-1                     Inter
 *   GRE x BOT   5-3 e 2-3 (saldo +1)          Grêmio
 *   GRE x COR   1-3 e 1-3                     Corinthians
 *   MIR x BOT   2-3 e 2-0 (saldo +1)          Mirassol
 *   MIR x COR   2-1 e 0-2 (saldo -1)          Corinthians
 *   BOT x COR   3-1 e 0-4 (saldo -2)          Corinthians
 *   GRE x MIR   1-2 no turno; o returno é hoje. Só empatam nos três primeiros critérios se o
 *               Grêmio vencer por um gol, e aí o confronto direto também fica igual
 *               (três pontos e saldo zero para cada lado)
 */
export const H2H: Record<string, number> = {
  'INT-GRE': 0,
  'INT-MIR': -1,
  'INT-BOT': 1,
  'INT-COR': 1,
  'GRE-BOT': 1,
  'GRE-COR': -1,
  'MIR-BOT': 1,
  'MIR-COR': -1,
  'BOT-COR': -1,
  'GRE-MIR': 0,
};

export function h2h(a: Code, b: Code): number {
  if (`${a}-${b}` in H2H) return H2H[`${a}-${b}`];
  if (`${b}-${a}` in H2H) return -H2H[`${b}-${a}`];
  return 0;
}

/** Primeiro turno: Mirassol 2 x 1 Grêmio (17/07). */
export const FIRST_LEG_GRE_MIR = { mir: 2, gre: 1 };

/**
 * Cartões na temporada antes da rodada (5º e 6º critérios), contando atletas e comissão
 * técnica. Só Grêmio e Mirassol entram aqui porque são os únicos com chance real de
 * precisar deles. Fonte: levantamentos de ESPN, CNN e CartaCapital entre 30/11 e 02/12.
 */
export const CARDS: Record<Code, { reds: number; yellows: number }> = {
  GRE: { reds: 10, yellows: 96 },
  MIR: { reds: 10, yellows: 95 },
};

/** Média de cartões por time por jogo no campeonato, usada para projetar o resto da noite. */
export const CARD_RATES = { yellows: 2.5, reds: 0.13 };
