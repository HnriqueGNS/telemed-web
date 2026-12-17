import type { Me, Papel } from '../api/auth'

export const NOME_PAPEL: Record<Papel, string> = {
  Patient: 'Paciente',
  Doctor: 'Médico',
  Reception: 'Recepção',
  Admin: 'Administração',
}

/** Perfis que a API obriga a usar 2FA (SecurityPolicies.TwoFactorRoles). */
export const PAPEIS_COM_2FA: readonly Papel[] = ['Doctor', 'Admin']

export const exige2fa = (me: Me) => me.roles.some((r) => PAPEIS_COM_2FA.includes(r))

/** Logado, mas ainda sem o 2FA que o perfil exige: só pode ficar na tela de configuração. */
export const faltaConfigurar2fa = (me: Me) => exige2fa(me) && !me.twoFactorEnabled

/** Conta só de paciente: vê apenas as telas dele (spec telas-do-paciente). */
export const ehPaciente = (me: Me) => me.roles.length === 1 && me.roles[0] === 'Patient'
