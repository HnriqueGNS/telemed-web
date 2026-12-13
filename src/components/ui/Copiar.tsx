import { useEffect, useState } from 'react'
import { Btn } from './Btn'
import { Icon } from './Icon'

export function Copiar({ texto, rotulo = 'Copiar' }: { texto: string; rotulo?: string }) {
  const [ok, setOk] = useState(false)
  useEffect(() => {
    if (!ok) return
    const t = setTimeout(() => setOk(false), 2000)
    return () => clearTimeout(t)
  }, [ok])
  return (
    <Btn
      type="button"
      variante="s"
      tamanho="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto)
          setOk(true)
        } catch {
          setOk(false)
        }
      }}
    >
      <Icon name={ok ? 'check-lg' : 'copy'} />
      <span aria-live="polite">{ok ? 'Copiado' : rotulo}</span>
    </Btn>
  )
}
