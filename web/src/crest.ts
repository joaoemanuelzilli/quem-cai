import type { Code } from '../../engine/types.ts';

/** Escudo do clube, servido pelo próprio site (web/public/escudos). */
export function crest(code: Code, size: number): string {
  return `<img class="escudo" src="/escudos/${code}.png" width="${size}" height="${size}" alt="" decoding="async" data-sigla="${code}" />`;
}

/** Marca os escudos carregados e troca os que falharem por um distintivo com a sigla. */
export function watchCrests(root: HTMLElement): void {
  root.addEventListener(
    'load',
    (ev) => {
      const img = ev.target;
      if (img instanceof HTMLImageElement && img.classList.contains('escudo')) img.classList.add('pronto');
    },
    true,
  );
  root.addEventListener(
    'error',
    (ev) => {
      const img = ev.target;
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
