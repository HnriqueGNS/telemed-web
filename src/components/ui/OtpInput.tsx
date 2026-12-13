import { useEffect, useRef } from 'react'

type Props = {
  value: string
  onChange: (v: string) => void
  onComplete?: (v: string) => void
  disabled?: boolean
  invalid?: boolean
  autoFocus?: boolean
}

/** Código de 6 dígitos: aceita colar o código inteiro e envia sozinho ao completar. */
export function OtpInput({ value, onChange, onComplete, disabled, invalid, autoFocus = true }: Props) {
  const refs = useRef<(HTMLInputElement | null)[]>([])

  useEffect(() => {
    if (autoFocus) refs.current[0]?.focus()
  }, [autoFocus])

  // Depois de um erro o pai limpa o valor: o foco volta ao primeiro campo.
  useEffect(() => {
    if (value === '' && invalid) refs.current[0]?.focus()
  }, [value, invalid])

  const mudar = (bruto: string, foco?: number) => {
    const v = bruto.replace(/\D/g, '').slice(0, 6)
    onChange(v)
    refs.current[Math.min(foco ?? v.length, 5)]?.focus()
    if (v.length === 6) onComplete?.(v)
  }

  return (
    <div role="group" aria-label="Código de verificação de 6 dígitos" className="flex justify-between gap-2">
      {Array.from({ length: 6 }, (_, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el
          }}
          value={value[i] ?? ''}
          disabled={disabled}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={6}
          aria-label={`Dígito ${i + 1} de 6`}
          aria-invalid={invalid || undefined}
          className="h-14 w-full min-w-0 rounded-lg border border-slate-300 text-center text-2xl font-semibold outline-none focus:border-marca-700 focus:ring-4 focus:ring-marca-700/15 aria-[invalid]:border-rose-500"
          onFocus={(e) => {
            if (i > value.length) refs.current[value.length]?.focus()
            else e.target.select()
          }}
          onChange={(e) => {
            const raw = e.target.value.replace(/\D/g, '')
            if (raw.length > 1) return mudar(value.slice(0, i) + raw)
            if (raw === '') return mudar(value.slice(0, i) + value.slice(i + 1), i)
            mudar(value.slice(0, i) + raw + value.slice(i + 1), i + 1)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !value[i] && i > 0) {
              e.preventDefault()
              mudar(value.slice(0, i - 1), i - 1)
            }
          }}
        />
      ))}
    </div>
  )
}
