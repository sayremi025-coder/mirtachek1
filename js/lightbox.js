/* =========================================================================
   Мир Тачек — полноэкранный просмотр фото с масштабированием
   Увеличение: кнопки + / −, колесо мыши, два пальца (pinch), двойное касание.
   При увеличении фото двигается пальцем или мышью. Без увеличения — свайп
   влево/вправо листает фото. Закрытие: крестик, Esc, кнопка «Назад» телефона.
   ========================================================================= */
import { normalizeImageUrl } from './utils.js';
import { icon } from './icons.js';

const MIN = 1, MAX = 6, STEP = 1.6;
const st = { list: [], i: 0, s: 1, x: 0, y: 0, open: false, pushed: false, skipPop: false };
const pointers = new Map();
let gesture = null;
let lastTap = 0;
let el = null;

function build() {
  if (el) return el;
  el = document.createElement('div');
  el.className = 'lb';
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', 'Просмотр фото');
  el.innerHTML = `
    <div class="lb__bar">
      <span class="lb__count" id="lbCount"></span>
      <div class="lb__tools">
        <button type="button" class="lb__btn" data-lb="out" aria-label="Уменьшить">${icon('minus')}</button>
        <button type="button" class="lb__btn lb__zoom" data-lb="fit" aria-label="Исходный размер" id="lbZoom">100%</button>
        <button type="button" class="lb__btn" data-lb="in" aria-label="Увеличить">${icon('plus')}</button>
        <button type="button" class="lb__btn" data-lb="close" aria-label="Закрыть">${icon('x')}</button>
      </div>
    </div>
    <div class="lb__stage" id="lbStage"><img class="lb__img" id="lbImg" alt="" draggable="false" referrerpolicy="no-referrer"></div>
    <button type="button" class="lb__nav lb__nav--prev" data-lb="prev" aria-label="Предыдущее фото">${icon('chevronLeft')}</button>
    <button type="button" class="lb__nav lb__nav--next" data-lb="next" aria-label="Следующее фото">${icon('chevronRight')}</button>
    <div class="lb__hint" id="lbHint">Двойное касание или два пальца — увеличить</div>`;
  document.body.appendChild(el);

  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lb]');
    if (!b) return;
    const a = b.dataset.lb;
    if (a === 'in') zoomAt(st.s * STEP);
    else if (a === 'out') zoomAt(st.s / STEP);
    else if (a === 'fit') reset();
    else if (a === 'prev') go(-1);
    else if (a === 'next') go(1);
    else if (a === 'close') close();
  });
  const stage = el.querySelector('#lbStage');
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = point(e);
    zoomAt(st.s * (e.deltaY < 0 ? 1.2 : 1 / 1.2), p.x, p.y);
  }, { passive: false });
  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('pointermove', onMove);
  stage.addEventListener('pointerup', onUp);
  stage.addEventListener('pointercancel', onUp);
  stage.addEventListener('dblclick', (e) => { const p = point(e); zoomAt(st.s > 1.05 ? 1 : 2.5, p.x, p.y); });
  return el;
}

/** Координаты относительно центра сцены */
function point(e) {
  const r = el.querySelector('#lbStage').getBoundingClientRect();
  return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
}

function clamp() {
  const r = el.querySelector('#lbStage').getBoundingClientRect();
  const mx = (r.width * (st.s - 1)) / 2, my = (r.height * (st.s - 1)) / 2;
  st.x = Math.max(-mx, Math.min(mx, st.x));
  st.y = Math.max(-my, Math.min(my, st.y));
}

function apply(animate = false) {
  const img = el.querySelector('#lbImg');
  img.style.transition = animate ? 'transform .2s ease' : 'none';
  img.style.transform = `translate(${st.x}px, ${st.y}px) scale(${st.s})`;
  el.querySelector('#lbZoom').textContent = Math.round(st.s * 100) + '%';
  el.classList.toggle('is-zoomed', st.s > 1.01);
}

function zoomAt(s2, px = 0, py = 0, animate = true) {
  const s1 = st.s;
  const s = Math.max(MIN, Math.min(MAX, s2));
  // точка под пальцем/курсором остается на месте
  st.x = px - ((px - st.x) * s) / s1;
  st.y = py - ((py - st.y) * s) / s1;
  st.s = s;
  if (s <= 1.001) { st.s = 1; st.x = 0; st.y = 0; }
  clamp();
  apply(animate);
}

function reset() { st.s = 1; st.x = 0; st.y = 0; apply(true); }

function show() {
  const img = el.querySelector('#lbImg');
  img.src = normalizeImageUrl(st.list[st.i]);
  reset();
  const many = st.list.length > 1;
  el.querySelector('#lbCount').textContent = many ? `${st.i + 1} / ${st.list.length}` : '';
  el.querySelectorAll('.lb__nav').forEach((b) => { b.hidden = !many; });
}

function go(d) {
  if (st.list.length < 2) return;
  st.i = (st.i + d + st.list.length) % st.list.length;
  show();
}

/* ------------------------------ Жесты ------------------------------ */
function onDown(e) {
  e.preventDefault();
  try { el.querySelector('#lbStage').setPointerCapture(e.pointerId); } catch (err) { /* указатель уже отпущен */ }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  el.querySelector('#lbHint').classList.add('is-off');
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const r = el.querySelector('#lbStage').getBoundingClientRect();
    gesture = {
      type: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), s0: st.s, x0: st.x, y0: st.y,
      cx: (a.x + b.x) / 2 - r.left - r.width / 2, cy: (a.y + b.y) / 2 - r.top - r.height / 2,
    };
  } else if (pointers.size === 1) {
    const now = Date.now();
    if (e.pointerType !== 'mouse' && now - lastTap < 300) {
      const p = point(e);
      zoomAt(st.s > 1.05 ? 1 : 2.5, p.x, p.y);
      lastTap = 0;
      gesture = null;
      return;
    }
    lastTap = now;
    gesture = { type: 'pan', sx: e.clientX, sy: e.clientY, x0: st.x, y0: st.y, moved: false };
  }
}

function onMove(e) {
  if (!pointers.has(e.pointerId) || !gesture) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (gesture.type === 'pinch' && pointers.size >= 2) {
    const [a, b] = [...pointers.values()];
    const s = Math.max(MIN, Math.min(MAX, (gesture.s0 * Math.hypot(a.x - b.x, a.y - b.y)) / gesture.d0));
    st.x = gesture.cx - ((gesture.cx - gesture.x0) * s) / gesture.s0;
    st.y = gesture.cy - ((gesture.cy - gesture.y0) * s) / gesture.s0;
    st.s = s;
    clamp();
    apply(false);
  } else if (gesture.type === 'pan') {
    const dx = e.clientX - gesture.sx, dy = e.clientY - gesture.sy;
    if (Math.abs(dx) + Math.abs(dy) > 6) gesture.moved = true;
    if (st.s > 1.01) {
      st.x = gesture.x0 + dx;
      st.y = gesture.y0 + dy;
      clamp();
      apply(false);
    } else {
      el.querySelector('#lbImg').style.transform = `translateX(${dx}px)`;
    }
  }
}

function onUp(e) {
  pointers.delete(e.pointerId);
  if (!gesture) return;
  if (gesture.type === 'pinch') {
    if (pointers.size === 0) { if (st.s < 1.05) reset(); gesture = null; }
    return;
  }
  if (gesture.type === 'pan' && st.s <= 1.01) {
    const dx = e.clientX - gesture.sx;
    if (Math.abs(dx) > 60 && st.list.length > 1) go(dx < 0 ? 1 : -1);
    else apply(true);
  }
  gesture = null;
}

function onKey(e) {
  if (!st.open) return;
  const k = e.key;
  if (k === 'Escape') close();
  else if (k === 'ArrowRight') go(1);
  else if (k === 'ArrowLeft') go(-1);
  else if (k === '+' || k === '=') zoomAt(st.s * STEP);
  else if (k === '-') zoomAt(st.s / STEP);
  else return;
  e.preventDefault();
  e.stopImmediatePropagation();
}

/* ------------------------------ API ------------------------------- */
export function openLightbox(list, index = 0) {
  const imgs = (list || []).filter(Boolean);
  if (!imgs.length) return;
  build();
  st.list = imgs;
  st.i = Math.max(0, Math.min(imgs.length - 1, index));
  st.open = true;
  el.hidden = false;
  el.querySelector('#lbHint').classList.remove('is-off');
  document.documentElement.classList.add('lb-open');
  show();
  // кнопка «Назад» на телефоне закрывает просмотр, а не уходит со страницы
  try { history.pushState({ mtLightbox: true }, ''); st.pushed = true; } catch (err) { st.pushed = false; }
}

export function close(fromHistory = false) {
  if (!st.open) return;
  st.open = false;
  el.hidden = true;
  pointers.clear();
  gesture = null;
  document.documentElement.classList.remove('lb-open');
  if (st.pushed && !fromHistory) { st.pushed = false; st.skipPop = true; history.back(); }
  st.pushed = false;
}

export const isOpen = () => st.open;
/** true один раз после закрытия крестиком: это «Назад», вызванный самим просмотром */
export function consumeSkipPop() { const v = st.skipPop; st.skipPop = false; return v; }

document.addEventListener('keydown', onKey, true);
