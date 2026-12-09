// Arte original gerada em SVG no próprio navegador: nenhum download de imagem.
// Cada função devolve uma string SVG (ou uma URL data: para usar como textura).

export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const f1 = (n) => Math.round(n * 10) / 10;
const svgUrl = (svg) => `url('data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27')}')`;

/* ---------------- Textura de pedra (ladrilho repetível) ---------------- */
export function stoneTile({ seed = 1, hue = 230, sat = 8, light = [14, 22], mortar = '#07070a', w = 320, h = 240, rowH = 40 } = {}) {
  const r = seeded(seed);
  let out = `<rect width="${w}" height="${h}" fill="${mortar}"/>`;
  for (let y = 0; y < h; y += rowH) {
    let x = -Math.floor(r() * 60);
    while (x < w) {
      let bw = 60 + r() * 70;
      if (x + bw > w - 30 && x + bw < w + 30) bw = w - x; // fecha a linha de modo repetível
      const l = light[0] + r() * (light[1] - light[0]);
      const fill = `hsl(${hue + r() * 10 - 5} ${sat}% ${f1(l)}%)`;
      const bx = f1(x + 2), by = y + 2, ww = f1(bw - 4), hh = rowH - 4;
      out += `<rect x="${bx}" y="${by}" width="${ww}" height="${hh}" rx="4" fill="${fill}"/>`;
      out += `<path d="M${bx + 3} ${by + 1.5}h${f1(ww - 6)}" stroke="#fff" stroke-opacity=".07" stroke-width="2"/>`;
      out += `<path d="M${bx + 3} ${by + hh - 1}h${f1(ww - 6)}" stroke="#000" stroke-opacity=".35" stroke-width="2"/>`;
      if (r() < 0.25) out += `<path d="M${f1(bx + ww * r())} ${by + 4}l${f1(r() * 10 - 5)} ${f1(hh * 0.5)}l${f1(r() * 8 - 4)} ${f1(hh * 0.3)}" stroke="#000" stroke-opacity=".35" fill="none"/>`;
      x += bw;
    }
    // repete os blocos que saíram pela borda esquerda no lado direito
  }
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${out}</svg>`);
}

/* ---------------- Ruído para papel / pergaminho ---------------- */
export function noiseUrl(opacity = 0.35, freq = 0.8) {
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="3" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .35  0 0 0 0 .22  0 0 0 0 .1  0 0 0 ${opacity} 0"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>`);
}

/* ---------------- Janela gótica ---------------- */
function gothic(cx, y, w, h) {
  const l = f1(cx - w / 2), r = f1(cx + w / 2);
  return `M${l} ${f1(y + h)}V${f1(y + w * 0.55)}Q${l} ${f1(y)} ${f1(cx)} ${f1(y - w * 0.15)}Q${r} ${f1(y)} ${r} ${f1(y + w * 0.55)}V${f1(y + h)}Z`;
}

/* ---------------- Castelo ---------------- */
export function castleSVG() {
  const r = seeded(7);
  const G = 560; // linha do chão
  let back = '', main = '', lit = '', win = '', winB = '', merlons = '';

  // Torres ao fundo (mais claras e azuladas: perspectiva atmosférica)
  const backTowers = [[70, 34, 360, 80], [150, 40, 300, 100], [250, 30, 280, 90], [470, 36, 230, 95], [840, 34, 250, 90], [960, 40, 300, 100], [1060, 30, 340, 80], [1140, 40, 380, 70]];
  for (const [x, w, top, roof] of backTowers) {
    back += `<rect x="${x - w / 2}" y="${top}" width="${w}" height="${G - top}"/>`;
    back += `<path d="M${x - w / 2 - 5} ${top}L${x} ${top - roof}L${x + w / 2 + 5} ${top}Z"/>`;
    for (let y = top + 30; y < G - 50; y += 48) if (r() < 0.45) winB += `<path d="${gothic(x, y, 7, 13)}"/>`;
  }
  back += `<rect x="40" y="440" width="1120" height="${G - 440}"/>`;

  // Muralhas e salões principais
  const halls = [
    [175, 440, 440, 395], // x0, x1, top, pico do telhado
    [700, 945, 400, 318],
    [330, 545, 470, 430],
    [945, 1120, 455, 415],
  ];
  for (const [x0, x1, top, peak] of halls) {
    main += `<rect x="${x0}" y="${top}" width="${x1 - x0}" height="${G - top}"/>`;
    main += `<path d="M${x0 - 6} ${top}L${x0 + 26} ${peak}H${x1 - 26}L${x1 + 6} ${top}Z"/>`;
    lit += `<path d="M${x0 - 6} ${top}L${x0 + 26} ${peak}H${x0 + 40}L${x0 + 12} ${top}Z" fill="#5d6aa0" opacity=".28"/>`;
    const span = x1 - x0, n = Math.max(3, Math.round(span / 48));
    for (let i = 0; i < n; i++) {
      const cx = x0 + (span / n) * (i + 0.5);
      const big = x0 === 700;
      win += `<path class="fl${(i % 3) + 1}" d="${gothic(cx, top + (big ? 34 : 22), big ? 18 : 11, big ? 70 : 26)}"/>`;
      if (!big && r() < 0.6) win += `<path class="fl${((i + 1) % 3) + 1}" d="${gothic(cx, top + 62, 9, 18)}"/>`;
    }
  }

  // Ameias (merlões) ao longo das muralhas baixas
  for (const [x0, x1, y] of [[440, 520, 470], [680, 700, 470], [1120, 1170, 470], [120, 175, 470]]) {
    main += `<rect x="${x0}" y="${y}" width="${x1 - x0}" height="${G - y}"/>`;
    for (let x = x0; x < x1 - 6; x += 14) merlons += `<rect x="${x}" y="${y - 10}" width="8" height="11"/>`;
  }

  // Torres principais: x, largura, topo, altura do telhado cônico
  const towers = [[120, 42, 330, 105], [218, 34, 300, 120], [300, 48, 270, 95], [420, 40, 250, 125], [530, 44, 300, 110],
    [670, 44, 300, 110], [770, 58, 150, 150], [860, 36, 260, 120], [1000, 46, 300, 110], [1100, 36, 350, 95]];
  for (const [x, w, top, roof] of towers) {
    main += `<rect x="${x - w / 2}" y="${top}" width="${w}" height="${G - top}"/>`;
    // anel de pedra sob o telhado
    main += `<rect x="${x - w / 2 - 4}" y="${top - 6}" width="${w + 8}" height="10"/>`;
    main += `<path d="M${x - w / 2 - 8} ${top - 4}Q${x - w * 0.18} ${top - roof * 0.45} ${x} ${top - roof}Q${x + w * 0.18} ${top - roof * 0.45} ${x + w / 2 + 8} ${top - 4}Z"/>`;
    main += `<path d="M${x} ${top - roof}v-16" stroke="#0b0e1a" stroke-width="2"/>`;
    lit += `<rect x="${x - w / 2}" y="${top}" width="5" height="${G - top}" fill="#6874aa" opacity=".26"/>`;
    lit += `<path d="M${x - w / 2 - 8} ${top - 4}Q${x - w * 0.18} ${top - roof * 0.45} ${x} ${top - roof}L${x - 4} ${top - 4}Z" fill="#6874aa" opacity=".22"/>`;
    for (let y = top + 26; y < G - 40; y += 46) {
      if (r() < 0.62) win += `<path class="fl${1 + Math.floor(r() * 3)}" d="${gothic(x, y, Math.max(7, w * 0.2), 15)}"/>`;
    }
  }

  // Torre do portão (centro, x=600)
  main += `<rect x="548" y="350" width="104" height="${G - 350}"/>`;
  for (let x = 548; x < 652; x += 15) merlons += `<rect x="${x}" y="338" width="9" height="13"/>`;
  lit += `<rect x="548" y="350" width="6" height="${G - 350}" fill="#6874aa" opacity=".26"/>`;
  win += `<path class="fl2" d="${gothic(600, 380, 30, 46)}"/>`;
  // Rosácea
  win += `<circle class="fl1" cx="600" cy="458" r="12"/>`;

  // Penhasco com textura
  let cliff = `M0 ${G + 14}`;
  for (let x = 0; x <= 1200; x += 40) cliff += `L${x} ${f1(G + 4 + r() * 14 + (Math.abs(x - 600) > 520 ? 20 : 0))}`;
  cliff += 'L1200 700L0 700Z';
  let rocks = '';
  for (let i = 0; i < 26; i++) {
    const x = r() * 1200, y = G + 30 + r() * 100;
    rocks += `<path d="M${f1(x)} ${f1(y)}l${f1(8 + r() * 20)} ${f1(-6 - r() * 10)}l${f1(10 + r() * 20)} ${f1(8 + r() * 8)}" />`;
  }

  // Caminho iluminado até o portão
  const road = 'M600 560 C 600 600, 520 610, 540 640 S 640 680, 600 700';
  let lanterns = '';
  for (const [x, y] of [[586, 584], [614, 586], [548, 622], [586, 630], [566, 662], [624, 668]]) {
    lanterns += `<circle cx="${x}" cy="${y}" r="2.4"/>`;
  }

  return `<svg class="castle" viewBox="0 0 1200 700" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
  <defs>
    <linearGradient id="cG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a2038"/><stop offset="1" stop-color="#07080f"/></linearGradient>
    <linearGradient id="bG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#28305a"/><stop offset="1" stop-color="#121733"/></linearGradient>
    <linearGradient id="clG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#121522"/><stop offset="1" stop-color="#030306"/></linearGradient>
    <radialGradient id="gateG" cx=".5" cy=".9" r=".8"><stop offset="0" stop-color="#ffd68a"/><stop offset=".55" stop-color="#d98a2b"/><stop offset="1" stop-color="#4a2209"/></radialGradient>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <g fill="url(#bG)">${back}</g>
  <g fill="#e9b25a" opacity=".55" filter="url(#glow)">${winB}</g>
  <g fill="url(#cG)">${main}${merlons}</g>
  ${lit}
  <g class="windows" fill="#ffd27a" filter="url(#glow)">${win}</g>
  <path id="gate" d="${gothic(600, 500, 46, 60)}" fill="url(#gateG)" filter="url(#glow)"/>
  <path d="${gothic(600, 500, 46, 60)}" fill="none" stroke="#0b0d18" stroke-width="5"/>
  <path d="M600 500v60" stroke="#3a1c07" stroke-width="2"/>
  <path d="${cliff}" fill="url(#clG)"/>
  <g fill="none" stroke="#1f2338" stroke-width="2">${rocks}</g>
  <path d="${road}" fill="none" stroke="#2c2a33" stroke-width="16" stroke-linecap="round"/>
  <path d="${road}" fill="none" stroke="#3d3a45" stroke-width="10" stroke-linecap="round" opacity=".6"/>
  <g class="lanterns" fill="#ffcf73" filter="url(#glow)">${lanterns}</g>
</svg>`;
}

/* ---------------- Montanhas ---------------- */
function ridge(r, w, base, amp, steps) {
  // deslocamento do ponto médio: picos irregulares e naturais
  let pts = [[0, base - amp * (0.3 + r() * 0.5)], [w, base - amp * (0.3 + r() * 0.5)]];
  let rough = amp * 0.9;
  while (pts.length < steps) {
    const next = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      next.push([(x0 + x1) / 2, Math.min(base - 8, Math.max(base - amp * 1.15, (y0 + y1) / 2 + (r() - 0.55) * rough))], pts[i]);
    }
    pts = next; rough *= 0.55;
  }
  return pts;
}
export function mountainsSVG() {
  const r = seeded(11);
  const layers = [
    { base: 330, amp: 240, steps: 60, fill: '#1c2448', snow: true },
    { base: 360, amp: 170, steps: 60, fill: '#121836' },
    { base: 392, amp: 100, steps: 100, fill: '#0a0e22' },
  ];
  let out = '';
  for (const L of layers) {
    const p = ridge(r, 1600, L.base, L.amp, L.steps);
    const d = `M0 400L${p.map(([x, y]) => `${f1(x)} ${f1(y)}`).join('L')}L1600 400Z`;
    out += `<path d="${d}" fill="${L.fill}"/>`;
    if (L.snow) out += `<path d="M${p.map(([x, y]) => `${f1(x)} ${f1(y)}`).join('L')}" fill="none" stroke="#8d9ad0" stroke-opacity=".35" stroke-width="2.5"/>`;
  }
  return `<svg class="mountains" viewBox="0 0 1600 400" preserveAspectRatio="none" aria-hidden="true">${out}</svg>`;
}

/* ---------------- Floresta (silhuetas) ---------------- */
export function forestSVG(seed = 3, flip = false) {
  const r = seeded(seed);
  let trees = '';
  for (let i = 0; i < 26; i++) {
    const x = (i / 26) * 520 + r() * 14;
    const h = 90 + r() * 140 * (1 - i / 34);
    const w = h * (0.3 + r() * 0.08);
    const b = 240;
    let d = '';
    for (let t = 0; t < 4; t++) {
      const ty = b - h + (h * t) / 4.2, tw = w * (0.45 + t * 0.2);
      d += `M${f1(x)} ${f1(ty)}L${f1(x - tw / 2)} ${f1(ty + h / 3)}H${f1(x + tw / 2)}Z`;
    }
    trees += `<path d="${d}"/><rect x="${f1(x - 3)}" y="${f1(b - 20)}" width="6" height="20"/>`;
  }
  return `<svg class="forest${flip ? ' flip' : ''}" viewBox="0 0 520 240" preserveAspectRatio="xMinYMax meet" aria-hidden="true"><g fill="#04050b">${trees}<rect y="232" width="520" height="8"/></g></svg>`;
}

/* ---------------- Brasão original ---------------- */
let crestN = 0;
export function crestSVG(cls = '') {
  const id = `cr${++crestN}`;
  const shield = 'M100 18 C 135 30 160 30 178 24 C 182 92 170 160 100 222 C 30 160 18 92 22 24 C 40 30 65 30 100 18 Z';
  return `<svg class="crest ${cls}" viewBox="0 0 200 240" aria-hidden="true">
  <defs>
    <clipPath id="${id}c"><path d="${shield}"/></clipPath>
    <linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6dc96"/><stop offset=".5" stop-color="#b98a35"/><stop offset="1" stop-color="#6e4f1c"/></linearGradient>
  </defs>
  <g clip-path="url(#${id}c)">
    <rect x="0" y="0" width="100" height="120" fill="#6b1324"/>
    <rect x="100" y="0" width="100" height="120" fill="#123a28"/>
    <rect x="0" y="120" width="100" height="120" fill="#142451"/>
    <rect x="100" y="120" width="100" height="120" fill="#a77d1e"/>
    <path d="M0 0L200 240M200 0L0 240" stroke="#000" stroke-opacity=".18" stroke-width="40"/>
  </g>
  <path d="${shield}" fill="none" stroke="url(#${id}g)" stroke-width="7"/>
  <path d="M100 18V222M22 120H178" stroke="url(#${id}g)" stroke-width="4"/>
  <circle cx="100" cy="120" r="30" fill="#140c08" stroke="url(#${id}g)" stroke-width="4"/>
  <path d="M100 96 L106 114 L124 114 L110 125 L115 143 L100 132 L85 143 L90 125 L76 114 L94 114 Z" fill="url(#${id}g)"/>
  <g fill="url(#${id}g)" opacity=".9">
    <path d="M50 62l6 12 13 2-9 9 2 13-12-6-12 6 2-13-9-9 13-2z" transform="scale(.7) translate(30 30)"/>
    <circle cx="148" cy="70" r="11" fill="none" stroke="url(#${id}g)" stroke-width="3"/><circle cx="153" cy="66" r="9" fill="#123a28"/>
    <path d="M50 160l10-14 10 14-10 14z"/>
    <path d="M148 150c-8 10-8 20 0 26 8-6 8-16 0-26z"/>
  </g>
</svg>`;
}

/* ---------------- Corredor em perspectiva (para as passagens) ---------------- */
function archRing(cx, base, w, h, t) {
  const o = (ww, hh, yb) => {
    const l = cx - ww / 2, r = cx + ww / 2, spring = yb - hh + ww * 0.55;
    return `M${f1(l)} ${f1(yb)}V${f1(spring)}Q${f1(l)} ${f1(yb - hh + ww * 0.1)} ${f1(cx)} ${f1(yb - hh)}Q${f1(r)} ${f1(yb - hh + ww * 0.1)} ${f1(r)} ${f1(spring)}V${f1(yb)}Z`;
  };
  return o(w, h, base) + o(w - t * 2, h - t, base);
}
export function corridorSVG(kind = 'light') {
  const light = kind === 'light';
  const vx = 150, vy = 230;
  let arches = '', floor = '', extra = '';
  const n = 8;
  for (let i = n - 1; i >= 0; i--) {
    const s = Math.pow(0.74, i);
    const w = 260 * s, h = 400 * s, base = vy + (500 - vy) * s, t = 22 * s;
    const lum = light ? 18 + (n - i) * 2 + (i > 4 ? 18 : 0) : 6 + (n - i) * 1.2;
    const col = light ? `hsl(32 30% ${lum}%)` : `hsl(150 10% ${lum}%)`;
    arches += `<path fill-rule="evenodd" d="${archRing(vx, base, w, h, t)}" fill="${col}"/>`;
    if (light && i < 6) {
      // velas nas paredes
      extra += `<circle class="cand" cx="${f1(vx - w / 2 + t * 1.2)}" cy="${f1(base - h * 0.45)}" r="${f1(5 * s + 1)}"/><circle class="cand" cx="${f1(vx + w / 2 - t * 1.2)}" cy="${f1(base - h * 0.45)}" r="${f1(5 * s + 1)}"/>`;
    }
    if (!light && i < 5 && i % 2 === 0) {
      extra += `<circle class="torch-g" cx="${f1(vx - w / 2 + t * 1.3)}" cy="${f1(base - h * 0.5)}" r="${f1(4 * s + 1)}"/>`;
    }
  }
  for (let i = -4; i <= 4; i++) floor += `<path d="M${vx} ${vy}L${vx + i * 70} 500" />`;
  for (let i = 1; i < 8; i++) { const y = vy + (500 - vy) * Math.pow(0.74, 8 - i); floor += `<path d="M0 ${f1(y)}H300"/>`; }
  const endGlow = light
    ? '<radialGradient id="eL" cx=".5" cy=".46" r=".6"><stop offset="0" stop-color="#fff2c4"/><stop offset=".25" stop-color="#f3b54f"/><stop offset=".7" stop-color="#6a3a12"/><stop offset="1" stop-color="#1f1208"/></radialGradient>'
    : '<radialGradient id="eD" cx=".5" cy=".46" r=".6"><stop offset="0" stop-color="#3f7a5a"/><stop offset=".2" stop-color="#14301f"/><stop offset=".6" stop-color="#050a07"/><stop offset="1" stop-color="#010201"/></radialGradient>';
  const webs = light ? '' : `<g stroke="#9fb3a7" stroke-opacity=".28" fill="none" stroke-width=".8">
    <path d="M0 0L70 60M0 0L40 80M0 0L80 25M14 12Q26 16 30 8M25 22Q44 28 52 14M36 32Q58 40 70 22"/>
    <path d="M300 0L235 58M300 0L262 82M300 0L222 26M286 12Q274 16 270 8M275 22Q256 28 248 14M264 32Q242 40 230 22"/></g>`;
  return `<svg class="corridor ${kind}" viewBox="0 0 300 500" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <defs>${endGlow}<filter id="cg${kind}"><feGaussianBlur stdDeviation="2.2"/></filter></defs>
  <rect width="300" height="500" fill="url(#${light ? 'eL' : 'eD'})"/>
  <path d="M0 500L${vx} ${vy}L300 500Z" fill="${light ? '#2b1a0d' : '#050806'}" opacity=".85"/>
  <g stroke="${light ? '#f1c06a' : '#5c7a68'}" stroke-opacity="${light ? 0.18 : 0.12}" fill="none">${floor}</g>
  ${arches}
  <g fill="${light ? '#ffd88a' : '#6dff9e'}" filter="url(#cg${kind})">${extra}</g>
  ${webs}
</svg>`;
}

/* ---------------- Estantes da biblioteca ---------------- */
export function bookshelfSVG() {
  const r = seeded(21);
  const cols = ['#5a1020', '#7a1b2c', '#123a28', '#1d4a33', '#142451', '#22356e', '#4a2c17', '#6b4220', '#8a6a26', '#1b1414', '#2f2032'];
  let books = '', wood = '', gold = '';
  const W = 1400, H = 900, shelfH = 150;
  for (let c = 0; c < 4; c++) {
    const x0 = c * 350 + 18, x1 = x0 + 314;
    wood += `<rect x="${x0 - 18}" y="0" width="18" height="${H}"/>`;
    for (let s = 0; s < 6; s++) {
      const by = 40 + s * shelfH + shelfH - 12;
      wood += `<rect x="${x0 - 18}" y="${by}" width="${x1 - x0 + 36}" height="16"/>`;
      let x = x0 + 4;
      while (x < x1 - 14) {
        const bw = 12 + r() * 16, bh = 90 + r() * 40;
        if (r() < 0.06) { x += 20; continue; }
        const lean = r() < 0.07 ? ` transform="rotate(-8 ${f1(x + bw)} ${by})"` : '';
        books += `<rect x="${f1(x)}" y="${f1(by - bh)}" width="${f1(bw - 1.5)}" height="${f1(bh)}" fill="${cols[Math.floor(r() * cols.length)]}"${lean}/>`;
        if (r() < 0.7) gold += `<rect x="${f1(x + 1)}" y="${f1(by - bh + 12)}" width="${f1(bw - 3.5)}" height="3"/><rect x="${f1(x + 1)}" y="${f1(by - 16)}" width="${f1(bw - 3.5)}" height="2"/>`;
        x += bw;
      }
    }
  }
  return `<svg class="shelves" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <rect width="${W}" height="${H}" fill="#120b06"/>
  <g>${books}</g><g fill="#c9a24a" opacity=".55">${gold}</g><g fill="#2a170b">${wood}</g>
</svg>`;
}

/* ---------------- Personagem (silhueta de bruxo) ---------------- */
export function wizardSVG(pose = 'fall') {
  if (pose === 'sit') {
    return `<svg class="wizard pose-sit" viewBox="0 0 200 160" aria-hidden="true">
    <ellipse cx="100" cy="150" rx="80" ry="8" fill="#000" opacity=".5"/>
    <path d="M60 150 C 55 110 70 80 100 78 C 130 80 140 110 138 150 Z" fill="#1d1622"/>
    <path d="M100 82 C 118 84 130 104 132 150 L 116 150 C 116 120 110 96 100 92 Z" fill="#5a1020" opacity=".8"/>
    <path d="M120 140 L 178 146 L 178 154 L 118 152 Z" fill="#141018"/>
    <circle cx="100" cy="66" r="17" fill="#d9b48f"/>
    <path d="M78 58 L 140 28 L 118 64 Z" fill="#17121c"/>
    <path d="M72 60 Q 100 46 128 58 L 124 64 Q 100 56 76 66 Z" fill="#241b2a"/>
    <path d="M60 120 L 30 140 L 34 146 L 66 132 Z" fill="#1d1622"/>
    <path d="M24 150 L 62 128" stroke="#5b3a1e" stroke-width="3" stroke-linecap="round"/>
    <circle cx="94" cy="66" r="1.8" fill="#2a1a10"/><circle cx="106" cy="66" r="1.8" fill="#2a1a10"/>
    <path d="M95 74 q5 3 10 0" stroke="#2a1a10" fill="none" stroke-width="1.6"/>
  </svg>`;
  }
  return `<svg class="wizard pose-fall" viewBox="0 0 200 260" aria-hidden="true">
    <defs><linearGradient id="rim" x1="0" x2="1"><stop offset="0" stop-color="#8fe0b0" stop-opacity=".55"/><stop offset=".25" stop-color="#8fe0b0" stop-opacity="0"/></linearGradient></defs>
    <g class="arm-l"><path d="M78 92 L 30 40 L 40 32 L 88 84 Z" fill="#1d1622"/><circle cx="34" cy="36" r="8" fill="#d9b48f"/></g>
    <g class="arm-r"><path d="M122 92 L 170 44 L 160 36 L 112 84 Z" fill="#1d1622"/><circle cx="166" cy="40" r="8" fill="#d9b48f"/>
      <path d="M168 38 L 192 12" stroke="#5b3a1e" stroke-width="4" stroke-linecap="round"/><circle cx="193" cy="11" r="3" fill="#bfffd5"/></g>
    <path d="M100 80 C 66 84 50 150 36 220 L 100 200 L 164 220 C 150 150 134 84 100 80 Z" fill="#1d1622"/>
    <path d="M100 80 C 66 84 50 150 36 220 L 100 200 L 164 220 C 150 150 134 84 100 80 Z" fill="url(#rim)"/>
    <path d="M100 96 C 120 110 136 160 150 212 L 100 198 Z" fill="#5a1020" opacity=".75"/>
    <g class="legs"><path d="M84 200 L 70 250 L 82 252 L 96 202 Z" fill="#141018"/><path d="M116 200 L 132 248 L 120 252 L 104 202 Z" fill="#141018"/></g>
    <circle cx="100" cy="64" r="20" fill="#d9b48f"/>
    <circle cx="92" cy="61" r="2.6" fill="#2a1a10"/><circle cx="108" cy="61" r="2.6" fill="#2a1a10"/>
    <path d="M86 54l8 2M114 54l-8 2" stroke="#2a1a10" stroke-width="1.6"/>
    <ellipse cx="100" cy="73" rx="3.2" ry="4.2" fill="#5a2418"/>
    <path d="M74 50 L 112 2 L 126 52 Z" fill="#17121c"/>
    <path d="M70 52 Q 100 40 132 52 L 130 58 Q 100 48 72 60 Z" fill="#241b2a"/>
  </svg>`;
}

/* ---------------- Selo de cera ---------------- */
export function sealSVG(cls = '') {
  let blob = 'M';
  const r = seeded(5);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2, rad = 46 + r() * 6;
    blob += `${f1(60 + Math.cos(a) * rad)} ${f1(60 + Math.sin(a) * rad)}${i < 27 ? 'L' : 'Z'}`;
  }
  return `<svg class="seal ${cls}" viewBox="0 0 120 120" aria-hidden="true">
  <defs><radialGradient id="wax" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#b52a40"/><stop offset=".6" stop-color="#7a1426"/><stop offset="1" stop-color="#430812"/></radialGradient></defs>
  <path d="${blob}" fill="url(#wax)"/>
  <circle cx="60" cy="60" r="33" fill="none" stroke="#3a0610" stroke-width="3" opacity=".7"/>
  <circle cx="60" cy="60" r="33" fill="none" stroke="#e46a7e" stroke-width="1" opacity=".35" transform="translate(-1 -1)"/>
  <path d="M60 38 L66 54 L82 54 L69 64 L74 80 L60 70 L46 80 L51 64 L38 54 L54 54 Z" fill="#4a0a16" stroke="#d65a70" stroke-opacity=".35"/>
</svg>`;
}

/* ---------------- Arco ogival como polígono (clip-path responsivo) ---------------- */
export function archPolygon(springAt = 0.38, steps = 14) {
  // Arco ogival equilátero normalizado: springAt = fração da altura onde as curvas começam.
  const pts = ['0% 100%'];
  const at = (i) => {
    const ang = (i / steps) * (Math.PI / 3);
    return [(1 - Math.cos(ang)) * 100, springAt * 100 * (1 - Math.sin(ang) / Math.sin(Math.PI / 3))];
  };
  for (let i = 0; i <= steps; i++) { const [x, y] = at(i); pts.push(`${f1(x)}% ${f1(y)}%`); }
  for (let i = steps - 1; i >= 0; i--) { const [x, y] = at(i); pts.push(`${f1(100 - x)}% ${f1(y)}%`); }
  pts.push('100% 100%');
  return `polygon(${pts.join(',')})`;
}
