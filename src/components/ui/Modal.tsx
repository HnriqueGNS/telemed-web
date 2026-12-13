import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Icon } from './Icon'

type Props = {
  open: boolean
  onClose: () => void
  title: string
  sub?: string
  footer?: ReactNode
  largura?: string
  children: ReactNode
}

/**
 * Popup baseado em <dialog> com showModal(): prende o foco e fecha com Esc.
 * Detalhes, filtros, formulários e confirmações sempre abrem aqui, nunca em painel lateral.
 */
export function Modal({ open, onClose, title, sub, footer, largura = '560px', children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const tituloId = useId()
  // close() dispara o evento "close"; quando o próprio app fecha, não pode chamar onClose,
  // senão o estado do pai muda sem a pessoa pedir.
  const programatico = useRef(false)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) {
      programatico.current = true
      d.close()
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby={open ? tituloId : undefined}
      onClose={() => {
        if (programatico.current) {
          programatico.current = false
          return
        }
        onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
      style={{ width: `min(${largura}, calc(100vw - 24px))` }}
      className="max-h-[calc(100dvh-24px)] rounded-2xl p-0 text-slate-800 shadow-2xl backdrop:bg-slate-950/55"
    >
      {open && (
        <>
          <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
            <div>
              <h2 id={tituloId} className="text-lg font-semibold text-slate-900">{title}</h2>
              {sub && <p className="mt-0.5 text-sm text-slate-600">{sub}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="-mr-2 grid h-10 w-10 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-700"
            >
              <Icon name="x-lg" />
            </button>
          </div>
          <div className="px-5 py-5">{children}</div>
          {footer && (
            <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-white px-5 py-4">{footer}</div>
          )}
        </>
      )}
    </dialog>
  )
}
