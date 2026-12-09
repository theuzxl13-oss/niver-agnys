// Formulário de confirmação de presença: validação amigável, revisão e envio.
import { validateRsvp } from './validation.js';
import { store } from './store.js';

const FIELDS = ['firstName', 'lastName', 'age', 'hasCompanion', 'companionFirstName', 'companionLastName', 'companionAge'];
const LABELS = { firstName: 'Nome', lastName: 'Sobrenome', age: 'Idade', hasCompanion: 'Acompanhante',
  companionFirstName: 'Nome do acompanhante', companionLastName: 'Sobrenome do acompanhante', companionAge: 'Idade do acompanhante' };

export function initForm({ audio, onSubmitted, onBack }) {
  const form = document.getElementById('rsvp-form');
  const review = document.querySelector('.view-review');
  const companion = document.getElementById('companion');
  const summary = form.querySelector('.form-summary');
  const reviewErr = review.querySelector('.review-error');
  const sealBtn = document.getElementById('btn-seal');
  const touched = new Set();
  let openedAt = Date.now();
  let lastData = null;

  const values = () => {
    const fd = new FormData(form);
    const o = { attending: true };
    for (const k of FIELDS) o[k] = fd.get(k) ?? '';
    o.website = fd.get('website') || '';
    return o;
  };

  function setError(name, msg) {
    const p = document.getElementById(`e-${name}`);
    if (p) p.textContent = msg || '';
    const input = form.elements[name];
    const field = input && (input.closest?.('.field'));
    if (field) field.classList.toggle('invalid', !!msg);
    if (input && input.setAttribute) {
      if (msg) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', `e-${name}`); }
      else input.removeAttribute('aria-invalid');
    }
  }

  function showErrors(errors, only) {
    for (const k of FIELDS) {
      if (only && !only.has(k)) continue;
      setError(k, errors[k]);
    }
  }

  function toggleCompanion(open) {
    companion.classList.toggle('open', open);
    companion.setAttribute('aria-hidden', String(!open));
    companion.querySelectorAll('input').forEach((i) => { i.tabIndex = open ? 0 : -1; });
    if (!open) ['companionFirstName', 'companionLastName', 'companionAge'].forEach((k) => setError(k, ''));
  }
  toggleCompanion(false);

  form.addEventListener('change', (e) => {
    if (e.target.name === 'hasCompanion') {
      const open = e.target.value === 'sim';
      toggleCompanion(open);
      touched.add('hasCompanion');
      setError('hasCompanion', '');
      audio.hover();
      if (open && matchMedia('(pointer: fine)').matches) setTimeout(() => document.getElementById('f-cfirst').focus(), 350);
    }
  });

  // Idade: somente dígitos
  form.querySelectorAll('input[inputmode="numeric"]').forEach((i) => {
    i.addEventListener('input', () => { const v = i.value.replace(/\D/g, '').slice(0, 3); if (v !== i.value) i.value = v; });
  });

  form.addEventListener('focusout', (e) => {
    const n = e.target.name;
    if (!FIELDS.includes(n) || n === 'hasCompanion') return;
    if (!e.target.value && !touched.has(n)) return;
    touched.add(n);
    showErrors(validateRsvp(values()).errors, new Set([n]));
  });
  form.addEventListener('input', (e) => {
    const n = e.target.name;
    if (!touched.has(n)) return;
    const errs = validateRsvp(values()).errors;
    if (!errs[n]) setError(n, '');
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = validateRsvp(values());
    FIELDS.forEach((k) => touched.add(k));
    showErrors(v.errors);
    if (!v.ok) {
      summary.hidden = false;
      const n = Object.keys(v.errors).length;
      summary.textContent = n === 1 ? 'Um detalhe do pergaminho precisa de atenção.' : `${n} detalhes do pergaminho precisam de atenção.`;
      audio.error();
      const first = FIELDS.find((k) => v.errors[k]);
      const el = first === 'hasCompanion' ? form.querySelector('input[name="hasCompanion"]') : form.elements[first];
      el?.focus({ preventScroll: true });
      el?.closest('fieldset, .field')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.getElementById('sheet').animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }], { duration: 320 });
      return;
    }
    summary.hidden = true;
    lastData = v.data;
    renderReview(v.data);
    swap(form, review);
    audio.paper();
  });

  function renderReview(d) {
    const dl = document.getElementById('review-list');
    const rows = [['firstName', d.firstName], ['lastName', d.lastName], ['age', `${d.age} ${d.age === 1 ? 'ano' : 'anos'}`],
      ['hasCompanion', d.hasCompanion ? 'Sim' : 'Não']];
    if (d.hasCompanion) rows.push(['sep'], ['companionFirstName', d.companionFirstName], ['companionLastName', d.companionLastName],
      ['companionAge', `${d.companionAge} ${d.companionAge === 1 ? 'ano' : 'anos'}`]);
    dl.replaceChildren(...rows.flatMap(([k, val]) => {
      if (k === 'sep') { const s = document.createElement('div'); s.className = 'sep'; return [s]; }
      const dt = document.createElement('dt'); dt.textContent = LABELS[k];
      const dd = document.createElement('dd'); dd.textContent = val;
      return [dt, dd];
    }));
    reviewErr.hidden = true;
  }

  function swap(from, to) {
    from.hidden = true; to.hidden = false;
    to.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 450, easing: 'ease-out' });
    document.querySelector('.rsvp-scroll-area').scrollTo({ top: 0, behavior: 'smooth' });
    const h = to.querySelector('h2'); h.tabIndex = -1; h.focus({ preventScroll: true });
  }

  document.getElementById('btn-edit').addEventListener('click', () => { swap(review, form); audio.paper(); });
  document.getElementById('btn-back-hall').addEventListener('click', () => onBack());

  sealBtn.addEventListener('click', async () => {
    if (!lastData || sealBtn.disabled) return;
    sealBtn.disabled = true;
    const label = sealBtn.querySelector('span');
    const old = label.textContent;
    label.textContent = 'Enviando a coruja…';
    audio.magic(0.06);
    const payload = { ...values(), elapsedMs: Date.now() - openedAt };
    const res = await store.submitRsvp(payload);
    sealBtn.disabled = false;
    label.textContent = old;
    if (res.ok) { onSubmitted(lastData, res); return; }
    audio.error();
    if (res.errors) {
      swap(review, form);
      showErrors(res.errors);
      summary.hidden = false;
      summary.textContent = 'Os guardiões do castelo encontraram algo a corrigir.';
      return;
    }
    if (res.field) {
      swap(review, form);
      setError(res.field, res.message);
      summary.hidden = false;
      summary.textContent = res.message;
      return;
    }
    reviewErr.hidden = false;
    reviewErr.textContent = res.message || 'Algo deu errado ao enviar. Tente novamente em instantes.';
  });

  return {
    reset() {
      form.reset(); toggleCompanion(false); touched.clear();
      FIELDS.forEach((k) => setError(k, ''));
      summary.hidden = true; review.hidden = true; form.hidden = false; lastData = null;
    },
    opened() { openedAt = Date.now(); },
  };
}
