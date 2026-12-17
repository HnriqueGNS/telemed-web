import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { RotaProtegida } from './auth/RotaProtegida'
import { SoEquipe, SoPaciente } from './auth/SoPerfil'
import { TelaAcesso } from './telas/acesso/TelaAcesso'
import { TelaConfirmarEmail } from './telas/acesso/TelaConfirmarEmail'
import { TelaConvite } from './telas/acesso/TelaConvite'
import { TelaRedefinirSenha } from './telas/acesso/TelaRedefinirSenha'
import { TelaAgenda } from './telas/agenda/TelaAgenda'
import { CarregandoBloco } from './telas/cadastros/Blocos'
import { TelaCadastros } from './telas/cadastros/TelaCadastros'
import { TelaPainel } from './telas/painel/TelaPainel'
import { TelaMeusDocumentos } from './telas/paciente/TelaMeusDocumentos'
import { TelaMinhasConsultas } from './telas/paciente/TelaMinhasConsultas'
import { TelaPedidosTitular } from './telas/privacidade/TelaPedidosTitular'
import { TelaPrivacidade } from './telas/privacidade/TelaPrivacidade'
import { TelaProntuario } from './telas/prontuario/TelaProntuario'
import { TelaSeguranca } from './telas/seguranca/TelaSeguranca'
import { TelaValidar } from './telas/validar/TelaValidar'

// A teleconsulta traz o cliente de vídeo (LiveKit, ~500 kB): só carrega quando alguém abre a sala.
const TelaTeleconsulta = lazy(() => import('./telas/teleconsulta/TelaTeleconsulta').then((m) => ({ default: m.TelaTeleconsulta })))

export function App() {
  return (
    <Routes>
      <Route path="/acesso" element={<TelaAcesso />} />
      {/* Páginas abertas pelos links dos e-mails: funcionam com ou sem sessão. */}
      <Route path="/confirmar-email" element={<TelaConfirmarEmail />} />
      <Route path="/redefinir-senha" element={<TelaRedefinirSenha />} />
      <Route path="/convite" element={<TelaConvite />} />
      {/* Verificação pública dos documentos (QR impresso no PDF): sem sessão. */}
      <Route path="/validar/:codigo?" element={<TelaValidar />} />
      <Route element={<RotaProtegida />}>
        <Route path="/painel" element={<TelaPainel />} />
        <Route
          path="/agenda"
          element={
            <SoEquipe>
              <TelaAgenda />
            </SoEquipe>
          }
        />
        <Route
          path="/consultas"
          element={
            <SoPaciente>
              <TelaMinhasConsultas />
            </SoPaciente>
          }
        />
        <Route
          path="/documentos"
          element={
            <SoPaciente>
              <TelaMeusDocumentos />
            </SoPaciente>
          }
        />
        <Route
          path="/cadastros/:aba?"
          element={
            <SoEquipe>
              <TelaCadastros />
            </SoEquipe>
          }
        />
        <Route path="/prontuario/:pacienteId" element={<TelaProntuario />} />
        <Route
          path="/teleconsulta/:id"
          element={
            <Suspense fallback={<CarregandoBloco />}>
              <TelaTeleconsulta />
            </Suspense>
          }
        />
        <Route path="/seguranca" element={<TelaSeguranca />} />
        <Route path="/privacidade" element={<TelaPrivacidade />} />
        <Route path="/pedidos-do-titular" element={<TelaPedidosTitular />} />
      </Route>
      <Route path="*" element={<Navigate to="/painel" replace />} />
    </Routes>
  )
}
