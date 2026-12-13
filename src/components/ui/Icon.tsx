type Props = { name: string; className?: string; title?: string }

/** Ícone do Bootstrap Icons (fonte do pacote `bootstrap-icons`). */
export function Icon({ name, className = '', title }: Props) {
  return (
    <i
      className={`bi bi-${name} inline-block shrink-0 leading-none ${className}`}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      aria-label={title}
    />
  )
}
