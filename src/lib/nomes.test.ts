import { describe, expect, it } from 'vitest'
import { saudacao } from './datas'
import { iniciais, primeiroNome } from './nomes'

describe('nomes e datas', () => {
  it('mantém o título no primeiro nome', () => {
    expect(primeiroNome('Dra. Ana Souza')).toBe('Dra. Ana')
    expect(primeiroNome('Dr. Carlos Lima')).toBe('Dr. Carlos')
    expect(primeiroNome('Mariana Alves')).toBe('Mariana')
  })
  it('gera iniciais sem o título', () => {
    expect(iniciais('Dra. Ana Souza')).toBe('AS')
    expect(iniciais('joão pedro santos')).toBe('JP')
  })
  it('saúda pelo horário', () => {
    expect(saudacao(new Date(2026, 11, 14, 9, 35))).toBe('Bom dia')
    expect(saudacao(new Date(2026, 11, 14, 14, 0))).toBe('Boa tarde')
    expect(saudacao(new Date(2026, 11, 14, 19, 0))).toBe('Boa noite')
  })
})
