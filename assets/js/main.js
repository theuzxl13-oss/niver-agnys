// Diretor de cenas: carrega a arte, controla transições, áudio e fluxo do convite.
import { audio } from './audio.js';
import { Particles } from './particles.js';
import * as art from './art.js';
import { IS_DEMO, EVENT } from './config.js';
import { store } from './store.js';
import { validateRsvp } from './validation.js';
import { initForm } from './form.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const T = (ms) => (reduced ? Math.min(ms, 200) : ms);
const wait = (ms) => new Promise((r) => setTimeout(r, T(ms)));
const EASE = 'cubic-bezier(.65,0,.35,1)';
const anim = (el, kf, o = {}) => el.animate(kf, { fill: 'forwards', easing: EASE, ...o, duration: T(o.duration ?? 600), delay: T(o.delay ?? 0) }).finished;
// cancela apenas animações criadas via JS (preserva as animações CSS contínuas, como chamas e névoa)
const clearAnims = (el) => el.getAnimations({ subtree: true }).forEach((a) => { if (a.animationName === undefined && a.transitionProperty === undefined) a.cancel(); });
const center = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

if (!IS_DEMO) document.documentElement.classList.add('is-live');

const S = Object.fromEntries($$('.scene').map((s) => [s.id, s]));
let busy = false;
const particles = new Particles($('#fx'));

/* ------------------------------------------------------------------ */
/* Arte                                                               */
/* ------------------------------------------------------------------ */
function paintArt() {
  const map = {
    mountains: () => art.mountainsSVG(),
    castle: () => art.castleSVG(),
    'forest-l': () => art.forestSVG(3),
    'forest-r': () => art.forestSVG(9),
    'corr-dark': () => art.corridorSVG('dark'),
    'corr-light': () => art.corridorSVG('light'),
    'wizard-fall': () => art.wizardSVG('fall'),
    'wizard-sit': () => art.wizardSVG('sit'),
    shelves: () => art.bookshelfSVG(),
    seal: () => art.sealSVG(),
  };
  // IDs duplicados de <defs> no brasão (aparece 2x) são idênticos, então não há conflito visual.
  $$('[data-art]').forEach((el) => { const f = map[el.dataset.art]; if (f) el.innerHTML = f(); });

  const root = document.documentElement.style;
  root.setProperty('--arch', art.archPolygon(0.42, 16));
  root.setProperty('--arch2', art.archPolygon(0.36, 16));
  root.setProperty('--paper-noise', art.noiseUrl(0.28, 0.9));
  $('.gates .wall').style.backgroundImage = art.stoneTile({ seed: 3, hue: 240, sat: 6, light: [15, 24] });
  $('.hall-bg').style.backgroundImage = art.stoneTile({ seed: 8, hue: 28, sat: 14, light: [13, 21], mortar: '#0a0705' });
  $('.dg-wall').style.backgroundImage = art.stoneTile({ seed: 13, hue: 150, sat: 9, light: [7, 13], mortar: '#020302' });

  // Estrelas
  const r = art.seeded(99);
  const stars = (n) => Array.from({ length: n }, () => {
    const s = r(); return `${(r() * 100).toFixed(2)}vw ${(r() * 62).toFixed(2)}vh 0 ${s > 0.92 ? 1.2 : s > 0.6 ? 0.6 : 0.2}px rgba(255,${240 + Math.floor(r() * 15)},${215 + Math.floor(r() * 40)},${(0.5 + r() * 0.5).toFixed(2)})`;
  }).join(',');
  $('.stars.s1').style.boxShadow = stars(90);
  $('.stars.s2').style.boxShadow = stars(70);

  // Estandartes com emblemas originais (cores das quatro casas)
  const emblems = [
    '<path d="M50 8l10 28h30l-24 18 9 30-25-18-25 18 9-30L10 36h30z"/>',
    '<path d="M60 10a40 40 0 1 0 30 70A34 34 0 1 1 60 10z"/>',
    '<path d="M50 6c20 18 32 44 18 80-4-14-12-26-18-30-6 4-14 16-18 30C18 50 30 24 50 6z"/>',
    '<path d="M30 20h40v12H58v14h14v12H58v34H42V58H28V46h14V32H30z"/>',
  ];
  const colors = [['#6b1324', '#d8b35f'], ['#12402b', '#c3c9cc'], ['#16295a', '#c08a4b'], ['#9a7414', '#1a1410']];
  const banner = (i) => `<div class="banner" style="--c:linear-gradient(180deg,${colors[i][0]},${colors[i][0]}dd);--t:${colors[i][1]}"><svg viewBox="0 0 100 100" fill="${colors[i][1]}">${emblems[i]}</svg></div>`;
  $('.banners').innerHTML = `<div class="bgrp">${banner(0)}${banner(1)}</div><div class="bgrp">${banner(2)}${banner(3)}</div>`;

  // Velas flutuantes
  const n = innerWidth < 600 ? 13 : 24;
  const rc = art.seeded(42);
  $('.candles').innerHTML = Array.from({ length: n }, () => {
    const s = 0.5 + rc() * 0.8;
    const x = 2 + rc() * 96;
    let y = 4 + rc() * 70;
    if (x > 22 && x < 78 && y < 34) y += 34; // não cobrir o título
    return `<div class="candle" style="--x:${x.toFixed(1)}%;--y:${y.toFixed(1)}%;--s:${s.toFixed(2)};--o:${(0.55 + s * 0.4).toFixed(2)};--d:${(2.8 + rc() * 3).toFixed(1)}s;animation-delay:-${(rc() * 4).toFixed(1)}s"><i class="flame"></i></div>`;
  }).join('');

  // Túnel de queda e destroços
  const tex = art.stoneTile({ seed: 17, hue: 150, sat: 8, light: [10, 20], mortar: '#020302', w: 260, h: 200 });
  $('.shaft').innerHTML = Array.from({ length: 6 }, (_, i) => `<div class="tun" style="background-image:${tex};animation-delay:-${(i * 0.25).toFixed(2)}s"></div>`).join('') + '<div class="speed"></div>';
  const rr = art.seeded(5);
  $('.debris').innerHTML = Array.from({ length: 14 }, () => {
    const a = rr() * Math.PI * 2, d = 30 + rr() * 30;
    return `<i class="rock" style="--x:${(Math.cos(a) * d).toFixed(1)}vmax;--y:${(Math.sin(a) * d).toFixed(1)}vmax;--s:${(6 + rr() * 16).toFixed(0)}px;--d:${(0.9 + rr() * 0.9).toFixed(2)}s;--dl:-${(rr() * 1.5).toFixed(2)}s"></i>`;
  }).join('');
}

/* ------------------------------------------------------------------ */
/* Utilidades de cena                                                 */
/* ------------------------------------------------------------------ */
function activate(id) {
  for (const s of Object.values(S)) {
    s.classList.toggle('active', s.id === id);
    s.classList.remove('under');
    s.setAttribute('aria-hidden', String(s.id !== id));
    s.inert = s.id !== id;
  }
}
function under(id) { S[id].classList.add('under'); }
async function veil(to, ms = 500, gold = false) {
  const v = $('#veil');
  v.classList.toggle('gold', gold);
  await anim(v, [{ opacity: getComputedStyle(v).opacity }, { opacity: to }], { duration: ms, easing: 'ease-in-out' });
}

/* ------------------------------------------------------------------ */
/* Carregamento → Fachada                                             */
/* ------------------------------------------------------------------ */
async function boot() {
  paintArt();
  particles.setTheme('stars');
  const bar = $('.loader-bar i');
  requestAnimationFrame(() => { bar.style.width = '35%'; });
  const autoplay = audio.tryAutoplay();
  const fonts = document.fonts ? document.fonts.ready : Promise.resolve();
  fonts.then(() => { bar.style.width = '80%'; });
  await Promise.race([Promise.all([fonts, wait(2100)]), wait(4500)]);
  bar.style.width = '100%';
  await wait(250);

  // Se o navegador bloqueou o som automático, um toque abre a convocação já com a música.
  if (!(await autoplay) && audio.prefs.music && !audio.playing) {
    const open = $('#btn-abrir');
    $('.loader-bar').hidden = true;
    open.hidden = false;
    anim(open, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: 'ease-out' });
    open.focus({ preventScroll: true });
    await new Promise((r) => open.addEventListener('click', () => { audio.unlock(); audio.magic(0.06); r(); }, { once: true }));
    anim(open, [{ opacity: 1 }, { opacity: 0 }], { duration: 400 });
  }

  under('facade');
  const world = $('.facade .world');
  const copy = $('.facade-copy');
  copy.style.opacity = 0;
  anim(S.loader, [{ opacity: 1 }, { opacity: 0 }], { duration: 900 });
  await anim(world, [{ transform: 'scale(1.14)', filter: 'brightness(.3)' }, { transform: 'scale(1)', filter: 'brightness(1)' }], { duration: 2600, easing: 'cubic-bezier(.2,.7,.2,1)' }).then(() => {}, () => {});
  activate('facade');
  clearAnims(S.loader);
  copy.style.opacity = '';
  $$('.facade-copy > *').forEach((el, i) => anim(el, [{ opacity: 0, transform: 'translateY(14px)', filter: 'blur(6px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }], { duration: 1100, delay: i * 260, easing: 'ease-out' }));
}

/* ------------------------------------------------------------------ */
/* Fachada → Portões → Salão                                          */
/* ------------------------------------------------------------------ */
async function enterCastle(ev) {
  if (busy) return; busy = true;
  audio.unlock();
  audio.magic();
  const [bx, by] = center(ev.currentTarget);
  particles.burst(bx, by, { n: 70, speed: 5 });

  const world = $('.facade .world');
  await anim($('.facade-copy'), [{ opacity: 1 }, { opacity: 0, transform: 'translateX(-50%) translateY(-20px)' }], { duration: 600 });

  // aproximação cinematográfica até o portão
  const gate = $('#gate').getBoundingClientRect();
  const ox = gate.left + gate.width / 2, oy = gate.top + gate.height * 0.65;
  world.style.transformOrigin = `${ox}px ${oy}px`;
  const scale = Math.min(14, Math.max(6, (innerWidth * 0.5) / gate.width));
  audio.steps(6, 0.45);
  const zoom = anim(world, [{ transform: 'scale(1)' }, { transform: `scale(${scale})` }], { duration: 3000, easing: 'cubic-bezier(.55,0,.8,.3)' });
  await wait(1900);
  // os portões surgem do brilho do portão
  under('gates');
  S.gates.style.zIndex = 7;
  await anim(S.gates, [{ opacity: 0, transform: 'scale(.55)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 1100, easing: 'cubic-bezier(.2,.6,.3,1)' });
  await zoom;
  activate('gates');
  S.gates.style.zIndex = '';
  audio.setMood('hall');
  particles.setTheme('ember');
  await wait(500);

  // abertura dos portões
  audio.door(3);
  const leak = $('.leak');
  await anim(leak, [{ opacity: 0 }, { opacity: 1 }], { duration: 500 });
  const doorEase = 'cubic-bezier(.45,.05,.25,1)';
  anim($('.door-l'), [{ transform: 'rotateY(0)' }, { transform: 'rotateY(84deg)' }], { duration: 3000, easing: doorEase });
  anim($('.door-r'), [{ transform: 'rotateY(0)' }, { transform: 'rotateY(-84deg)' }], { duration: 3000, easing: doorEase });
  anim(leak, [{ opacity: 1, transform: 'scaleX(1)' }, { opacity: 0, transform: 'scaleX(30)' }], { duration: 1200, delay: 200 });
  anim($('.beyond'), [{ filter: 'brightness(.6)' }, { filter: 'brightness(1.2)' }], { duration: 3000 });
  await wait(2500);

  // atravessando a passagem: primeiro a carta com as informações da festa
  audio.steps(4, 0.42);
  under('letter');
  anim($('.flash'), [{ opacity: 0 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], { duration: 1600, easing: 'ease-in-out' });
  await anim(S.gates, [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(3.2)', opacity: 1, offset: 0.7 }, { transform: 'scale(4)', opacity: 0 }], { duration: 1600, easing: 'cubic-bezier(.5,0,.6,1)' });
  activate('letter');
  $('.letter-scroll-area').scrollTop = 0;
  // a coruja traz a carta voando; o pergaminho surge quando ela entrega
  const letterScroll = $('.letter-scroll');
  letterScroll.style.opacity = '0';
  setTimeout(() => audio.paper(), T(1700));
  anim(letterScroll, [{ opacity: 0, transform: 'translateY(26px) scale(.96)', filter: 'brightness(1.7)' }, { opacity: 1, transform: 'none', filter: 'brightness(1)' }], { duration: 1400, delay: 1700, easing: 'cubic-bezier(.2,.7,.2,1)' })
    .then(() => { letterScroll.style.opacity = ''; }, () => {});
  // repõe a fachada para um eventual recomeço
  clearAnims(S.facade); clearAnims(S.gates);
  busy = false;
}

// Carta → Salão (escolha dos dois caminhos)
async function letterToHall(ev) {
  if (busy) return; busy = true;
  audio.unlock();
  audio.magic();
  const [bx, by] = center(ev.currentTarget);
  particles.burst(bx, by, { n: 60, speed: 5 });
  audio.steps(4, 0.42);
  await veil(1, 700, true);
  clearAnims(S.letter);
  activate('hall');
  particles.setTheme('ember');
  veil(0, 800, true);
  anim($('.hall-world'), [{ transform: 'scale(1.18)', filter: 'brightness(1.6)' }, { transform: 'scale(1)', filter: 'brightness(1)' }], { duration: 1800, easing: 'cubic-bezier(.2,.7,.2,1)' });
  hallIntro();
  busy = false;
}

function hallIntro() {
  const parts = [$('.hall-head'), $('#path-dark'), $('#path-light')];
  parts.forEach((el, i) => anim(el, [{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: 1000, delay: 400 + i * 220, easing: 'ease-out' }));
}

/* ------------------------------------------------------------------ */
/* Recusa: queda no calabouço                                         */
/* ------------------------------------------------------------------ */
const DUNGEON_TEXT = ['Parece que você escolheu o caminho das trevas...', 'Sua ausência será sentida!'];
let dripTimer = null;

async function decline(ev) {
  if (busy) return; busy = true;
  audio.unlock();
  const btn = ev.currentTarget;
  const [bx, by] = center(btn);
  particles.burst(bx, by, { n: 40, colors: ['120,255,170', '60,200,120'], speed: 3 });
  audio.rumble(2.6);
  S.hall.classList.add('shake');
  const cracks = $('.cracks');
  const [dx] = center($('#path-dark .arch'));
  cracks.style.transform = `translateX(${dx - innerWidth / 2}px)`;
  $('.chasm').style.left = `${dx}px`;
  cracks.style.opacity = 1;
  $$('.cracks path').forEach((p, i) => anim(p, [{ strokeDashoffset: 600 }, { strokeDashoffset: 0 }], { duration: 900, delay: i * 110, easing: 'ease-out' }));
  audio.crack();
  await wait(700);
  audio.crack();
  await wait(500);

  // o chão se abre
  const chasm = $('.chasm');
  audio.whoosh(2.8);
  anim(chasm, [{ opacity: 1, width: '4px', height: '4px' }, { opacity: 1, width: '260vmax', height: '180vh' }], { duration: 1000, easing: 'cubic-bezier(.6,0,.9,.4)' });
  await wait(500);
  await anim($('.hall-world'), [{ transform: 'none' }, { transform: 'translateY(-55%) scale(1.25)' }], { duration: 700, easing: 'cubic-bezier(.6,0,.9,.5)' });
  S.hall.classList.remove('shake');

  // queda pelo poço
  activate('fall');
  particles.setTheme('dungeon');
  const faller = $('.faller');
  anim(S.fall, [{ opacity: 0 }, { opacity: 1 }], { duration: 250 });
  await anim(faller, [
    { transform: 'translate(-50%,-50%) scale(1.7) rotate(-25deg)' },
    { transform: 'translate(-50%,-50%) scale(.75) rotate(260deg)', offset: 0.5 },
    { transform: 'translate(-50%,-50%) scale(.06) rotate(720deg)' },
  ], { duration: 2700, easing: 'cubic-bezier(.3,0,.8,.6)' });

  // impacto
  await veil(1, 120);
  audio.thud();
  activate('dungeon');
  clearAnims(S.fall);
  audio.setMood('dungeon');
  $('#dungeon-msg').textContent = '';
  $('.dg-actions').classList.remove('show');
  S.dungeon.classList.add('shake');
  veil(0, 700);
  const [sx, sy] = center($('.sitter'));
  particles.burst(sx, sy + 30, { n: 90, colors: ['170,190,180', '120,140,130', '200,220,205'], speed: 3.2, gravity: -0.01, size: 4 });
  anim($('.sitter'), [{ transform: 'translateY(-60px) scale(1.1,.8)' }, { transform: 'translateY(4px) scale(1.05,.92)', offset: 0.5 }, { transform: 'none' }], { duration: 600, easing: 'ease-out' });
  await wait(450);
  S.dungeon.classList.remove('shake');
  dripTimer = setInterval(() => { if (Math.random() < 0.6) audio.drip(); }, 1700);
  await typewrite($('#dungeon-msg'), DUNGEON_TEXT);
  $('.dg-actions').classList.add('show');
  if (matchMedia('(pointer: fine)').matches) $('#absence-form').firstName.focus({ preventScroll: true });
  busy = false;
}

async function typewrite(el, lines) {
  el.setAttribute('aria-label', lines.join(' '));
  el.textContent = '';
  const cursor = document.createElement('span'); cursor.className = 'cursor'; cursor.setAttribute('aria-hidden', 'true');
  for (let li = 0; li < lines.length; li++) {
    if (li) { el.insertBefore(document.createElement('br'), cursor.parentNode ? cursor : null); await wait(500); }
    const t = document.createTextNode('');
    el.append(t, cursor);
    for (const ch of lines[li]) { t.data += ch; await new Promise((r) => setTimeout(r, reduced ? 0 : ch === '.' ? 160 : 42)); }
  }
  setTimeout(() => cursor.remove(), 2400);
}

async function reconsider() {
  if (busy) return; busy = true;
  clearInterval(dripTimer);
  audio.rise();
  audio.setMood('hall');
  const asc = $('.ascend');
  const [cx] = center(S.dungeon);
  particles.burst(cx, innerHeight * 0.2, { n: 60, speed: 4 });
  await anim(asc, [{ opacity: 0 }, { opacity: 1 }], { duration: 1000, easing: 'ease-in' });
  // limpa o salão para o retorno
  clearAnims(S.hall);
  $('.cracks').style.opacity = 0;
  $('.chasm').style.opacity = 0;
  activate('hall');
  particles.setTheme('ember');
  anim($('.hall-world'), [{ transform: 'translateY(30%)', filter: 'brightness(2)' }, { transform: 'none', filter: 'brightness(1)' }], { duration: 1300, easing: 'cubic-bezier(.2,.7,.2,1)' });
  hallIntro();
  clearAnims(S.dungeon);
  resetAbsence();
  busy = false;
}

// Registro de ausência: quem recusa deixa o nome para o anfitrião saber
function resetAbsence() {
  const f = $('#absence-form');
  f.reset(); f.classList.remove('done');
  const m = f.querySelector('.form-msg'); m.textContent = ''; m.classList.remove('ok');
}
$('#absence-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.currentTarget, msg = f.querySelector('.form-msg'), btn = f.querySelector('button');
  const data = { attending: false, firstName: f.firstName.value, lastName: f.lastName.value, website: f.website.value };
  const v = validateRsvp(data);
  msg.classList.remove('ok');
  if (!v.ok) { msg.textContent = v.errors.firstName || v.errors.lastName; audio.error(); return; }
  btn.disabled = true; msg.textContent = 'Registrando…';
  const res = await store.submitRsvp({ ...data, elapsedMs: 9999 });
  btn.disabled = false;
  if (res.ok) {
    msg.classList.add('ok');
    const nome = v.data.firstName;
    msg.textContent = res.status === 'exists' ? `${nome}, sua ausência já estava registrada. Sentiremos sua falta!` : `Ausência registrada, ${nome}. Sentiremos sua falta!`;
    f.classList.add('done');
    if (IS_DEMO) msg.textContent += ' (demonstração: salvo só neste navegador)';
    audio.magic(0.05);
  } else {
    msg.textContent = res.message || 'Não foi possível registrar agora.';
    audio.error();
  }
});

/* ------------------------------------------------------------------ */
/* Aceite: formulário em pergaminho                                   */
/* ------------------------------------------------------------------ */
const form = initForm({ audio, onSubmitted: celebrate, onBack: backToHall });

async function accept(ev) {
  if (busy) return; busy = true;
  audio.unlock();
  audio.magic();
  const [bx, by] = center(ev.currentTarget);
  particles.burst(bx, by, { n: 70, speed: 5 });
  audio.steps(5, 0.4);
  const arch = $('#path-light .arch').getBoundingClientRect();
  const hw = $('.hall-world');
  hw.style.transformOrigin = `${arch.left + arch.width / 2}px ${arch.top + arch.height * 0.5}px`;
  anim(hw, [{ transform: 'scale(1)' }, { transform: 'scale(4.2)' }], { duration: 2000, easing: 'cubic-bezier(.55,0,.75,.4)' });
  await wait(1100);
  await veil(1, 900, true);
  clearAnims(S.hall);
  form.reset();
  activate('rsvp');
  audio.setMood('rsvp');
  particles.setTheme('gold');
  $('#success').hidden = true;
  $('.rsvp-scroll-area').hidden = false;
  $('.rsvp-scroll-area').scrollTop = 0;
  veil(0, 900, true);
  await unroll();
  form.opened();
  if (matchMedia('(pointer: fine)').matches) $('#f-first').focus({ preventScroll: true });
  busy = false;
}

async function unroll() {
  const sheet = $('#sheet'), bottom = $('.roller.bottom'), scroll = $('#scroll');
  const h = sheet.offsetHeight;
  audio.paper();
  anim(scroll, [{ opacity: 0, transform: 'translateY(-30px)' }, { opacity: 1, transform: 'none' }], { duration: 500, easing: 'ease-out' });
  anim(bottom, [{ transform: `translateY(${-h + 14}px)` }, { transform: 'none' }], { duration: 1400, delay: 300, easing: 'cubic-bezier(.3,.1,.2,1)' });
  await anim(sheet, [{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 1400, delay: 300, easing: 'cubic-bezier(.3,.1,.2,1)' });
  clearAnims(scroll);
}

async function backToHall() {
  if (busy) return; busy = true;
  audio.steps(3, 0.4);
  await veil(1, 600);
  activate('hall');
  audio.setMood('hall');
  particles.setTheme('ember');
  veil(0, 700);
  hallIntro();
  busy = false;
}

async function celebrate(data) {
  busy = true;
  const sheet = $('#sheet'), bottom = $('.roller.bottom'), scroll = $('#scroll');
  const h = sheet.offsetHeight;
  audio.paper();
  $('.rsvp-scroll-area').scrollTo({ top: 0, behavior: 'smooth' });
  anim(bottom, [{ transform: 'none' }, { transform: `translateY(${-h + 14}px)` }], { duration: 1100, easing: 'cubic-bezier(.6,0,.4,1)' });
  await anim(sheet, [{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 100% 0)' }], { duration: 1100, easing: 'cubic-bezier(.6,0,.4,1)' });
  await anim(scroll, [{ opacity: 1 }, { opacity: 0, transform: 'scale(.8)' }], { duration: 400 });
  $('.rsvp-scroll-area').hidden = true;
  clearAnims(scroll); clearAnims(sheet); clearAnims(bottom);

  // tela de sucesso
  const ok = $('#success');
  $('#success-who').textContent = data.hasCompanion
    ? `${data.firstName} ${data.lastName} e ${data.companionFirstName} ${data.companionLastName} estão na lista de convidados.`
    : `${data.firstName} ${data.lastName} está na lista de convidados.`;
  const details = [['Aniversariante', EVENT.celebrant], ['Data', EVENT.date], ['Horário', EVENT.time], ['Local', EVENT.place]].filter(([, v]) => v);
  const dl = $('#event-details');
  dl.hidden = !details.length;
  dl.replaceChildren(...details.flatMap(([k, v]) => { const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; return [dt, dd]; }));
  ok.hidden = false;
  audio.setMood('confirm');
  const kids = [...ok.children];
  kids.forEach((el) => { el.style.opacity = 0; });
  anim($('.rays'), [{ opacity: 0 }, { opacity: 1 }], { duration: 1500 });
  $('.rays').style.opacity = '';
  anim($('.rolled'), [{ opacity: 0, transform: 'scale(.6) translateY(-40px)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.2,.8,.3,1.2)' });
  $('.rolled').style.opacity = '';
  await wait(650);
  const seal = $('.rolled-seal');
  await anim(seal, [{ opacity: 0, transform: 'translate(-50%,-50%) scale(3.2) rotate(-25deg)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1) rotate(-6deg)' }], { duration: 480, easing: 'cubic-bezier(.5,0,.75,0)' });
  audio.confirm();
  const [sx, sy] = center(seal);
  particles.burst(sx, sy, { n: 160, speed: 7, size: 3 });
  ok.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(-4px,3px)' }, { transform: 'translate(3px,-2px)' }, { transform: 'none' }], { duration: 260 });
  kids.slice(2).forEach((el, i) => {
    el.style.opacity = '';
    anim(el, [{ opacity: 0, transform: 'translateY(16px)', filter: 'blur(6px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }], { duration: 1000, delay: 200 + i * 260, easing: 'ease-out' });
  });
  setTimeout(() => particles.burst(innerWidth * 0.2, innerHeight * 0.3, { n: 60, speed: 5 }), 900);
  setTimeout(() => particles.burst(innerWidth * 0.8, innerHeight * 0.3, { n: 60, speed: 5 }), 1300);
  busy = false;
}

async function restart() {
  if (busy) return; busy = true;
  await veil(1, 800);
  Object.values(S).forEach(clearAnims);
  $('#success').hidden = true;
  $('.rsvp-scroll-area').hidden = false;
  form.reset();
  $('.facade .world').style.transformOrigin = '';
  activate('facade');
  audio.setMood('facade');
  particles.setTheme('stars');
  await veil(0, 1000);
  $$('.facade-copy > *').forEach((el, i) => anim(el, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 900, delay: i * 200, easing: 'ease-out' }));
  busy = false;
}

/* ------------------------------------------------------------------ */
/* Controle de áudio                                                  */
/* ------------------------------------------------------------------ */
function initAudioUI() {
  const ctl = $('#audio-ctl'), btn = $('#audio-btn'), panel = $('#audio-panel');
  const music = $('#opt-music'), vol = $('#opt-vol'), sfx = $('#opt-sfx');
  const sync = (p, started) => {
    music.checked = p.music; sfx.checked = p.sfx; vol.value = p.volume;
    ctl.classList.toggle('muted', !p.music || p.volume === 0);
    ctl.classList.toggle('playing', !!started && p.music && p.volume > 0);
  };
  audio.onChange(sync);
  sync(audio.prefs, false);
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.unlock();
    panel.hidden = !panel.hidden;
    btn.setAttribute('aria-expanded', String(!panel.hidden));
  });
  panel.addEventListener('click', (e) => e.stopPropagation());
  document.addEventListener('click', () => { if (!panel.hidden) { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); btn.focus(); } });
  music.addEventListener('change', () => audio.setMusic(music.checked));
  sfx.addEventListener('change', () => audio.setSfx(sfx.checked));
  vol.addEventListener('input', () => audio.setVolume(+vol.value));

  // A música começa após a primeira interação do visitante (exigência dos navegadores).
  const first = () => { audio.unlock(); ['click', 'touchend', 'keydown'].forEach((t) => removeEventListener(t, first, true)); };
  ['click', 'touchend', 'keydown'].forEach((t) => addEventListener(t, first, true));
}

/* ------------------------------------------------------------------ */
/* Ligações                                                           */
/* ------------------------------------------------------------------ */
// Preenche a carta com os dados do evento (config.js)
$$('[data-event]').forEach((el) => { const v = EVENT[el.dataset.event]; if (v) el.textContent = v; });

$('#btn-seguir').addEventListener('click', enterCastle);
$('#btn-letter-continue').addEventListener('click', letterToHall);
$('#btn-nao').addEventListener('click', decline);
$('#btn-sim').addEventListener('click', accept);
$('#btn-voltar').addEventListener('click', reconsider);
$('#btn-restart').addEventListener('click', restart);
$$('.btn-magic').forEach((b) => b.addEventListener('pointerenter', () => audio.hover()));

initAudioUI();
activate('loader');
boot();

// Atalhos de teste da demonstração: ?cena=salao|calabouco|formulario
if (IS_DEMO) {
  const jump = new URLSearchParams(location.search).get('cena');
  if (jump) {
    window.__jump = jump;
    setTimeout(async () => {
      while (!S.facade.classList.contains('active')) await new Promise((r) => setTimeout(r, 100));
      if (jump === 'carta') { activate('letter'); particles.setTheme('ember'); }
      if (jump === 'salao') { activate('hall'); hallIntro(); particles.setTheme('ember'); }
      if (jump === 'calabouco') { activate('hall'); $('#btn-nao').click(); }
      if (jump === 'formulario') { activate('hall'); $('#btn-sim').click(); }
    }, 50);
  }
}
