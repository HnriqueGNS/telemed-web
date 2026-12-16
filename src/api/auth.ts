import { api } from './cliente'

export type Papel = 'Patient' | 'Doctor' | 'Reception' | 'Admin'

export type Me = {
  id: string
  email: string
  fullName: string
  clinicId: string | null
  roles: Papel[]
  twoFactorEnabled: boolean
}

export type RespostaLogin = { requiresTwoFactor: true } | { requiresTwoFactor: false; requiresTwoFactorSetup: boolean }
export type Setup2fa = { sharedKey: string; otpauthUri: string }

export const authApi = {
  me: () => api<Me>('/auth/me'),
  login: (email: string, password: string) => api<RespostaLogin>('/auth/login', { corpo: { email, password } }),
  login2fa: (code: string) => api<{ ok: true }>('/auth/login-2fa', { corpo: { code } }),
  loginRecuperacao: (recoveryCode: string) => api<{ ok: true }>('/auth/login-2fa-recovery', { corpo: { recoveryCode } }),
  cadastrar: (dados: { fullName: string; email: string; password: string; clinicId: string; cpf: string; birthDate: string; termsVersion: string }) =>
    api<{ id: string }>('/auth/register', { corpo: dados }),
  /** As três chamadas abaixo respondem igual exista a conta ou não. */
  reenviarConfirmacao: (email: string) => api<{ message: string }>('/auth/email/resend', { corpo: { email } }),
  confirmarEmail: (userId: string, token: string) => api<{ ok: true }>('/auth/email/confirm', { corpo: { userId, token } }),
  esqueciSenha: (email: string) => api<{ message: string }>('/auth/password/forgot', { corpo: { email } }),
  redefinirSenha: (userId: string, token: string, newPassword: string) =>
    api<{ ok: true }>('/auth/password/reset', { corpo: { userId, token, newPassword } }),
  /** Convite pessoal da recepção: confere o link e depois cria a senha com o aceite dos termos. */
  conferirConvite: (userId: string, token: string) =>
    api<{ firstName: string; email: string; clinicId: string; kind: 'patient' | 'doctor' | 'admin' }>('/auth/invite/check', { corpo: { userId, token } }),
  /** termsVersion: obrigatória no convite de paciente; médico e admin não enviam. */
  aceitarConvite: (dados: { userId: string; token: string; password: string; termsVersion?: string }) =>
    api<{ ok: true }>('/auth/invite/accept', { corpo: dados }),
  sair: () => api<void>('/auth/logout', { corpo: {} }),
  setup2fa: () => api<Setup2fa>('/auth/2fa/setup', { corpo: {} }),
  ativar2fa: (code: string) => api<{ recoveryCodes: string[] }>('/auth/2fa/enable', { corpo: { code } }),
  desativar2fa: (password: string, code: string) => api<void>('/auth/2fa/disable', { corpo: { password, code } }),
}
