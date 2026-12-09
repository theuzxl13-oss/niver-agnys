// Painel do anfitrião. No modo real, toda autorização acontece no servidor (token assinado).
import { store, toCsv } from './store.js';
import { IS_DEMO } from './config.js';
import { crestSVG } from './art.js';

const $ = (s) => document.querySelector(s);
const TOKEN_KEY = 'hogwarts-admin-token';
let token = null;
let status = 'all';
let rows = [];

if (!IS_DEMO) document.documentElement.classList.add('is-live');
document.querySelectorAll('[data-art="crest"]').forEach((el) => { el.innerHTML = crestSVG(); });
try { token = sessionStorage.getItem(TOKEN_KEY); } catch { /* ignore */ }

const fmtDate = (iso) => {
  if (!iso) return '';
  const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
  return isNaN(d) ? iso : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
};
const text = (tag, value, cls) => { const el = document.createElement(tag); el.textContent = value ?? ''; if (cls) el.className = cls; return el; };

async function showPanel() {
  $('#login').hidden = true;
  $('#panel').hidden = false;
  await refresh();
}
function showLogin(msg) {
  token = null;
  try { sessionStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
  $('#panel').hidden = true;
  $('#login').hidden = false;
  $('.login-err').textContent = msg || '';
  $('#pw').focus();
}

$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const pw = $('#pw').value;
  const btn = e.currentTarget.querySelector('button');
  if (!pw) { $('.login-err').textContent = 'Digite a senha.'; return; }
  btn.disabled = true;
  const res = await store.login(pw);
  btn.disabled = false;
  if (!res.ok) { $('.login-err').textContent = res.message || 'Senha incorreta.'; return; }
  token = res.token;
  try { sessionStorage.setItem(TOKEN_KEY, token); } catch { /* ignore */ }
  $('#pw').value = '';
  showPanel();
});

$('#logout').addEventListener('click', () => showLogin());

async function refresh() {
  const [g, s] = await Promise.all([store.guests(token, { q: $('#q').value, status }), store.stats(token)]);
  if (g.code === 'auth' || s.code === 'auth') { showLogin(g.message || s.message); return; }
  if (!g.ok || !s.ok) { $('#empty').hidden = false; $('#empty').textContent = g.message || s.message || 'Não foi possível carregar.'; return; }
  rows = g.guests;
  renderStats(s.stats);
  renderRows(rows);
}

function renderStats(st) {
  const items = [
    ['Pessoas confirmadas', st.total_people, 'convidados + acompanhantes'],
    ['Convidados confirmados', st.confirmed, ''],
    ['Acompanhantes', st.companions, ''],
    ['Recusas', st.declined, ''],
    ['Crianças (até 11 anos)', st.children, 'entre os confirmados'],
  ];
  $('#stats').replaceChildren(...items.map(([label, n, note], i) => {
    const d = document.createElement('div'); d.className = 'stat' + (i === 0 ? ' main' : '');
    d.append(text('span', label, 'lbl'), text('strong', String(n ?? 0)));
    if (note) d.append(text('small', note));
    return d;
  }));
}

function renderRows(list) {
  $('#empty').hidden = list.length > 0;
  $('#empty').textContent = 'Nenhum registro encontrado.';
  $('#rows').replaceChildren(...list.map((r) => {
    const tr = document.createElement('tr');
    const cells = [
      [`${r.first_name} ${r.last_name}`, 'name', 'Convidado'],
      [r.age ?? '—', 'num', 'Idade'],
      [r.attending ? 'Confirmado' : 'Recusou', r.attending ? 'yes' : 'no', 'Presença'],
      [r.has_companion ? `${r.companion_first_name} ${r.companion_last_name}` : '—', '', 'Acompanhante'],
      [r.has_companion ? r.companion_age : '—', 'num', 'Idade acomp.'],
      [fmtDate(r.created_at), 'date', 'Cadastro'],
    ];
    for (const [v, cls, l] of cells) { const td = text('td', String(v), cls); td.dataset.l = l; tr.append(td); }
    return tr;
  }));
}

let qTimer;
$('#q').addEventListener('input', () => { clearTimeout(qTimer); qTimer = setTimeout(refresh, 250); });
document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => {
  status = b.dataset.status;
  document.querySelectorAll('.tabs button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
  refresh();
}));

$('#export').addEventListener('click', async () => {
  const msg = $('.export-msg');
  let csv;
  if (IS_DEMO) {
    const all = await store.guests(token, { status: 'all' });
    csv = toCsv(all.guests);
  } else {
    const res = await store.exportCsv(token);
    if (!res.ok) { msg.textContent = res.message || 'Falha ao exportar.'; return; }
    csv = res.text;
  }
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `convidados-${new Date().toLocaleDateString('pt-BR').replaceAll('/', '-')}.csv`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  msg.textContent = 'Arquivo CSV gerado (separado por ponto e vírgula, abre direto no Excel).';
});

$('#clear-demo')?.addEventListener('click', () => {
  if (!IS_DEMO) return;
  store.clearDemo();
  refresh();
});

if (token) showPanel(); else showLogin();
