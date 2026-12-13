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
  cadastrar: (dados: { fullName: string; email: string; password: string; clinicId: string; termsVersion: string }) =>
    api<{ id: string }>('/auth/register', { corpo: dados }),
  sair: () => api<void>('/auth/logout', { corpo: {} }),
  setup2fa: () => api<Setup2fa>('/auth/2fa/setup', { corpo: {} }),
  ativar2fa: (code: string) => api<{ recoveryCodes: string[] }>('/auth/2fa/enable', { corpo: { code } }),
  desativar2fa: (password: string, code: string) => api<void>('/auth/2fa/disable', { corpo: { password, code } }),
}
