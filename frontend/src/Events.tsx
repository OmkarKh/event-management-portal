import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDownWideNarrow,
  ArrowUpWideNarrow,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Images,
  Layers,
  LayoutGrid,
  List,
  Search,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import {
  api,
  categoryOptions,
  client,
  formatDate,
  useCategories,
  type EventItem,
  type EventPage,
} from './api'
import { Dialog, ErrorText, LoadError, Picker } from './components'

const scopes = { explore: 'events', mine: 'events/mine', admin: 'admin/events' }
const statuses = { all: 'All', published: 'Published', waiting: 'Waiting', deleted: 'Deleted' }
type Page = keyof typeof scopes
type Status = keyof typeof statuses

function Details({
  event,
  zone,
  close,
  manage,
  admin,
}: {
  event: EventItem
  zone: string
  close: () => void
  manage: boolean
  admin: boolean
}) {
  const [index, setIndex] = useState(0)
  const [action, setAction] = useState<'delete' | 'restore' | null>(null)
  const [mode, setMode] = useState<'temporary' | 'permanent'>(
    event.status === 'deleted' ? 'permanent' : 'temporary',
  )
  const [error, setError] = useState<unknown>()
  const [busy, setBusy] = useState(false)
  const photo = event.photos[index]
  const deleted = event.status === 'deleted'
  async function confirm() {
    setBusy(true)
    try {
      if (action === 'restore')
        await api('admin/events/' + event.id + '/restore', { method: 'POST' })
      else await api('events/' + event.id + '?confirm=true&mode=' + mode, { method: 'DELETE' })
      void client.invalidateQueries({ queryKey: ['events'] })
      void client.invalidateQueries({ queryKey: ['categories'] })
      close()
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }
  if (action)
    return (
      <Dialog
        title={action === 'restore' ? 'Restore event?' : 'Delete event?'}
        close={() => {
          if (!busy) setAction(null)
        }}
      >
        <div className="field">
          <strong>{event.title}</strong>
          {admin && !deleted && (
            <Picker
              label="Deletion type"
              value={mode}
              onChange={(e) => setMode(e.target.value === 'permanent' ? 'permanent' : 'temporary')}
            >
              <option value="temporary">Move to deleted</option>
              <option value="permanent">Delete permanently</option>
            </Picker>
          )}
          <p>
            {action === 'restore'
              ? 'The original publication schedule will apply.'
              : mode === 'permanent'
                ? 'The event and all its photos will be permanently removed. This cannot be undone.'
                : 'This event will be hidden. An admin can restore it later.'}
          </p>
          <ErrorText error={error} />
          <div className="row actions">
            <button className="btn" disabled={busy} onClick={() => setAction(null)}>
              Cancel
            </button>
            <button
              className={'btn ' + (action === 'restore' ? 'primary' : 'danger')}
              disabled={busy}
              onClick={confirm}
            >
              {busy
                ? 'Saving…'
                : action === 'restore'
                  ? 'Restore'
                  : mode === 'permanent'
                    ? 'Delete permanently'
                    : 'Delete'}
            </button>
          </div>
        </div>
      </Dialog>
    )
  return (
    <Dialog title={event.title} close={close} wide>
      <div className="detail">
        {photo && (
          <div className="gallery">
            <img src={photo.url} alt={event.title + ' photo ' + (index + 1)} />
            {event.photos.length > 1 && (
              <>
                <button
                  className="icon"
                  aria-label="Previous photo"
                  onClick={() => setIndex((index + event.photos.length - 1) % event.photos.length)}
                >
                  <ChevronLeft />
                </button>
                <button
                  className="icon next"
                  aria-label="Next photo"
                  onClick={() => setIndex((index + 1) % event.photos.length)}
                >
                  <ChevronRight />
                </button>
                <span>
                  {index + 1} / {event.photos.length}
                </span>
              </>
            )}
          </div>
        )}
        {photo?.bytes && (
          <small>
            {photo.filename} · {photo.mimeType} · {Math.ceil(photo.bytes / 1024)} KB
          </small>
        )}
        <div className="row">
          <span className="tag">{event.category.name}</span>
          {event.user && (
            <small>
              By {event.user.username} · {event.user.role}
            </small>
          )}
        </div>
        <small>
          {deleted
            ? 'Original publish time'
            : event.status === 'waiting'
              ? 'Scheduled for'
              : 'Published'}{' '}
          {formatDate(event.publishAtLocal, zone)} ({zone})
        </small>
        <p>{event.description}</p>
        {manage && (
          <div className="row actions">
            {deleted && (
              <button className="btn" onClick={() => setAction('restore')}>
                <Undo2 />
                Restore
              </button>
            )}
            <button className="btn remove" onClick={() => setAction('delete')}>
              <Trash2 />
              Delete event
            </button>
          </div>
        )}
      </div>
    </Dialog>
  )
}

function Card({ event, zone, open }: { event: EventItem; zone: string; open: () => void }) {
  return (
    <button className="card" onClick={open}>
      <span className="cover">
        <img src={event.photos[0]?.url} loading="lazy" alt="" />
        {event.photos.length > 1 && (
          <span className="count">
            <Images />
            {event.photos.length}
          </span>
        )}
      </span>
      <span className="info">
        <span className="row">
          <span className="tag">{event.category.name}</span>
          {event.status && (
            <span className={'status ' + event.status}>{statuses[event.status]}</span>
          )}
        </span>
        <strong>{event.title}</strong>
        <span className="description">{event.description}</span>
        <small className="row">
          <CalendarDays />
          {formatDate(event.publishAtLocal, zone)}
        </small>
        {event.user && (
          <small>
            By {event.user.username} · {event.photos.length}{' '}
            {event.photos.length === 1 ? 'photo' : 'photos'}
          </small>
        )}
      </span>
    </button>
  )
}

export function Events({ page, zone, admin }: { page: Page; zone: string; admin: boolean }) {
  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('')
  const [sort, setSort] = useState('newest')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState<Status>('all')
  const [view, setView] = useState(() =>
    localStorage.getItem('layout') === 'list' ? 'list' : 'grid',
  )
  const [selected, setSelected] = useState<EventItem | null>(null)
  const [number, setNumber] = useState(1)
  const categories = useCategories(page === 'explore')
  const options = categoryOptions(categories.data ?? [])
  const filtered = !!(term || category || status !== 'all')
  useEffect(() => {
    const id = setTimeout(() => {
      setTerm(search.trim())
      setNumber(1)
    }, 250)
    return () => clearTimeout(id)
  }, [search])
  const params = new URLSearchParams({ timeZone: zone, page: String(number), limit: '12' })
  if (term) params.set('search', term)
  if (category) params.set('categoryId', category)
  if (sort !== 'newest') params.set('sort', sort)
  if (page === 'admin') params.set('status', status)
  const url = scopes[page] + '?' + params
  const query = useQuery({
    queryKey: ['events', url],
    queryFn: ({ signal }) => api<EventPage>(url, { signal }),
    refetchInterval: 60000,
  })
  const data = query.data
  function clear() {
    setTerm('')
    setSearch('')
    setCategory('')
    setStatus('all')
    setNumber(1)
  }
  function navigate(to: number) {
    setNumber(to)
    window.scrollTo(0, 0)
  }
  return (
    <>
      {page === 'admin' && (
        <div className="row tabs" aria-label="Publication status">
          {(Object.keys(statuses) as Status[]).map((s) => (
            <button
              key={s}
              aria-pressed={s === status}
              onClick={() => {
                setStatus(s)
                setNumber(1)
              }}
            >
              {statuses[s]}
            </button>
          ))}
        </div>
      )}
      <div className="toolbar">
        <div className="search">
          <Search />
          <input
            type="search"
            placeholder="Search events..."
            aria-label="Search events"
            maxLength={150}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button className="icon" aria-label="Clear search" onClick={() => setSearch('')}>
              <X />
            </button>
          )}
        </div>
        <Picker
          label="Filter by category"
          icon={Layers}
          value={category}
          onChange={(e) => {
            setCategory(e.target.value)
            setNumber(1)
          }}
        >
          <option value="">All categories</option>
          {category && !options.some((c) => String(c.id) === category) && (
            <option value={category}>Selected category</option>
          )}
          {options.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Picker>
        <Picker
          label="Sort events"
          icon={sort === 'newest' ? ArrowDownWideNarrow : ArrowUpWideNarrow}
          value={sort}
          onChange={(e) => {
            setSort(e.target.value)
            setNumber(1)
          }}
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </Picker>
        <div className="layout row">
          {(['grid', 'list'] as const).map((v) => (
            <button
              key={v}
              className="icon"
              aria-pressed={v === view}
              aria-label={v === 'grid' ? 'Grid view' : 'List view'}
              onClick={() => {
                setView(v)
                localStorage.setItem('layout', v)
              }}
            >
              {v === 'grid' ? <LayoutGrid /> : <List />}
            </button>
          ))}
        </div>
      </div>
      {query.isPending ? (
        <div className="state">
          <span role="status">Loading events…</span>
        </div>
      ) : !data ? (
        <LoadError
          retry={() => {
            void query.refetch()
            void categories.refetch()
          }}
        />
      ) : !data.items.length ? (
        <div className="state">
          <img className="art" src="/calendar.svg" alt="" />
          <h2>
            {filtered ? 'No matching events' : number > 1 ? 'No more events' : 'No events yet'}
          </h2>
          <p>
            {filtered
              ? 'Try a different search or clear your filters.'
              : number > 1
                ? 'Go back to the first page.'
                : page === 'mine'
                  ? 'Your published and scheduled events will appear here.'
                  : page === 'admin'
                    ? 'Create your first event to get started.'
                    : 'New events will appear here once they’re published.'}
          </p>
          {(filtered || number > 1) && (
            <button className="btn" onClick={clear}>
              {filtered ? 'Clear filters' : 'First page'}
            </button>
          )}
        </div>
      ) : (
        <>
          <div className={'events ' + view}>
            {data.items.map((event) => (
              <Card key={event.id} event={event} zone={zone} open={() => setSelected(event)} />
            ))}
          </div>
          {data.total > data.limit && (
            <div className="pagination row">
              <button
                className="icon"
                disabled={number === 1}
                aria-label="Previous page"
                onClick={() => navigate(number - 1)}
              >
                <ChevronLeft />
              </button>
              Page {number} of {Math.ceil(data.total / data.limit)}
              <button
                className="icon"
                disabled={number * data.limit >= data.total}
                aria-label="Next page"
                onClick={() => navigate(number + 1)}
              >
                <ChevronRight />
              </button>
            </div>
          )}
        </>
      )}
      {selected && (
        <Details
          event={selected}
          zone={zone}
          close={() => setSelected(null)}
          manage={admin || page === 'mine'}
          admin={admin}
        />
      )}
    </>
  )
}
