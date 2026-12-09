// Regras de validação compartilhadas entre o navegador e a API (Cloudflare Pages Functions).
// Não usa DOM: pode ser importado nos dois lados, garantindo as mesmas regras.

export const LIMITS = Object.freeze({ nameMin: 2, nameMax: 40, ageMin: 0, ageMax: 120 });

const NAME_RE = /^[\p{L}][\p{L}\p{M}'’. -]*$/u;

/** Normaliza espaços e acentos compostos de um nome digitado. */
export function cleanName(value) {
  return String(value ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
}

/** Chave usada para detectar duplicidade: sem acentos, minúscula, só letras e números. */
export function nameKey(first, last) {
  return `${first} ${last}`
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function checkName(value, label) {
  const v = cleanName(value);
  if (!v) return [v, `Escreva ${label} no pergaminho.`];
  if (v.length < LIMITS.nameMin) return [v, `${cap(label)} precisa de pelo menos ${LIMITS.nameMin} letras.`];
  if (v.length > LIMITS.nameMax) return [v, `${cap(label)} pode ter no máximo ${LIMITS.nameMax} caracteres.`];
  if (!NAME_RE.test(v)) return [v, `${cap(label)} deve conter apenas letras (acentos, hífen e apóstrofo são aceitos).`];
  return [v, null];
}

function checkAge(value, label) {
  const raw = String(value ?? '').trim();
  if (raw === '') return [null, `Informe ${label}.`];
  if (!/^\d{1,3}$/.test(raw)) return [null, `${cap(label)} deve ser um número inteiro, sem letras ou vírgulas.`];
  const n = Number(raw);
  if (n < LIMITS.ageMin || n > LIMITS.ageMax) return [null, `${cap(label)} deve estar entre ${LIMITS.ageMin} e ${LIMITS.ageMax} anos.`];
  return [n, null];
}

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

/**
 * Valida uma resposta ao convite.
 * input: { attending: boolean, firstName, lastName, age, hasCompanion: 'sim'|'nao'|boolean,
 *          companionFirstName, companionLastName, companionAge }
 * Recusas exigem apenas nome e sobrenome.
 * Retorna { ok, errors: {campo: mensagem}, data }.
 */
export function validateRsvp(input = {}) {
  const errors = {};
  const attending = input.attending === true || input.attending === 'true' || input.attending === 1;

  const [firstName, e1] = checkName(input.firstName, 'seu nome');
  const [lastName, e2] = checkName(input.lastName, 'seu sobrenome');
  if (e1) errors.firstName = e1;
  if (e2) errors.lastName = e2;

  const data = { attending, firstName, lastName, age: null, hasCompanion: false,
    companionFirstName: null, companionLastName: null, companionAge: null };

  if (attending) {
    const [age, e3] = checkAge(input.age, 'sua idade');
    if (e3) errors.age = e3; else data.age = age;

    const hc = input.hasCompanion;
    if (hc === 'sim' || hc === true) data.hasCompanion = true;
    else if (hc === 'nao' || hc === false) data.hasCompanion = false;
    else errors.hasCompanion = 'Diga se você levará um acompanhante.';

    if (data.hasCompanion) {
      const [cf, e4] = checkName(input.companionFirstName, 'o nome do acompanhante');
      const [cl, e5] = checkName(input.companionLastName, 'o sobrenome do acompanhante');
      const [ca, e6] = checkAge(input.companionAge, 'a idade do acompanhante');
      if (e4) errors.companionFirstName = e4; else data.companionFirstName = cf;
      if (e5) errors.companionLastName = e5; else data.companionLastName = cl;
      if (e6) errors.companionAge = e6; else data.companionAge = ca;
      if (!e1 && !e2 && !e4 && !e5 && nameKey(firstName, lastName) === nameKey(cf, cl)) {
        errors.companionFirstName = 'O acompanhante precisa ser outra pessoa — não vale trazer a si mesmo!';
      }
    }
  }

  return { ok: Object.keys(errors).length === 0, errors, data };
}
