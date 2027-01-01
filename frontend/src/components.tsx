import { useEffect, useRef, type ReactNode, type SelectHTMLAttributes } from 'react'
import { ChevronDown, RotateCw, X, type LucideIcon } from 'lucide-react'

export function Dialog({
  title,
  children,
  close,
  wide = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="dialog-content">
        <div className="row between dialog-top">
          <h2 id="dialog-title">{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Picker({
  label,
  icon: Icon,
  children,
  className = '',
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & {
  label: string
  icon?: LucideIcon
}) {
  return (
    <label className={'picker ' + className}>
      {Icon && <Icon />}
      <select {...props} aria-label={label}>
        {children}
      </select>
      <ChevronDown className="caret" />
    </label>
  )
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null
  return (
    <p className="error" role="alert">
      {error instanceof Error ? error.message : String(error)}
    </p>
  )
}

export function LoadError({ retry }: { retry: () => void }) {
  return (
    <div className="state" role="alert">
      <img className="art" src="/calendar.svg" alt="" />
      <h2>Couldn’t load this page</h2>
      <p>Check your connection and try again.</p>
      <button className="btn" onClick={retry}>
        <RotateCw />
        Try again
      </button>
    </div>
  )
}
