export const emailValido = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim())

/** Espelha as regras do Identity na API: 10+ caracteres, maiúscula, minúscula, número e símbolo. */
export const REGRAS_SENHA = [
  { id: 'len', rotulo: '10 ou mais caracteres', ok: (s: string) => s.length >= 10 },
  { id: 'mai', rotulo: 'Uma letra maiúscula', ok: (s: string) => /[A-Z]/.test(s) },
  { id: 'min', rotulo: 'Uma letra minúscula', ok: (s: string) => /[a-z]/.test(s) },
  { id: 'num', rotulo: 'Um número', ok: (s: string) => /\d/.test(s) },
  { id: 'sim', rotulo: 'Um símbolo (ex.: @ # !)', ok: (s: string) => /[^A-Za-z0-9]/.test(s) },
] as const

export const senhaValida = (s: string) => REGRAS_SENHA.every((r) => r.ok(s))

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const guidValido = (v: string | null): v is string => !!v && GUID.test(v)

/**
 * Códigos de recuperação do Identity têm o formato XXXXX-XXXXX.
 * Aceita a digitação sem hífen, com espaços ou em minúsculas.
 */
export function normalizarRecuperacao(v: string) {
  const s = v.replace(/[\s-]/g, '').toUpperCase()
  return s.length === 10 ? `${s.slice(0, 5)}-${s.slice(5)}` : s
}
