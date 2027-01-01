import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, Globe2, LogOut, Plus, X } from 'lucide-react'
import { api, client, deviceZone, type User } from './api'
import { AuthDialog } from './auth'
import { Categories } from './Categories'
import { CreateEvent } from './CreateEvent'
import { Events } from './Events'
import { Picker } from './components'

const zones = [...new Set([deviceZone, 'UTC', ...Intl.supportedValuesOf('timeZone')])]
const pages = {
  explore: 'Explore events',
  mine: 'My events',
  admin: 'Manage events',
  categories: 'Categories',
}
type Page = keyof typeof pages
type Modal = 'login' | 'signup' | 'create' | null
const currentPage = () => window.location.hash.slice(1)

function App() {
  const [route, setRoute] = useState(currentPage)
  const [modal, setModal] = useState<Modal>(null)
  const [creating, setCreating] = useState(false)
  const [notice, setNotice] = useState('')
  const [createdId, setCreatedId] = useState(0)
  const loggingOut = useRef(false)
  const [zone, setZone] = useState(() => {
    const saved = localStorage.getItem('timeZone')
    return saved && zones.includes(saved) ? saved : deviceZone
  })
  const { data: user } = useQuery({
    queryKey: ['session'],
    queryFn: ({ signal }) => api<User | null>('auth/me', { signal }),
    staleTime: Infinity,
  })
  const isAdmin = user?.role === 'admin'
  const page: Page =
    isAdmin && (route === 'admin' || route === 'categories')
      ? route
      : user && route === 'mine'
        ? 'mine'
        : 'explore'

  useEffect(() => {
    function update() {
      setRoute(currentPage())
      setModal(null)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])

  useEffect(() => {
    document.title = pages[page] + ' · Evently'
  }, [page])

  useEffect(() => {
    if (!notice || !user) return
    const timeout = setTimeout(() => setNotice(''), 5000)
    return () => clearTimeout(timeout)
  }, [notice, user])

  function endSession(message: string) {
    client.clear()
    client.setQueryData(['session'], null)
    setModal(null)
    setCreating(false)
    setNotice(message)
    window.location.hash = 'explore'
  }

  useEffect(() => {
    if (!user) return
    const stream = new EventSource('/api/auth/session', { withCredentials: true })
    const ended = () => {
      if (!loggingOut.current) endSession('Your session has ended. Please log in again.')
    }
    window.addEventListener('session-ended', ended)
    stream.addEventListener('logout', (e) => {
      if (loggingOut.current) return
      stream.close()
      endSession(JSON.parse(e.data).message)
    })
    stream.onerror = () => {
      if (!loggingOut.current) void client.invalidateQueries({ queryKey: ['session'] })
    }
    return () => {
      stream.close()
      window.removeEventListener('session-ended', ended)
    }
  }, [user])

  async function logout() {
    if (loggingOut.current) return
    loggingOut.current = true
    try {
      await api('auth/logout', { method: 'POST' })
      endSession('')
    } catch {
      loggingOut.current = false
      setNotice('Could not log out. Please try again.')
      void client.invalidateQueries({ queryKey: ['session'] })
    }
  }

  function startCreate() {
    setNotice('')
    setCreating(true)
    setModal(user ? 'create' : 'login')
  }
  function close() {
    setModal(null)
    setCreating(false)
  }
  function onLogin(account: User) {
    loggingOut.current = false
    client.setQueryData(['session'], account)
    setNotice('')
    setModal(creating ? 'create' : null)
    setCreating(false)
  }
  function onCreate(scheduled: boolean, id: number) {
    close()
    setCreatedId(id)
    void client.invalidateQueries({ queryKey: ['events'] })
    void client.invalidateQueries({ queryKey: ['categories'] })
    window.location.hash = isAdmin ? 'admin' : 'mine'
    setNotice(
      scheduled
        ? 'Event scheduled. It will appear in Explore at the publish time.'
        : 'Event published.',
    )
  }

  const home = (
    <a className="brand" href="#explore" aria-label="Evently home">
      <img src="/favicon.svg" alt="" />
      Evently
    </a>
  )
  return (
    <>
      <header>
        <div className="container header">
          {home}
          {user && (
            <nav>
              <a href="#explore" aria-current={page === 'explore' ? 'page' : undefined}>
                Explore
              </a>
              {isAdmin ? (
                <>
                  <a href="#admin" aria-current={page === 'admin' ? 'page' : undefined}>
                    Manage events
                  </a>
                  <a href="#categories" aria-current={page === 'categories' ? 'page' : undefined}>
                    Categories
                  </a>
                </>
              ) : (
                <a href="#mine" aria-current={page === 'mine' ? 'page' : undefined}>
                  My events
                </a>
              )}
            </nav>
          )}
          <div className="row account">
            <Picker
              label="Time zone"
              className="zone"
              icon={Globe2}
              value={zone}
              onChange={(e) => {
                setZone(e.target.value)
                localStorage.setItem('timeZone', e.target.value)
              }}
            >
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z.replaceAll('_', ' ')}
                </option>
              ))}
            </Picker>
            <span className="divider" />
            {user ? (
              <details
                className="profile"
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false
                }}
              >
                <summary>
                  <span className="avatar">{user.username[0].toUpperCase()}</span>
                  <span className="identity">{user.username}</span>
                  <ChevronDown />
                </summary>
                <div>
                  <small>
                    {user.username} · {user.role}
                  </small>
                  <button onClick={logout}>
                    <LogOut />
                    Log out
                  </button>
                </div>
              </details>
            ) : (
              <>
                <button className="plain" onClick={() => setModal('login')}>
                  Log in
                </button>
                <button className="btn dark" onClick={() => setModal('signup')}>
                  Sign up
                </button>
              </>
            )}
          </div>
        </div>
      </header>
      <main className="container">
        {notice && (
          <div className="notice between row" role="status">
            {notice}
            <button aria-label="Dismiss" className="icon" onClick={() => setNotice('')}>
              <X />
            </button>
          </div>
        )}
        {page === 'categories' ? (
          <Categories />
        ) : (
          <>
            <div className="row between heading">
              <h1>{pages[page]}</h1>
              <button className="btn primary" onClick={startCreate}>
                <Plus />
                Create event
              </button>
            </div>
            <Events
              key={[page, user?.id, createdId].join('-')}
              page={page}
              zone={zone}
              admin={isAdmin}
            />
          </>
        )}
      </main>
      {(modal === 'login' || modal === 'signup') && (
        <AuthDialog signup={modal === 'signup'} close={close} signedIn={onLogin} />
      )}
      {modal === 'create' && user && (
        <CreateEvent zone={zone} admin={isAdmin} close={close} created={onCreate} />
      )}
    </>
  )
}
export default App
