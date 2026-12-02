import { V_END, V_HALFTIME } from '../../engine/clock.ts';

/** Porcentagem do jeito que se fala: sem casa decimal e sem fingir certeza nas pontas. */
export function pct(p: number): string {
  if (!Number.isFinite(p)) return '';
  if (p <= 0) return '0%';
  if (p >= 1) return '100%';
  if (p < 0.01) return '<1%';
  if (p > 0.99) return '>99%';
  return `${Math.round(p * 100)}%`;
}

/** Posição da rodada em palavras, para o gráfico e para a volta no tempo. */
export function momento(v: number): string {
  if (v <= 0) return 'antes do início';
  if (v <= 45) return `${v}' do 1º tempo`;
  if (v < V_HALFTIME) return `${45}+${v - 45}' do 1º tempo`;
  if (v === V_HALFTIME) return 'intervalo';
  if (v <= 95) return `${v - 5}' do 2º tempo`;
  if (v < V_END) return `90+${v - 95}' do 2º tempo`;
  return 'fim dos jogos';
}

export const hora = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
    .format(new Date(iso))
    .replace(':', 'h');
