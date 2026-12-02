import { V_END, V_HALFTIME, clockLabel, toV } from '../../engine/clock.ts';
import { ALREADY_DOWN, CARDS, DECISIVE, FIXTURES, TEAM, THREATENED, shortName } from '../../engine/dados.ts';
import { forecast, possible } from '../../engine/relegation.ts';
import { roundAt, roundOver, roundV, signature } from '../../engine/replay.ts';
import { liveTable } from '../../engine/table.ts';
import type { Code, Forecast, LiveMatch, MatchEvent, Result } from '../../engine/types.ts';
import { COLOR, drawChart, pointerV, type Point } from './chart.ts';
import { crest, watchCrests } from './crest.ts';
import { ensaio } from './ensaio.ts';
import { fetchRound } from './feed.ts';
import { hora, momento, pct } from './format.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const GRE_MIR = '401841347';

/** Só mexe no DOM quando o conteúdo mudou: evita piscar escudo a cada consulta ao placar. */
const painted = new WeakMap<HTMLElement, string>();
function paint(el: HTMLElement, html: string): void {
  if (painted.get(el) === html) return;
  painted.set(el, html);
  el.innerHTML = html;
}

const params = new URLSearchParams(location.search);
const rehearsal = params.has('ensaio');
const source = rehearsal ? ensaio(params.get('ensaio') ?? '') : fetchRound;

const store = {
  live: null as LiveMatch[] | null,
  /** Previsão de cada minuto virtual, com a assinatura do estado que a gerou. */
  cache: new Map<number, { sig: string; f: Forecast }>(),
  /** Minuto que a pessoa escolheu rever; null acompanha o ao vivo. */
  viewV: null as number | null,
  failures: 0,
  flags: { sig: '', value: {} as ReturnType<typeof possible> },
};

/* ───────────────────────── previsão e histórico ───────────────────────── */

function forecastAt(v: number, matches: LiveMatch[]): Forecast {
  const sig = signature(matches, DECISIVE);
  const hit = store.cache.get(v);
  if (hit && hit.sig === sig) return hit.f;
  const f = forecast(matches);
  store.cache.set(v, { sig, f });
  return f;
}

/** Previsão já calculada para o minuto `v`, se ainda vale para os lances conhecidos. */
function cached(v: number): Forecast | null {
  const live = store.live;
  const hit = store.cache.get(v);
  if (!live || !hit) return null;
  return hit.sig === signature(roundAt(live, v), DECISIVE) ? hit.f : null;
}

/** Só crava "livre" ou "caiu" quando é matemático, não quando a chance ficou minúscula. */
function flags(matches: LiveMatch[]) {
  const sig = DECISIVE.map((id) => {
    const m = matches.find((x) => x.id === id)!;
    return `${m.phase === 'fim'}.${m.hg}.${m.ag}`;
  }).join('|');
  if (store.flags.sig !== sig) store.flags = { sig, value: possible(matches) };
  return store.flags.value;
}

let backfill = 0;

/**
 * Minutos que entram no gráfico. A chance só dá salto quando sai gol ou cartão, então basta
 * um ponto a cada três minutos mais os dois lados de cada lance: fica idêntico a olho nu e
 * custa menos da metade do processamento num celular.
 */
function wanted(live: LiveMatch[], vNow: number): number[] {
  const set = new Set<number>([0, V_HALFTIME]);
  for (let v = 0; v < vNow; v += 3) set.add(v);
  for (const m of live) {
    if (!DECISIVE.includes(m.id)) continue;
    for (const e of m.events) {
      if (e.kind === 'amarelo' && m.id !== GRE_MIR) continue;
      set.add(e.v);
      set.add(e.v - 1);
    }
  }
  return [...set].filter((v) => v >= 0 && v < vNow).sort((a, b) => a - b);
}

/** Calcula aos poucos os minutos que faltam no gráfico, sem travar a tela. */
function fillHistory(): void {
  clearTimeout(backfill);
  const live = store.live;
  if (!live) return;
  const todo = wanted(live, roundV(live));
  const step = () => {
    const started = performance.now();
    let pending = false;
    for (const v of todo) {
      const past = roundAt(live, v);
      const hit = store.cache.get(v);
      if (hit && hit.sig === signature(past, DECISIVE)) continue;
      if (performance.now() - started > 20) {
        pending = true;
        break;
      }
      forecastAt(v, past);
    }
    renderChart();
    renderPlays();
    if (pending) backfill = window.setTimeout(step, 24);
  };
  step();
}

function history(): Point[] {
  const live = store.live;
  if (!live) return [];
  const vNow = roundV(live);
  const out: Point[] = [];
  for (let v = 0; v <= vNow; v++) {
    const hit = store.cache.get(v);
    // ponto calculado com um lance que a fonte depois corrigiu não vale mais
    if (hit && hit.sig === signature(roundAt(live, v), DECISIVE)) out.push({ v, p: hit.f.teams.map((t) => t.pRel) });
  }
  return out;
}

/* ───────────────────────── montagem inicial ───────────────────────── */

function build(): void {
  $('campo').innerHTML =
    `<div class="escala" aria-hidden="true"><span style="--em:0">0%</span><span style="--em:.5">50%</span></div>` +
    THREATENED.map(
      (code) => `
      <div class="raia" data-time="${code}" style="--p:0">
        <div class="raia-nome">${esc(shortName(code))}</div>
        <div class="raia-jogo" data-jogo></div>
        <div class="trilho">
          <div class="fio"></div>
          <div class="pendente">
            ${crest(code, 52)}
            <span class="chance" data-chance></span>
          </div>
        </div>
      </div>`,
    ).join('') +
    `<div class="zona" aria-hidden="true"><span>Série B</span></div>`;

  $('legenda').innerHTML = THREATENED.map(
    (code) => `
    <span class="legenda-item" data-time="${code}">
      <i style="--cor:${COLOR[code]}" class="${code === 'COR' ? 'tracejado' : ''}"></i>
      ${esc(shortName(code))} <b data-chance></b>
    </span>`,
  ).join('');

  watchCrests(document.body);

  // arrastar no gráfico leva o painel inteiro para aquele minuto
  const chart = $('grafico');
  let dragging = false;
  const pick = (ev: PointerEvent) => {
    if (!store.live) return;
    const v = pointerV(chart, ev.clientX);
    const vNow = roundV(store.live);
    store.viewV = v >= vNow ? null : v;
    render();
  };
  chart.addEventListener('pointerdown', (ev) => {
    dragging = true;
    chart.setPointerCapture(ev.pointerId);
    pick(ev);
  });
  chart.addEventListener('pointermove', (ev) => dragging && pick(ev));
  const stop = () => (dragging = false);
  chart.addEventListener('pointerup', stop);
  chart.addEventListener('pointercancel', stop);
  $('volta-botao').addEventListener('click', () => {
    store.viewV = null;
    render();
  });
  new ResizeObserver(() => renderChart()).observe(chart);
}

/* ───────────────────────── desenho ───────────────────────── */

function clockOf(m: LiveMatch): string {
  return m.phase === 'pre' ? hora(m.kickoff) : clockLabel(m.phase, m.minute, m.added);
}

function renderStatus(matches: LiveMatch[], replay: boolean): void {
  const el = $('status');
  const decisive = matches.filter((m) => DECISIVE.includes(m.id));
  const started = matches.some((m) => m.phase !== 'pre');
  let text: string;
  let mode: string;
  if (store.failures >= 3 && !rehearsal) {
    text = 'Sem sinal do placar, tentando de novo';
    mode = 'erro';
  } else if (!started) {
    text = `Começa às ${hora(matches[0].kickoff)}`;
    mode = 'pre';
  } else if (roundOver(matches)) {
    text = 'Encerrado';
    mode = 'fim';
  } else {
    // o relógio mais adiantado entre os jogos que decidem
    const lead = [...decisive].sort((a, b) => toV(b.phase, b.minute, b.added) - toV(a.phase, a.minute, a.added))[0];
    const allBreak = decisive.every((m) => m.phase === 'int' || m.phase === 'fim');
    text = allBreak ? 'Intervalo' : `Ao vivo ${clockLabel(lead.phase, lead.minute, lead.added)}`;
    mode = 'vivo';
  }
  if (replay) mode = 'fim';
  el.dataset.modo = mode;
  $('status-texto').textContent = text;
}

const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}` : names.join(''));

/** A frase do topo: o que está em jogo e, depois do apito, quem caiu. */
function renderContext(matches: LiveMatch[], f: Forecast): void {
  const el = $('contexto');
  const decided = DECISIVE.every((id) => matches.find((m) => m.id === id)!.phase === 'fim');
  if (!decided) {
    el.textContent = 'Última rodada do Brasileirão 2026. Remo e Chapecoense já caíram, faltam dois';
    return;
  }
  const down = f.teams.filter((t) => t.pRel >= 1).map((t) => TEAM[t.code].name);
  const draw = f.teams.filter((t) => t.pRel > 0 && t.pRel < 1).map((t) => TEAM[t.code].name);
  el.textContent =
    down.length === 2
      ? `Fim da rodada. ${list(down)} caem para a Série B com Remo e Chapecoense`
      : `Fim da rodada. ${down.length ? `${list(down)} caiu e a ` : 'A '}última vaga entre ${list(draw)} vai a sorteio na CBF`;
}

/** O jogo do time em três palavras: "x Cruzeiro" antes, "vence 2 a 1" durante, "venceu 2 a 1" depois. */
function situation(code: Code, matches: LiveMatch[]): string {
  const m = matches.find((x) => x.home === code || x.away === code)!;
  const rival = shortName(m.home === code ? m.away : m.home);
  if (m.phase === 'pre') return `x ${rival}`;
  const mine = m.home === code ? m.hg : m.ag;
  const theirs = m.home === code ? m.ag : m.hg;
  const over = m.phase === 'fim';
  const verb = mine > theirs ? (over ? 'venceu' : 'vence') : mine < theirs ? (over ? 'perdeu' : 'perde') : over ? 'empatou' : 'empata';
  return `${verb} ${Math.max(mine, theirs)} a ${Math.min(mine, theirs)}`;
}

function renderPitch(f: Forecast, matches: LiveMatch[]): void {
  const fl = flags(matches);
  for (const t of f.teams) {
    const lane = document.querySelector<HTMLElement>(`.raia[data-time="${t.code}"]`)!;
    lane.querySelector<HTMLElement>('[data-jogo]')!.textContent = situation(t.code, matches);
    const down = t.pRel >= 1 && !fl[t.code]?.canStay;
    const safe = t.pRel <= 0 && !fl[t.code]?.canFall;
    lane.style.setProperty('--p', String(Math.max(0, Math.min(1, t.pRel))));
    lane.classList.toggle('caiu', down);
    lane.classList.toggle('livre', safe);
    const label = down ? 'Caiu' : safe ? 'Livre' : t.pRel <= 0 ? '<1%' : t.pRel >= 1 ? '>99%' : pct(t.pRel);
    lane.querySelector<HTMLElement>('[data-chance]')!.textContent = label;
    lane.setAttribute('aria-label', `${TEAM[t.code].name}: ${label}`);
    const legend = document.querySelector<HTMLElement>(`.legenda-item[data-time="${t.code}"] [data-chance]`);
    if (legend) legend.textContent = label;
  }
}

function scorers(m: LiveMatch, side: 'home' | 'away'): string {
  return m.events
    .filter((e) => e.kind === 'gol' && e.side === side)
    .map((e) => `${e.player ? `${esc(e.player)} ` : ''}${e.label}${e.note === 'contra' ? ' (contra)' : e.note === 'pênalti' ? ' (pênalti)' : ''}`)
    .join(', ');
}

const reds = (n: number) => (n > 0 ? `<span class="vermelho" title="${n} expulso${n > 1 ? 's' : ''}">${n > 1 ? n : ''}</span>` : '');

function matchRow(m: LiveMatch, big: boolean): string {
  const live = m.phase === '1T' || m.phase === '2T';
  const size = big ? 30 : 22;
  const name = (code: Code) => esc(big ? TEAM[code].name : shortName(code));
  const mark = (code: Code) => (THREATENED.includes(code) ? ' ameacado' : '');
  const score =
    m.phase === 'pre'
      ? `<span class="placar placar-pre">${hora(m.kickoff)}</span>`
      : `<span class="placar"><b>${m.hg}</b><i>x</i><b>${m.ag}</b></span>`;
  const sh = big ? scorers(m, 'home') : '';
  const sa = big ? scorers(m, 'away') : '';
  return `
    <article class="jogo${big ? '' : ' jogo-menor'}${live ? ' rolando' : ''}">
      <div class="jogo-linha">
        <span class="lado casa${mark(m.home)}">${crest(m.home, size)}<span class="nome">${name(m.home)}</span>${reds(m.redsHome)}</span>
        ${score}
        <span class="lado fora${mark(m.away)}">${reds(m.redsAway)}<span class="nome">${name(m.away)}</span>${crest(m.away, size)}</span>
      </div>
      ${m.phase === 'pre' ? '' : `<div class="jogo-meta"><span class="gols casa">${sh}</span><span class="relogio">${clockOf(m)}</span><span class="gols fora">${sa}</span></div>`}
    </article>`;
}

function renderMatches(matches: LiveMatch[], f: Forecast): void {
  const by = new Map(matches.map((m) => [m.id, m]));
  paint($('jogos'), DECISIVE.map((id) => matchRow(by.get(id)!, true)).join(''));
  paint(
    $('outros'),
    FIXTURES.filter((x) => !DECISIVE.includes(x.id))
      .map((x) => matchRow(by.get(x.id)!, false))
      .join(''),
  );

  // a disputa nos cartões entre Grêmio e Mirassol
  const gm = by.get(GRE_MIR)!;
  const note = $('cartoes');
  const gre = { r: CARDS.GRE.reds + gm.redsHome, y: CARDS.GRE.yellows + gm.yellowsHome };
  const mir = { r: CARDS.MIR.reds + gm.redsAway, y: CARDS.MIR.yellows + gm.yellowsAway };
  const stillOpen = f.pTiebreak > 0.0005;
  note.hidden = !stillOpen;
  if (stillOpen) {
    paint(
      note,
      `Se o Grêmio vencer por um gol, ele e o Mirassol terminam iguais em tudo e a vaga vai para quem tiver menos cartões. ` +
        `Vermelhos na temporada: Grêmio <b>${gre.r}</b>, Mirassol <b>${mir.r}</b>. Amarelos: Grêmio <b>${gre.y}</b>, Mirassol <b>${mir.y}</b>. ` +
        `Se até isso empatar, a CBF sorteia. Chance de a vaga ser decidida assim: <b>${pct(f.pTiebreak)}</b>`,
    );
  }
}

function currentResult(code: Code, matches: LiveMatch[]): Result | null {
  const m = matches.find((x) => x.home === code || x.away === code)!;
  if (m.phase === 'pre') return null;
  const mine = m.home === code ? m.hg : m.ag;
  const theirs = m.home === code ? m.ag : m.hg;
  return mine > theirs ? 2 : mine === theirs ? 1 : 0;
}

function renderIf(f: Forecast, matches: LiveMatch[]): void {
  const cell = (p: number, on: boolean) =>
    `<td class="${on ? 'agora' : ''}${Number.isNaN(p) ? ' vazio' : ''}" style="--f:${Number.isNaN(p) ? 0 : p}">${Number.isNaN(p) ? '' : pct(p)}</td>`;
  const anyLive = matches.some((m) => m.phase !== 'pre');
  paint(
    $('se'),
    `<table>
      <thead><tr><th></th><th>Vencendo</th><th>Empatando</th><th>Perdendo</th></tr></thead>
      <tbody>` +
    [...f.teams]
      .reverse()
      .map((t) => {
        const now = currentResult(t.code, matches);
        return `<tr><th scope="row">${crest(t.code, 22)}<span>${esc(shortName(t.code))}</span></th>${cell(t.relIf[2], now === 2)}${cell(t.relIf[1], now === 1)}${cell(t.relIf[0], now === 0)}</tr>`;
      })
      .join('') +
    `</tbody></table>` +
    (anyLive ? `<p class="nota">Com contorno, o resultado de cada um neste momento</p>` : ''),
  );
}

function renderPairs(f: Forecast): void {
  const top = f.pairs.filter((x) => x.p >= 0.005).slice(0, 5);
  paint(
    $('duplas'),
    top
    .map(
      (x) => `
      <div class="dupla" style="--f:${x.p}">
        <span class="dupla-times">${crest(x.a, 24)}${crest(x.b, 24)}<span>${esc(shortName(x.a))} e ${esc(shortName(x.b))}</span></span>
        <b>${pct(x.p)}</b>
      </div>`,
    )
    .join(''),
  );
}

function renderTable(matches: LiveMatch[]): void {
  const rows = liveTable(matches).filter((r) => r.pos >= 12);
  paint(
    $('tabela'),
    `<table>
      <thead><tr><th></th><th class="esq">Time</th><th title="Pontos">P</th><th title="Vitórias">V</th><th title="Saldo de gols">SG</th><th title="Gols pró">GP</th></tr></thead>
      <tbody>` +
    rows
      .map((r) => {
        const move = r.was - r.pos;
        const arrow = move > 0 ? `<i class="sobe" title="Subiu ${move}">▲</i>` : move < 0 ? `<i class="desce" title="Caiu ${-move}">▼</i>` : '';
        const z4 = r.pos >= 17;
        const gone = ALREADY_DOWN.includes(r.code);
        return `<tr class="${z4 ? 'z4' : ''}${gone ? ' fora-da-briga' : ''}${r.pos === 17 ? ' corte' : ''}">
          <td class="pos">${r.pos}</td>
          <td class="esq time">${crest(r.code, 20)}<span>${esc(TEAM[r.code].name)}</span>${arrow}</td>
          <td><b>${r.pts}</b></td><td>${r.w}</td><td>${r.gd > 0 ? '+' : ''}${r.gd}</td><td>${r.gf}</td>
        </tr>`;
      })
      .join('') +
    `</tbody></table>`,
  );
}

function renderChart(): void {
  const live = store.live;
  if (!live) return;
  const vNow = roundV(live);
  const points = history();
  const marks = live
    .filter((m) => DECISIVE.includes(m.id))
    .flatMap((m) => m.events.filter((e) => e.kind === 'gol' && e.v <= vNow).map((e) => ({ v: e.v })));
  const el = $('grafico');
  el.classList.toggle('vazio', vNow === 0);
  if (vNow === 0) {
    el.innerHTML = `<p class="grafico-vazio">O gráfico começa junto com os jogos</p>`;
    $('linha-dica').hidden = true;
    return;
  }
  $('linha-dica').hidden = false;
  drawChart(el, { points, marks, cursor: store.viewV ?? vNow, vNow });
}

/** O que cada gol (ou expulsão) dos jogos decisivos mudou na chance de cada time. */
function renderPlays(): void {
  const live = store.live;
  if (!live) return;
  const limit = store.viewV ?? roundV(live);
  const byV = new Map<number, { m: LiveMatch; e: MatchEvent }[]>();
  for (const m of live) {
    if (!DECISIVE.includes(m.id)) continue;
    for (const e of m.events) {
      if (e.kind === 'amarelo' || e.v > limit) continue;
      byV.set(e.v, [...(byV.get(e.v) ?? []), { m, e }]);
    }
  }
  const items = [...byV.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([v, plays]) => {
      const then = roundAt(live, v);
      const what = plays
        .map(({ m, e }) => {
          const at = then.find((x) => x.id === m.id)!;
          const team = shortName(e.side === 'home' ? m.home : m.away);
          const title = e.kind === 'gol' ? `Gol do ${esc(team)}${e.note === 'contra' ? ' (contra)' : ''}` : `Expulsão no ${esc(team)}`;
          return `<p><b>${title}</b> <span>${esc(shortName(m.home))} ${at.hg} x ${at.ag} ${esc(shortName(m.away))}</span></p>`;
        })
        .join('');
      // quem mais sentiu o lance: compara o minuto anterior com o do lance
      const before = cached(v - 1);
      const after = cached(v);
      const moves =
        before && after
          ? after.teams
              .map((t, i) => ({ code: t.code, from: before.teams[i].pRel, to: t.pRel }))
              .filter((x) => Math.abs(x.to - x.from) >= 0.02)
              .sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from))
              .slice(0, 3)
              .map((x) => `<span class="${x.to > x.from ? 'pior' : 'melhor'}">${esc(shortName(x.code))} de ${pct(x.from)} para ${pct(x.to)}</span>`)
              .join('')
          : '';
      return `<li><span class="lance-min">${plays[0].e.label}</span><div>${what}${moves ? `<div class="mexeu">${moves}</div>` : ''}</div></li>`;
    });
  $('lances-bloco').hidden = items.length === 0;
  paint($('lances'), items.join(''));
}

function render(): void {
  const live = store.live;
  if (!live) return;
  const vNow = roundV(live);
  if (store.viewV !== null && store.viewV >= vNow) store.viewV = null;
  const replay = store.viewV !== null;
  const v = store.viewV ?? vNow;
  const matches = replay ? roundAt(live, v) : live;
  const f = forecastAt(v, matches);

  $('app').classList.remove('carregando');
  $('volta').hidden = !replay;
  if (replay) $('volta-texto').textContent = `Você está vendo ${momento(v)}`;
  $('aviso').hidden = !rehearsal;
  if (rehearsal) $('aviso').textContent = 'Ensaio com placares fictícios, só para testar o painel';

  renderStatus(live, replay);
  renderContext(matches, f);
  renderPitch(f, matches);
  renderMatches(matches, f);
  renderIf(f, matches);
  renderPairs(f);
  renderTable(matches);
  renderChart();
  renderPlays();
}

/* ───────────────────────── aviso de gol ───────────────────────── */

const toasts: string[] = [];
let toasting = false;

function announce(prev: LiveMatch[], next: LiveMatch[]): void {
  for (const m of next) {
    const old = prev.find((x) => x.id === m.id);
    if (!old || old.phase === 'pre') {
      if (!old || m.hg + m.ag === 0) continue;
    }
    const before = old ? old.hg + old.ag : 0;
    const now = m.hg + m.ag;
    if (now === before) continue;
    const line = `${esc(shortName(m.home))} ${m.hg} x ${m.ag} ${esc(shortName(m.away))}`;
    if (now < before) {
      toasts.push(`<small>Gol anulado</small><b>${line}</b>`);
    } else {
      const scorer = m.hg > (old?.hg ?? 0) ? m.home : m.away;
      toasts.push(`<small>Gol do ${esc(TEAM[scorer].name)}</small><b>${line}</b>`);
    }
  }
  if (!toasting) nextToast();
}

function nextToast(): void {
  const el = $('gol');
  const html = toasts.shift();
  if (!html) {
    toasting = false;
    el.hidden = true;
    return;
  }
  toasting = true;
  el.innerHTML = html;
  el.hidden = false;
  el.classList.remove('entra');
  void el.offsetWidth;
  el.classList.add('entra');
  setTimeout(nextToast, 5200);
}

/* ───────────────────────── ciclo de atualização ───────────────────────── */

function nextDelay(): number {
  if (rehearsal) return 1100;
  const live = store.live;
  if (!live) return 5000;
  if (roundOver(live)) return 120_000;
  if (live.some((m) => m.phase !== 'pre')) return 8000;
  const untilKickoff = new Date(live[0].kickoff).getTime() - Date.now();
  return untilKickoff < 10 * 60_000 ? 10_000 : 45_000;
}

async function tick(): Promise<void> {
  try {
    const next = await source();
    const prev = store.live;
    // resposta que volta no tempo (cache velho ou falha da fonte) é ignorada
    const stale = prev && !rehearsal && roundV(next) < roundV(prev) - 3;
    if (!stale) {
      store.live = next;
      store.failures = 0;
      if (prev && store.viewV === null) announce(prev, next);
      render();
      fillHistory();
    }
  } catch {
    store.failures++;
    if (store.live) renderStatus(store.live, store.viewV !== null);
    else if (store.failures >= 2) $('status-texto').textContent = 'Sem sinal do placar, tentando de novo';
  }
  setTimeout(tick, document.hidden ? Math.max(nextDelay(), 20_000) : nextDelay());
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && store.live && !roundOver(store.live)) void source().then((next) => {
    if (store.live && roundV(next) >= roundV(store.live) - 3) {
      store.live = next;
      render();
      fillHistory();
    }
  }).catch(() => {});
});

build();
void tick();

// usado nos testes de navegador e na hora de congelar o resultado
(window as unknown as { __quemCai: unknown }).__quemCai = { store, V_END };
