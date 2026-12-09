// Configuração do convite. Edite os detalhes do evento aqui.

export const EVENT = {
  // Preencha para que apareçam na tela de confirmação. Campos vazios não são exibidos.
  celebrant: '',   // ex.: 'Agnys'
  date: '',        // ex.: 'Sábado, 14 de março de 2027'
  time: '',        // ex.: '16h'
  place: '',       // ex.: 'Salão Encantado — Rua das Corujas, 42'
};

// Hosts em que o site roda com a API real (Cloudflare Pages + Functions + D1).
// Em qualquer outro lugar (GitHub Pages, arquivo local, prévia) o site usa o MODO DEMONSTRAÇÃO.
const LIVE_HOST_SUFFIXES = ['.pages.dev'];
const LIVE_HOSTS = [/* 'convite.seudominio.com.br' */];

function detectMode() {
  try {
    const forced = new URLSearchParams(location.search).get('modo');
    if (forced === 'demo' || forced === 'live') return forced;
  } catch { /* ignore */ }
  const h = location.hostname;
  if (LIVE_HOSTS.includes(h) || LIVE_HOST_SUFFIXES.some((s) => h.endsWith(s))) return 'live';
  return 'demo';
}

export const MODE = detectMode();
export const IS_DEMO = MODE === 'demo';
export const API_BASE = '/api';
