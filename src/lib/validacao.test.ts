import { describe, expect, it } from 'vitest'
import { guidValido, normalizarRecuperacao, senhaValida } from './validacao'

describe('validacao', () => {
  it('aceita a senha só com todos os requisitos da API', () => {
    expect(senhaValida('Telemed@2026')).toBe(true)
    expect(senhaValida('Tele@2026')).toBe(false) // 9 caracteres
    expect(senhaValida('telemed@2026')).toBe(false) // sem maiúscula
    expect(senhaValida('Telemed2026x')).toBe(false) // sem símbolo
  })

  it('normaliza o código de recuperação para XXXXX-XXXXX', () => {
    expect(normalizarRecuperacao('abcde12345')).toBe('ABCDE-12345')
    expect(normalizarRecuperacao(' abcde-12345 ')).toBe('ABCDE-12345')
    expect(normalizarRecuperacao('ab cde 123 45')).toBe('ABCDE-12345')
  })

  it('só aceita GUID como id de clínica', () => {
    expect(guidValido('11111111-1111-1111-1111-111111111111')).toBe(true)
    expect(guidValido('1; drop table')).toBe(false)
    expect(guidValido(null)).toBe(false)
  })
})
