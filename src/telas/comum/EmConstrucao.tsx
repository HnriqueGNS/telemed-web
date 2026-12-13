import { Link, useLocation } from 'react-router-dom'
import { Casco } from '../../components/casco/Casco'
import { Cartao, Vazio } from '../../components/ui'

/** Tela ainda não desenvolvida: mantém a navegação do casco funcionando enquanto as telas chegam uma a uma. */
export function EmConstrucao({ titulo, sub, texto }: { titulo: string; sub?: string; texto: string }) {
  const noPainel = useLocation().pathname === '/painel'
  return (
    <Casco titulo={titulo} sub={sub}>
      <Cartao>
        <Vazio
          icone="cone-striped"
          titulo="Esta tela está em desenvolvimento"
          texto={texto}
          acao={
            !noPainel && (
              <Link to="/painel" className="font-medium text-marca-700 underline-offset-4 hover:underline">
                Voltar ao painel
              </Link>
            )
          }
        />
      </Cartao>
    </Casco>
  )
}
