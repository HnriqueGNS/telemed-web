import { describe, expect, it } from 'vitest'
import { cpfValido, formatarCpf, formatarTelefone, guidValido, nascimentoValido, nomeCompleto, normalizarRecuperacao, senhaValida } from './validacao'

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

  it('confere os dígitos do CPF e formata durante a digitação', () => {
    expect(cpfValido('529.982.247-25')).toBe(true)
    expect(cpfValido('52998224725')).toBe(true)
    expect(cpfValido('529.982.247-26')).toBe(false)
    expect(cpfValido('111.111.111-11')).toBe(false)
    expect(cpfValido('5299822472')).toBe(false)
    expect(formatarCpf('5299822')).toBe('529.982.2')
    expect(formatarCpf('52998224725999')).toBe('529.982.247-25')
  })

  it('formata celular e fixo', () => {
    expect(formatarTelefone('11900001234')).toBe('(11) 90000-1234')
    expect(formatarTelefone('1130001234')).toBe('(11) 3000-1234')
    expect(formatarTelefone('11')).toBe('(11')
    expect(formatarTelefone('')).toBe('')
  })

  it('exige nome e sobrenome e nascimento entre 1900 e hoje', () => {
    expect(nomeCompleto('Ana Souza')).toBe(true)
    expect(nomeCompleto('  Ana  ')).toBe(false)
    const hoje = new Date(2026, 11, 15)
    expect(nascimentoValido('2026-12-15', hoje)).toBe(true)
    expect(nascimentoValido('2026-12-16', hoje)).toBe(false)
    expect(nascimentoValido('1899-12-31', hoje)).toBe(false)
    expect(nascimentoValido('', hoje)).toBe(false)
  })
})
