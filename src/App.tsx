import { Navigate, Route, Routes } from 'react-router-dom'
import { RotaProtegida } from './auth/RotaProtegida'
import { TelaAcesso } from './telas/acesso/TelaAcesso'
import { EmConstrucao } from './telas/comum/EmConstrucao'
import { TelaPainel } from './telas/painel/TelaPainel'

export function App() {
  return (
    <Routes>
      <Route path="/acesso" element={<TelaAcesso />} />
      <Route element={<RotaProtegida />}>
        <Route path="/painel" element={<TelaPainel />} />
        <Route
          path="/agenda"
          element={<EmConstrucao titulo="Agenda" sub="Consultas da clínica" texto="A agenda depende da entidade de consultas na API, prevista para a Etapa 4." />}
        />
        <Route
          path="/cadastros/:aba?"
          element={<EmConstrucao titulo="Pacientes e médicos" texto="Os cadastros dependem dos endpoints de pacientes, médicos e clínica, previstos para a Etapa 3." />}
        />
        <Route
          path="/seguranca"
          element={<EmConstrucao titulo="Segurança da conta" sub="Verificação em duas etapas" texto="Ativar e desativar o 2FA por aqui é a próxima tela do front-end." />}
        />
      </Route>
      <Route path="*" element={<Navigate to="/painel" replace />} />
    </Routes>
  )
}
