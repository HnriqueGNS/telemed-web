export const ANO_ATUAL = new Date().getFullYear()

export function saudacao(agora: Date) {
  const h = agora.getHours()
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

/** "Segunda-feira, 14 de dezembro": só a primeira letra maiúscula. */
export function diaPorExtenso(d: Date) {
  const t = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/** "13/12/2026" a partir de uma data ISO da API. */
export function dataCurta(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR')
}

/** Idade em anos completos a partir de AAAA-MM-DD. */
export function idade(nascimento: string, hoje = new Date()) {
  const [a, m, d] = nascimento.split('-').map(Number)
  let anos = hoje.getFullYear() - a
  if (hoje.getMonth() + 1 < m || (hoje.getMonth() + 1 === m && hoje.getDate() < d)) anos--
  return anos
}

/** AAAA-MM-DD (data sem hora, como a API manda o nascimento) para DD/MM/AAAA, sem passar por fuso. */
export function dataIso(iso: string) {
  const [a, m, d] = iso.split('-')
  return `${d}/${m}/${a}`
}
