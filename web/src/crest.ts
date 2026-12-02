import { TEAM } from '../../engine/dados.ts';
import type { Code } from '../../engine/types.ts';

/** Escudo servido pela ESPN já no tamanho pedido. Se a imagem falhar, entra a sigla. */
export function crest(code: Code, size: number): string {
  const t = TEAM[code];
  const px = size * 2; // telas de alta densidade
  const src = `https://a.espncdn.com/combiner/i?img=/i/teamlogos/soccer/500/${t.espnId}.png&h=${px}&w=${px}`;
  return `<img class="escudo" src="${src}" width="${size}" height="${size}" alt="" loading="lazy" data-sigla="${code}" />`;
}

/** Troca escudos quebrados por um distintivo simples com a sigla. */
export function watchCrests(root: HTMLElement): void {
  root.addEventListener(
    'error',
    (ev) => {
      const img = ev.target as HTMLImageElement;
      if (!(img instanceof HTMLImageElement) || !img.classList.contains('escudo')) return;
      const span = document.createElement('span');
      span.className = 'escudo escudo-sigla';
      span.style.width = span.style.height = `${img.width}px`;
      span.style.fontSize = `${Math.max(9, img.width * 0.3)}px`;
      span.textContent = (img.dataset.sigla ?? '').slice(0, 3);
      img.replaceWith(span);
    },
    true,
  );
}
