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

export const soDigitos = (v: string) => v.replace(/\D/g, '')

/** 11 dígitos, não repetidos, com os dígitos verificadores corretos (mesma regra da API). */
export function cpfValido(v: string) {
  const d = soDigitos(v)
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false
  const digito = (n: number) => {
    let soma = 0
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i)
    const resto = (soma * 10) % 11
    return resto === 10 ? 0 : resto
  }
  return digito(9) === Number(d[9]) && digito(10) === Number(d[10])
}

/** Máscara de digitação: 000.000.000-00. */
export function formatarCpf(v: string) {
  const d = soDigitos(v).slice(0, 11)
  return d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1-$2')
}

/** Máscara de digitação: (11) 90000-0000 ou (11) 3000-0000. */
export function formatarTelefone(v: string) {
  const d = soDigitos(v).slice(0, 11)
  if (d.length <= 2) return d.length ? `(${d}` : ''
  const meio = d.length > 10 ? 7 : 6
  return `(${d.slice(0, 2)}) ${d.slice(2, meio)}${d.length > meio ? '-' + d.slice(meio) : ''}`
}

/** Nome e sobrenome, como a ficha exige. */
export const nomeCompleto = (v: string) => v.trim().split(/\s+/).filter(Boolean).length >= 2 && v.trim().length >= 3

/** Data AAAA-MM-DD entre 1900 e hoje. */
export function nascimentoValido(v: string, hoje = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || v < '1900-01-01') return false
  const d = new Date(`${v}T00:00:00`)
  return !Number.isNaN(d.getTime()) && v <= hojeIso(hoje)
}

export const hojeIso = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** 14 dígitos, não repetidos, com os dígitos verificadores corretos (mesma regra da API). */
export function cnpjValido(v: string) {
  const d = soDigitos(v)
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false
  const digito = (pesos: number[]) => {
    const soma = pesos.reduce((s, p, i) => s + Number(d[i]) * p, 0)
    const resto = soma % 11
    return resto < 2 ? 0 : 11 - resto
  }
  return digito([5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(d[12]) && digito([6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(d[13])
}

/** Máscara de digitação: 00.000.000/0000-00. */
export function formatarCnpj(v: string) {
  const d = soDigitos(v).slice(0, 14)
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2')
}
