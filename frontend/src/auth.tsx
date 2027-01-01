import { useState, type FormEvent } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { post, type User } from './api'
import { Dialog, ErrorText } from './components'

export function AuthDialog({
  signup,
  close,
  signedIn,
}: {
  signup: boolean
  close: () => void
  signedIn: (user: User) => void
}) {
  const [register, setRegister] = useState(signup)
  const [created, setCreated] = useState(false)
  const [show, setShow] = useState(false)
  const [error, setError] = useState<unknown>()
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const body = Object.fromEntries(new FormData(form))
    setBusy(true)
    setError(null)
    setCreated(false)
    try {
      if (register) {
        await post('auth/signup', body)
        setCreated(true)
        setRegister(false)
        setShow(false)
        const password = form.elements.namedItem('password') as HTMLInputElement
        password.value = ''
        password.focus()
      } else signedIn(await post<User>('auth/login', body))
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      title={register ? 'Create account' : 'Log in'}
      close={() => {
        if (!busy) close()
      }}
    >
      <form onSubmit={submit}>
        {created && (
          <p className="success" role="status">
            Account created. Log in to continue.
          </p>
        )}
        <label>
          Username
          <input
            name="username"
            required
            autoComplete="username"
            minLength={3}
            maxLength={40}
            pattern="[A-Za-z0-9_.\-]{3,40}"
            title="Use 3–40 letters, numbers, underscores, hyphens or dots."
          />
        </label>
        <label>
          Password
          <span className="password">
            <input
              name="password"
              type={show ? 'text' : 'password'}
              required
              autoComplete={register ? 'new-password' : 'current-password'}
              minLength={register ? 10 : 1}
              maxLength={128}
            />
            <button
              type="button"
              className="icon"
              aria-label={show ? 'Hide password' : 'Show password'}
              onClick={() => setShow(!show)}
            >
              {show ? <EyeOff /> : <Eye />}
            </button>
          </span>
          {register && <small>Use at least 10 characters.</small>}
        </label>
        <ErrorText error={error} />
        <button className="btn primary" disabled={busy}>
          {busy ? 'Please wait…' : register ? 'Sign up' : 'Log in'}
        </button>
        <p className="switch">
          {register ? 'Already have an account?' : 'New to Evently?'}{' '}
          <button
            type="button"
            disabled={busy}
            className="link"
            onClick={() => {
              setRegister(!register)
              setCreated(false)
              setError(null)
              setShow(false)
            }}
          >
            {register ? 'Log in' : 'Sign up'}
          </button>
        </p>
      </form>
    </Dialog>
  )
}
