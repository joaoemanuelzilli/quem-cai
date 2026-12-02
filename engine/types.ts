// Contrato de dados compartilhado entre o motor, os testes e o site.

export type Code = string;

/** Campanha de um clube ANTES da 38ª rodada. */
export interface Team {
  code: Code;
  espnId: string;
  name: string;
  pts: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
}

/** Gols esperados de cada lado num jogo inteiro (90 min + acréscimos). */
export interface Rates {
  home: number;
  away: number;
}

export interface Fixture {
  id: string; // id do evento na ESPN
  home: Code;
  away: Code;
  venue: string;
  rates: Rates;
}

export type Phase = 'pre' | '1T' | 'int' | '2T' | 'fim';

export interface MatchEvent {
  /** Minuto virtual da rodada (ver clock.ts). */
  v: number;
  /** Como o minuto aparece na transmissão: "45'+2'". */
  label: string;
  kind: 'gol' | 'vermelho' | 'amarelo';
  side: 'home' | 'away';
  player?: string;
  note?: 'pênalti' | 'contra';
}

export interface LiveMatch {
  id: string;
  home: Code;
  away: Code;
  hg: number;
  ag: number;
  phase: Phase;
  minute: number;
  added: number;
  redsHome: number;
  redsAway: number;
  yellowsHome: number;
  yellowsAway: number;
  events: MatchEvent[];
  kickoff: string;
}

/** Resultado do próprio time: 0 perde, 1 empata, 2 vence. */
export type Result = 0 | 1 | 2;

export interface TeamForecast {
  code: Code;
  /** Chance de terminar no Z4. */
  pRel: number;
  /** Chance de perder, empatar e vencer o próprio jogo. */
  pResult: [number, number, number];
  /** Chance de cair dado que perde, empata ou vence (NaN se o resultado já é impossível). */
  relIf: [number, number, number];
}

export interface Forecast {
  teams: TeamForecast[];
  /** Duplas que caem juntas, da mais provável para a menos provável. */
  pairs: { a: Code; b: Code; p: number }[];
  /** Chance de a última vaga ser decidida por cartões ou sorteio. */
  pTiebreak: number;
  /** Chance de o Grêmio ficar à frente do Mirassol se empatarem em tudo até o confronto direto. */
  cardEdge: number;
}
