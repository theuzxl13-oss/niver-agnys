// API do convite — Cloudflare Pages Functions (runtime Cloudflare Workers) + D1.
// O navegador NUNCA acessa o banco: toda leitura/escrita passa por aqui, com validação no servidor.
//
// Variáveis/segredos exigidos (definidos na Cloudflare, nunca no código):
//   DB              -> binding do banco D1
//   ADMIN_PASSWORD  -> senha do painel administrativo
//   SESSION_SECRET  -> segredo longo e aleatório para assinar o token do painel
import { validateRsvp, nameKey } from '../../assets/js/validation.js';

const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
const MAX_BODY = 4096;
const RSVP_LIMIT = { max: 6, windowSec: 600 };   // 6 envios por IP a cada 10 min
const LOGIN_LIMIT = { max: 5, windowSec: 900 };  // 5 tentativas erradas por IP a cada 15 min
const TOKEN_TTL = 8 * 3600;

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
const enc = new TextEncoder();
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', key, enc.encode(data));
}
async function sha256(s) { return b64url(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
function safeEqual(a, b) {
  const x = new Uint8Array(a), y = new Uint8Array(b);
  if (x.length !== y.length) return false;
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

async function ipBucket(request, env, kind) {
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  return `${kind}:${(await sha256(`${env.SESSION_SECRET}|${ip}`)).slice(0, 22)}`;
}
async function overLimit(env, bucket, { max, windowSec }) {
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare('DELETE FROM rate_limits WHERE ts < ?').bind(now - 86400).run();
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM rate_limits WHERE bucket = ? AND ts > ?').bind(bucket, now - windowSec).first();
  return (row?.n ?? 0) >= max;
}
async function hit(env, bucket) {
  await env.DB.prepare('INSERT INTO rate_limits (bucket, ts) VALUES (?, ?)').bind(bucket, Math.floor(Date.now() / 1000)).run();
}

function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return true; // alguns navegadores omitem em same-origin
  return origin === new URL(request.url).origin;
}

async function readJson(request) {
  const type = request.headers.get('Content-Type') || '';
  if (!type.includes('application/json')) return null;
  const text = await request.text();
  if (text.length > MAX_BODY) return null;
  try { return JSON.parse(text); } catch { return null; }
}

/* ---------------- Token do painel ---------------- */
async function makeToken(env) {
  const payload = b64url(enc.encode(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + TOKEN_TTL })));
  return `${payload}.${b64url(await hmac(env.SESSION_SECRET, payload))}`;
}
async function checkToken(request, env) {
  const h = request.headers.get('Authorization') || '';
  const m = /^Bearer ([\w-]+)\.([\w-]+)$/.exec(h);
  if (!m) return false;
  const expected = await hmac(env.SESSION_SECRET, m[1]);
  let sig; try { sig = fromB64url(m[2]); } catch { return false; }
  if (!safeEqual(expected, sig)) return false;
  try { return JSON.parse(new TextDecoder().decode(fromB64url(m[1]))).exp > Date.now() / 1000; } catch { return false; }
}

/* ---------------- Rotas ---------------- */
async function postRsvp(request, env) {
  if (!sameOrigin(request)) return json(403, { ok: false, message: 'Origem não permitida.' });
  const body = await readJson(request);
  if (!body) return json(400, { ok: false, message: 'Requisição inválida.' });

  // Anti-spam: campo isca preenchido ou envio rápido demais
  if (body.website) return json(200, { ok: true, status: 'created' }); // finge sucesso para robôs
  if (body.attending && Number(body.elapsedMs) < 2500) return json(400, { ok: false, message: 'Calma, jovem bruxo! Preencha o pergaminho com atenção e tente novamente.' });

  const bucket = await ipBucket(request, env, 'rsvp');
  if (await overLimit(env, bucket, RSVP_LIMIT)) return json(429, { ok: false, message: 'Muitas corujas enviadas em pouco tempo. Aguarde alguns minutos.' });
  await hit(env, bucket);

  const v = validateRsvp(body);
  if (!v.ok) return json(422, { ok: false, code: 'invalid', errors: v.errors });
  const d = v.data;
  const key = nameKey(d.firstName, d.lastName);
  const ckey = d.hasCompanion ? nameKey(d.companionFirstName, d.companionLastName) : null;
  const existing = await env.DB.prepare('SELECT id, attending FROM guests WHERE name_key = ?').bind(key).first();

  if (!d.attending) {
    if (existing?.attending) return json(409, { ok: false, code: 'duplicate', message: 'Seu nome já consta como confirmado. Para cancelar, fale diretamente com o anfitrião.' });
    if (existing) return json(200, { ok: true, status: 'exists' });
    const asComp = await env.DB.prepare('SELECT 1 FROM guests WHERE companion_key = ? AND attending = 1').bind(key).first();
    if (asComp) return json(409, { ok: false, code: 'duplicate', message: 'Este nome já foi registrado como acompanhante de outro convidado.' });
    await env.DB.prepare('INSERT INTO guests (first_name, last_name, attending, has_companion, name_key) VALUES (?, ?, 0, 0, ?)')
      .bind(d.firstName, d.lastName, key).run();
    return json(201, { ok: true, status: 'created' });
  }

  if (existing?.attending) return json(409, { ok: false, code: 'duplicate', field: 'firstName', message: 'Este nome já está no registro de convidados confirmados. Não é preciso confirmar de novo!' });
  const asComp = await env.DB.prepare('SELECT 1 FROM guests WHERE companion_key = ? AND attending = 1').bind(key).first();
  if (asComp) return json(409, { ok: false, code: 'duplicate', field: 'firstName', message: 'Este nome já foi registrado como acompanhante de outro convidado.' });
  if (ckey) {
    const taken = await env.DB.prepare('SELECT 1 FROM guests WHERE name_key != ? AND (name_key = ? OR (companion_key = ? AND attending = 1))').bind(key, ckey, ckey).first();
    if (taken) return json(409, { ok: false, code: 'duplicate', field: 'companionFirstName', message: 'O acompanhante informado já consta no registro de convidados.' });
  }

  const vals = [d.firstName, d.lastName, d.age, d.hasCompanion ? 1 : 0, d.companionFirstName, d.companionLastName, d.companionAge, ckey];
  if (existing) {
    // quem havia recusado e reconsiderou: atualiza o mesmo registro
    await env.DB.prepare(`UPDATE guests SET first_name=?, last_name=?, age=?, attending=1, has_companion=?, companion_first_name=?,
      companion_last_name=?, companion_age=?, companion_key=?, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?`).bind(...vals, existing.id).run();
    return json(200, { ok: true, status: 'updated' });
  }
  try {
    await env.DB.prepare(`INSERT INTO guests (first_name, last_name, age, attending, has_companion, companion_first_name,
      companion_last_name, companion_age, companion_key, name_key) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`).bind(...vals, key).run();
  } catch (e) {
    if (String(e).includes('UNIQUE')) return json(409, { ok: false, code: 'duplicate', field: 'firstName', message: 'Este nome já está no registro de convidados.' });
    throw e;
  }
  return json(201, { ok: true, status: 'created' });
}

async function postLogin(request, env) {
  if (!sameOrigin(request)) return json(403, { ok: false, message: 'Origem não permitida.' });
  const bucket = await ipBucket(request, env, 'login');
  if (await overLimit(env, bucket, LOGIN_LIMIT)) return json(429, { ok: false, message: 'Muitas tentativas. Aguarde 15 minutos.' });
  const body = await readJson(request);
  const pw = typeof body?.password === 'string' ? body.password : '';
  // compara digests HMAC de tamanho fixo, em tempo constante
  const ok = safeEqual(await hmac(env.SESSION_SECRET, pw), await hmac(env.SESSION_SECRET, env.ADMIN_PASSWORD));
  if (!ok) { await hit(env, bucket); return json(401, { ok: false, message: 'Senha incorreta.' }); }
  return json(200, { ok: true, token: await makeToken(env) });
}

const STATUS_SQL = {
  all: '1=1', confirmed: 'attending = 1', declined: 'attending = 0', companions: 'attending = 1 AND has_companion = 1',
};
async function getGuests(url, env) {
  const where = STATUS_SQL[url.searchParams.get('status')] || STATUS_SQL.all;
  const q = nameKey(url.searchParams.get('q') || '', '').slice(0, 60);
  const stmt = q
    ? env.DB.prepare(`SELECT * FROM guests WHERE ${where} AND (name_key LIKE ?1 OR companion_key LIKE ?1) ORDER BY created_at DESC`).bind(`%${q}%`)
    : env.DB.prepare(`SELECT * FROM guests WHERE ${where} ORDER BY created_at DESC`);
  const { results } = await stmt.all();
  return json(200, { ok: true, guests: results.map(({ name_key, companion_key, ...r }) => r) });
}

async function getStats(env) {
  const s = await env.DB.prepare(`SELECT
      COALESCE(SUM(attending = 1), 0) AS confirmed,
      COALESCE(SUM(attending = 0), 0) AS declined,
      COALESCE(SUM(attending = 1 AND has_companion = 1), 0) AS companions,
      COALESCE(SUM(CASE WHEN attending = 1 THEN 1 + has_companion ELSE 0 END), 0) AS total_people,
      COALESCE(SUM(attending = 1 AND age < 12), 0) + COALESCE(SUM(attending = 1 AND has_companion = 1 AND companion_age < 12), 0) AS children
    FROM guests`).first();
  return json(200, { ok: true, stats: s });
}

async function getCsv(env) {
  const { results } = await env.DB.prepare('SELECT * FROM guests ORDER BY created_at DESC').all();
  const esc = (v) => {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = 'ID;Nome;Sobrenome;Idade;Presença;Acompanhante;Nome do acompanhante;Sobrenome do acompanhante;Idade do acompanhante;Data do cadastro';
  const lines = results.map((r) => [r.id, r.first_name, r.last_name, r.age ?? '', r.attending ? 'SIM' : 'NÃO', r.has_companion ? 'SIM' : 'NÃO',
    r.companion_first_name, r.companion_last_name, r.companion_age ?? '', r.created_at].map(esc).join(';'));
  return new Response('﻿' + [head, ...lines].join('\r\n'), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="convidados.csv"', 'Cache-Control': 'no-store' },
  });
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api/, '').replace(/\/$/, '');
  if (!env.DB || !env.SESSION_SECRET || !env.ADMIN_PASSWORD) return json(500, { ok: false, message: 'Servidor não configurado.' });
  try {
    if (path === '/rsvp' && request.method === 'POST') return await postRsvp(request, env);
    if (path === '/admin/login' && request.method === 'POST') return await postLogin(request, env);
    if (path.startsWith('/admin/')) {
      if (request.method !== 'GET') return json(405, { ok: false, message: 'Método não permitido.' });
      if (!(await checkToken(request, env))) return json(401, { ok: false, message: 'Sessão expirada. Entre novamente.' });
      if (path === '/admin/guests') return await getGuests(url, env);
      if (path === '/admin/stats') return await getStats(env);
      if (path === '/admin/export.csv') return await getCsv(env);
    }
    return json(404, { ok: false, message: 'Rota não encontrada.' });
  } catch (e) {
    console.error(e);
    return json(500, { ok: false, message: 'Erro inesperado no castelo. Tente novamente.' });
  }
}
