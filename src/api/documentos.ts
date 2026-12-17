import { api } from './cliente'

export type TipoDocumento = 'prescription' | 'certificate' | 'exam_request'
export type SituacaoDocumento = 'pending' | 'signed' | 'cancelled'

export type ItemReceita = { medication: string; dosage: string; quantity: string }
export type DadosReceita = { items: ItemReceita[]; notes: string | null }
export type DadosAtestado = {
  kind: 'absence' | 'attendance'
  days: number | null
  startDate: string | null
  cid10: string | null
  cidAuthorized: boolean
  notes: string | null
}
export type DadosExames = { exams: string[]; clinicalIndication: string | null }

export type ConteudoDocumento = {
  type: TipoDocumento
  prescription: DadosReceita | null
  certificate: DadosAtestado | null
  examRequest: DadosExames | null
}

/** Documento da consulta ou do paciente, como o médico vê (spec documentos). */
export type Documento = {
  id: string
  appointmentId: string
  appointmentStartsAt: string
  type: TipoDocumento
  status: SituacaoDocumento
  doctorName: string
  mine: boolean
  createdAt: string
  signedAt: string | null
  cancelledAt: string | null
  cancelReason: string | null
  verificationCode: string | null
  pdfSha256: string | null
  testSignature: boolean
  content: ConteudoDocumento
}

/** Documento na conta do paciente: sem o conteúdo (ele baixa o PDF). */
export type MeuDocumento = {
  id: string
  type: TipoDocumento
  status: Exclude<SituacaoDocumento, 'pending'>
  doctorName: string
  appointmentStartsAt: string
  signedAt: string | null
  cancelledAt: string | null
}

export type Verificacao = {
  type: TipoDocumento
  status: Exclude<SituacaoDocumento, 'pending'>
  signedAt: string
  cancelledAt: string | null
  doctorName: string
  crm: string
  crmState: string
  clinicName: string
  pdfSha256: string
  testSignature: boolean
}

export type InicioAssinatura = { documentId: string; authorizeUrl: string }

export const TIPO_DOCUMENTO: Record<TipoDocumento, { rotulo: string; icone: string }> = {
  prescription: { rotulo: 'Receita', icone: 'capsule' },
  certificate: { rotulo: 'Atestado', icone: 'file-earmark-medical' },
  exam_request: { rotulo: 'Pedido de exames', icone: 'clipboard2-pulse' },
}

export const SITUACAO_DOCUMENTO: Record<SituacaoDocumento, { rotulo: string; tom: 'alerta' | 'ok' | 'perigo'; icone: string }> = {
  pending: { rotulo: 'Aguardando assinatura', tom: 'alerta', icone: 'hourglass-split' },
  signed: { rotulo: 'Assinado', tom: 'ok', icone: 'patch-check' },
  cancelled: { rotulo: 'Cancelado', tom: 'perigo', icone: 'x-octagon' },
}

/** Resumo de uma linha do conteúdo, para as listas. */
export function resumoDocumento(c: ConteudoDocumento) {
  if (c.prescription) {
    const n = c.prescription.items.length
    return `${n} ${n === 1 ? 'medicamento' : 'medicamentos'}: ${c.prescription.items.map((i) => i.medication).join(', ')}`
  }
  if (c.certificate) {
    const a = c.certificate
    return a.kind === 'absence' ? `Afastamento de ${a.days} ${a.days === 1 ? 'dia' : 'dias'}` : 'Comparecimento à consulta'
  }
  if (c.examRequest) {
    const n = c.examRequest.exams.length
    return `${n} ${n === 1 ? 'exame' : 'exames'}: ${c.examRequest.exams.join(', ')}`
  }
  return ''
}

const id = encodeURIComponent

export const chaveDocumentosConsulta = (consulta: string) => ['documentos', 'consulta', consulta] as const
export const chaveDocumentosPaciente = (paciente: string) => ['documentos', 'paciente', paciente] as const
export const CHAVE_MEUS_DOCUMENTOS = ['documentos', 'meus'] as const

export const documentosApi = {
  daConsulta: (consulta: string, signal?: AbortSignal) => api<Documento[]>(`/appointments/${id(consulta)}/documents`, { signal }),
  criar: (consulta: string, corpo: ConteudoDocumento) => api<InicioAssinatura>(`/appointments/${id(consulta)}/documents`, { corpo }),
  assinar: (documento: string) => api<InicioAssinatura>(`/documents/${id(documento)}/sign`, { corpo: {} }),
  descartar: (documento: string) => api<void>(`/documents/${id(documento)}`, { metodo: 'DELETE' }),
  cancelar: (documento: string, reason: string) => api<Documento>(`/documents/${id(documento)}/cancel`, { corpo: { reason } }),
  doPaciente: (paciente: string, signal?: AbortSignal) => api<Documento[]>(`/patients/${id(paciente)}/documents`, { signal }),
  meus: (signal?: AbortSignal) => api<MeuDocumento[]>('/my/documents', { signal }),
  verificar: (codigo: string, signal?: AbortSignal) => api<Verificacao>(`/public/documents/${id(codigo)}`, { signal }),
}

/** Links de download do PDF (mesma origem: o cookie segue sozinho). */
export const pdfDoMedico = (documento: string) => `/api/documents/${id(documento)}/pdf`
export const pdfDoPaciente = (documento: string) => `/api/my/documents/${id(documento)}/pdf`
