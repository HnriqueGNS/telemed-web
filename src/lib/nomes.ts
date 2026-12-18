/** "Dra. Ana Souza Lima" -> "Dra. Ana"; "Mariana Alves" -> "Mariana". */
export function primeiroNome(nome: string) {
  const partes = nome.trim().split(/\s+/)
  return /^Dra?\.$/.test(partes[0] ?? '') ? partes.slice(0, 2).join(' ') : (partes[0] ?? '')
}

/** "Dra. Ana Souza" -> "AS". */
export function iniciais(nome: string) {
  return nome
    .replace(/^(Dra?\.)\s*/, '')
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}
