import { Navigate, Route, Routes } from 'react-router-dom'
import { RotaProtegida } from './auth/RotaProtegida'
import { TelaAcesso } from './telas/acesso/TelaAcesso'
import { TelaConfirmarEmail } from './telas/acesso/TelaConfirmarEmail'
import { TelaConvite } from './telas/acesso/TelaConvite'
import { TelaRedefinirSenha } from './telas/acesso/TelaRedefinirSenha'
import { EmConstrucao } from './telas/comum/EmConstrucao'
import { TelaCadastros } from './telas/cadastros/TelaCadastros'
import { TelaPainel } from './telas/painel/TelaPainel'
import { TelaPedidosTitular } from './telas/privacidade/TelaPedidosTitular'
import { TelaPrivacidade } from './telas/privacidade/TelaPrivacidade'
import { TelaSeguranca } from './telas/seguranca/TelaSeguranca'

export function App() {
  return (
    <Routes>
      <Route path="/acesso" element={<TelaAcesso />} />
      {/* Páginas abertas pelos links dos e-mails: funcionam com ou sem sessão. */}
      <Route path="/confirmar-email" element={<TelaConfirmarEmail />} />
      <Route path="/redefinir-senha" element={<TelaRedefinirSenha />} />
      <Route path="/convite" element={<TelaConvite />} />
      <Route element={<RotaProtegida />}>
        <Route path="/painel" element={<TelaPainel />} />
        <Route
          path="/agenda"
          element={<EmConstrucao titulo="Agenda" sub="Consultas da clínica" texto="A agenda depende da entidade de consultas na API, prevista para a Etapa 4." />}
        />
        <Route path="/cadastros/:aba?" element={<TelaCadastros />} />
        <Route path="/seguranca" element={<TelaSeguranca />} />
        <Route path="/privacidade" element={<TelaPrivacidade />} />
        <Route path="/pedidos-do-titular" element={<TelaPedidosTitular />} />
      </Route>
      <Route path="*" element={<Navigate to="/painel" replace />} />
    </Routes>
  )
}
