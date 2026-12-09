// Partículas mágicas em um único canvas (poeira dourada, brasas, fumaça e explosões de brilho).
const THEMES = {
  gold: { colors: ['255,214,138', '255,236,180', '241,190,90'], rise: 0.25, count: 1 },
  ember: { colors: ['255,180,90', '255,140,60', '255,220,150'], rise: 0.45, count: 1 },
  dungeon: { colors: ['120,255,170', '160,220,190', '90,200,140'], rise: 0.12, count: 0.7 },
  stars: { colors: ['200,215,255', '255,240,200', '170,190,255'], rise: 0.08, count: 0.6, size: 0.7, halo: 0.05 },
  none: { colors: ['255,255,255'], rise: 0, count: 0 },
};

export class Particles {
  constructor(canvas) {
    this.c = canvas; this.g = canvas.getContext('2d');
    this.dust = []; this.bursts = [];
    this.theme = THEMES.stars;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.resize();
    addEventListener('resize', () => this.resize());
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }
  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.w = innerWidth; this.h = innerHeight; this.dpr = dpr;
    this.c.width = this.w * dpr; this.c.height = this.h * dpr;
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.target = Math.round(Math.min(110, (this.w * this.h) / 14000) * (this.reduced ? 0.3 : 1));
  }
  setTheme(name) { this.theme = THEMES[name] || THEMES.gold; }
  spawn(initial) {
    const T = this.theme, col = T.colors[Math.floor(Math.random() * T.colors.length)];
    return {
      x: Math.random() * this.w, y: initial ? Math.random() * this.h : this.h + 10,
      vx: (Math.random() - 0.5) * 0.25, vy: -(0.1 + Math.random() * 0.4) * (T.rise * 3 + 0.2),
      r: (0.5 + Math.random() * 1.7) * (T.size || 1), life: 0, max: 400 + Math.random() * 500, col, ph: Math.random() * 6.28,
    };
  }
  /** Explosão de brilho em (x, y). */
  burst(x, y, { n = 60, colors = THEMES.gold.colors, speed = 4, gravity = 0.04, size = 2.4 } = {}) {
    if (this.reduced) n = Math.round(n / 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random());
      this.bursts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - speed * 0.3, r: 0.8 + Math.random() * size,
        life: 0, max: 50 + Math.random() * 60, col: colors[i % colors.length], g: gravity });
    }
  }
  loop(t) {
    requestAnimationFrame(this.loop);
    if (document.hidden) return;
    const g = this.g, T = this.theme;
    g.clearRect(0, 0, this.w, this.h);
    const want = Math.round(this.target * T.count);
    while (this.dust.length < want) this.dust.push(this.spawn(this.dust.length < want * 0.8));
    if (this.dust.length > want) this.dust.length = want;
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.dust.length; i++) {
      const p = this.dust[i];
      p.life++; p.x += p.vx + Math.sin(t / 1400 + p.ph) * 0.15; p.y += p.vy;
      const k = Math.min(1, p.life / 60, (p.max - p.life) / 80);
      if (p.life > p.max || p.y < -10) { this.dust[i] = this.spawn(false); continue; }
      const tw = 0.55 + 0.45 * Math.sin(t / 380 + p.ph * 3);
      g.fillStyle = `rgba(${p.col},${0.7 * k * tw})`;
      g.beginPath(); g.arc(p.x, p.y, p.r, 0, 6.283); g.fill();
      if (p.r > 1.4) { g.fillStyle = `rgba(${p.col},${(T.halo ?? 0.1) * k * tw})`; g.beginPath(); g.arc(p.x, p.y, p.r * 4, 0, 6.283); g.fill(); }
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const p = this.bursts[i];
      p.life++; p.vx *= 0.97; p.vy = p.vy * 0.97 + p.g; p.x += p.vx; p.y += p.vy;
      if (p.life > p.max) { this.bursts.splice(i, 1); continue; }
      const k = 1 - p.life / p.max;
      g.fillStyle = `rgba(${p.col},${k})`;
      g.beginPath(); g.arc(p.x, p.y, p.r * (0.5 + k * 0.5), 0, 6.283); g.fill();
      g.fillStyle = `rgba(${p.col},${0.15 * k})`;
      g.beginPath(); g.arc(p.x, p.y, p.r * 4, 0, 6.283); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  }
}
