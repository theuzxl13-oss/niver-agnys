// Camada de dados. No modo demonstração tudo fica SOMENTE no navegador (localStorage).
// No modo real, o navegador conversa apenas com a API (/api) — nunca com o banco diretamente.
import { IS_DEMO, API_BASE } from './config.js';
import { validateRsvp, nameKey } from './validation.js';

const DEMO_KEY = 'hogwarts-demo-registros-v1';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let memory = [];
function readDemo() {
  try { return JSON.parse(localStorage.getItem(DEMO_KEY) || '[]'); } catch { return memory; }
}
function writeDemo(list) {
  memory = list;
  try { localStorage.setItem(DEMO_KEY, JSON.stringify(list)); } catch { /* armazenamento indisponível */ }
}

const MSG = {
  alreadyConfirmed: 'Este nome já está no registro de convidados confirmados. Não é preciso confirmar de novo!',
  isCompanion: 'Este nome já foi registrado como acompanhante de outro convidado.',
  companionTaken: 'O acompanhante informado já consta no registro de convidados.',
  declineConfirmed: 'Seu nome já consta como confirmado. Para cancelar, fale diretamente com o anfitrião.',
  rateLimited: 'Muitas corujas enviadas em pouco tempo. Aguarde alguns minutos e tente novamente.',
  network: 'A coruja se perdeu no caminho. Verifique sua conexão e tente novamente.',
};

/* ---------- Modo demonstração ---------- */
const demo = {
  async submitRsvp(payload) {
    await wait(1100);
    const v = validateRsvp(payload);
    if (!v.ok) return { ok: false, code: 'invalid', errors: v.errors };
    const d = v.data;
    const list = readDemo();
    const key = nameKey(d.firstName, d.lastName);
    const ckey = d.hasCompanion ? nameKey(d.companionFirstName, d.companionLastName) : null;
    const existing = list.find((r) => r.name_key === key);

    if (!d.attending) {
      if (existing?.attending) return { ok: false, code: 'duplicate', message: MSG.declineConfirmed };
      if (existing) return { ok: true, status: 'exists' };
      if (list.some((r) => r.companion_key === key)) return { ok: false, code: 'duplicate', message: MSG.isCompanion };
    } else {
      if (existing?.attending) return { ok: false, code: 'duplicate', field: 'firstName', message: MSG.alreadyConfirmed };
      if (list.some((r) => r.attending && r.companion_key === key)) return { ok: false, code: 'duplicate', field: 'firstName', message: MSG.isCompanion };
      if (ckey && list.some((r) => r.name_key !== key && (r.name_key === ckey || (r.attending && r.companion_key === ckey)))) {
        return { ok: false, code: 'duplicate', field: 'companionFirstName', message: MSG.companionTaken };
      }
    }

    const now = new Date().toISOString();
    const row = {
      id: existing?.id ?? (list.reduce((m, r) => Math.max(m, r.id), 0) + 1),
      first_name: d.firstName, last_name: d.lastName, age: d.age,
      attending: d.attending ? 1 : 0, has_companion: d.hasCompanion ? 1 : 0,
      companion_first_name: d.companionFirstName, companion_last_name: d.companionLastName,
      companion_age: d.companionAge, name_key: key, companion_key: ckey,
      created_at: existing?.created_at ?? now, updated_at: existing ? now : null,
    };
    writeDemo(existing ? list.map((r) => (r.id === row.id ? row : r)) : [...list, row]);
    return { ok: true, status: existing ? 'updated' : 'created' };
  },

  async login(password) {
    await wait(400);
    if (password !== 'hogwarts') return { ok: false, message: 'Senha incorreta.' };
    return { ok: true, token: 'demo' };
  },
  async guests(_token, { q = '', status = 'all' } = {}) {
    const k = nameKey(q, '').trim();
    let list = readDemo();
    if (status === 'confirmed') list = list.filter((r) => r.attending);
    if (status === 'declined') list = list.filter((r) => !r.attending);
    if (status === 'companions') list = list.filter((r) => r.attending && r.has_companion);
    if (k) list = list.filter((r) => r.name_key.includes(k) || (r.companion_key || '').includes(k));
    return { ok: true, guests: list.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)) };
  },
  async stats() {
    const list = readDemo();
    const confirmed = list.filter((r) => r.attending).length;
    const companions = list.filter((r) => r.attending && r.has_companion).length;
    const ages = list.filter((r) => r.attending).flatMap((r) => [r.age, r.has_companion ? r.companion_age : null]).filter((a) => a != null);
    return { ok: true, stats: {
      confirmed, declined: list.filter((r) => !r.attending).length, companions,
      total_people: confirmed + companions,
      children: ages.filter((a) => a < 12).length,
    } };
  },
  clearDemo() { writeDemo([]); },
};

/* ---------- Modo real (Cloudflare) ---------- */
async function api(path, { method = 'GET', body, token } = {}) {
  const headers = { Accept: 'application/json' };
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(API_BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  } catch {
    return { ok: false, code: 'network', message: MSG.network };
  }
  if (path.endsWith('.csv') && res.ok) return { ok: true, text: await res.text() };
  let json = {};
  try { json = await res.json(); } catch { /* resposta vazia */ }
  if (res.status === 429) return { ok: false, code: 'rate', message: json.message || MSG.rateLimited };
  if (res.status === 401) return { ok: false, code: 'auth', message: json.message || 'Sessão expirada. Entre novamente.' };
  return { ok: res.ok && json.ok !== false, ...json };
}

const live = {
  submitRsvp: (payload) => api('/rsvp', { method: 'POST', body: payload }),
  login: (password) => api('/admin/login', { method: 'POST', body: { password } }),
  guests: (token, { q = '', status = 'all' } = {}) =>
    api(`/admin/guests?q=${encodeURIComponent(q)}&status=${encodeURIComponent(status)}`, { token }),
  stats: (token) => api('/admin/stats', { token }),
  exportCsv: (token) => api('/admin/export.csv', { token }),
};

export const store = IS_DEMO ? demo : live;

/** CSV usado pelo modo demonstração (o modo real gera o CSV no servidor). */
export function toCsv(rows) {
  const head = ['ID', 'Nome', 'Sobrenome', 'Idade', 'Presença', 'Acompanhante', 'Nome do acompanhante',
    'Sobrenome do acompanhante', 'Idade do acompanhante', 'Data do cadastro'];
  const esc = (v) => {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // evita injeção de fórmulas em planilhas
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = rows.map((r) => [r.id, r.first_name, r.last_name, r.age ?? '', r.attending ? 'SIM' : 'NÃO',
    r.has_companion ? 'SIM' : 'NÃO', r.companion_first_name, r.companion_last_name, r.companion_age ?? '',
    r.created_at].map(esc).join(';'));
  return '﻿' + [head.join(';'), ...lines].join('\r\n');
}
