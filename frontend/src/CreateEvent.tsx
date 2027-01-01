import { useEffect, useRef, useState, type FormEvent } from 'react'
import { DateTime } from 'luxon'
import { ImagePlus, X } from 'lucide-react'
import { api, useCategories, categoryOptions } from './api'
import { Dialog, ErrorText, Picker } from './components'

function Thumbnail({ file, remove }: { file: File; remove: () => void }) {
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const url = URL.createObjectURL(file)
    image.current!.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  return (
    <div className="thumbnail">
      <img ref={image} alt={file.name} />
      <button type="button" aria-label={'Remove ' + file.name} onClick={remove}>
        <X />
      </button>
    </div>
  )
}

export function CreateEvent({
  close,
  created,
  admin,
  zone,
}: {
  close: () => void
  created: (scheduled: boolean, id: number) => void
  admin: boolean
  zone: string
}) {
  const categories = useCategories()
  const [files, setFiles] = useState<File[]>([])
  const [scheduled, setScheduled] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>()

  function addFiles(list: FileList | null) {
    if (!list?.length) return
    const next = files.concat(Array.from(list))
    if (next.length > 5) return setError('Choose up to five photos.')
    if (
      next.some(
        (f) =>
          !['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size > 5 * 1024 * 1024,
      )
    )
      return setError('Choose JPEG, PNG or WebP images up to 5 MB each.')
    setFiles(next)
    setError(null)
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const body = new FormData(e.currentTarget)
    if (!files.length) return setError('Add at least one photo.')
    for (const file of files) body.append('photos', file)
    if (scheduled) {
      const input = String(body.get('publishAt'))
      const time = DateTime.fromISO(input, { zone })
      if (!time.isValid || time.toFormat("yyyy-MM-dd'T'HH:mm") !== input)
        return setError('This time does not exist in the selected time zone.')
      if (time.getPossibleOffsets().length > 1)
        return setError('This hour occurs twice. Choose another time or use UTC.')
      if (time.toMillis() <= Date.now()) return setError('Choose a future time or publish now.')
      body.set('publishAt', time.toJSDate().toISOString())
    } else body.set('publishAt', new Date().toISOString())
    setError(null)
    setBusy(true)
    try {
      const event = await api<{ id: number }>('events', { method: 'POST', body })
      created(scheduled, event.id)
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      title="Create event"
      wide
      close={() => {
        if (!busy) close()
      }}
    >
      {categories.isPending ? (
        <p>Loading categories…</p>
      ) : categories.isError ? (
        <button className="btn" onClick={() => categories.refetch()}>
          Retry loading categories
        </button>
      ) : !categories.data.length ? (
        <div className="field">
          <p>
            {admin
              ? 'Add a category before creating your first event.'
              : 'An administrator needs to add a category before you can create an event.'}
          </p>
          {admin && (
            <a className="link" href="#categories" onClick={close}>
              Go to categories
            </a>
          )}
        </div>
      ) : (
        <form onSubmit={submit}>
          <label>
            Title
            <input
              name="title"
              required
              pattern=".*\S.*"
              maxLength={150}
              placeholder="Event title"
            />
          </label>
          <label>
            Description
            <textarea
              name="description"
              required
              maxLength={5000}
              rows={3}
              placeholder="What’s this event about?"
            />
          </label>
          <div className="field">
            Category
            <Picker label="Category" name="categoryId" required defaultValue="">
              <option value="" disabled>
                Select a category
              </option>
              {categoryOptions(categories.data).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Picker>
          </div>
          <div className="field">
            Photos
            {!!files.length && (
              <div className="row thumbs">
                {files.map((file, i) => (
                  <Thumbnail
                    key={file.name + i + file.lastModified}
                    file={file}
                    remove={() => setFiles(files.filter((_, n) => n !== i))}
                  />
                ))}
              </div>
            )}
            {files.length < 5 && (
              <label
                className="upload"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  addFiles(e.dataTransfer.files)
                }}
              >
                <ImagePlus /> Add photos
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    addFiles(e.target.files)
                    e.target.value = ''
                  }}
                />
              </label>
            )}
            <small>1–5 photos · JPEG, PNG or WebP · Up to 5 MB each</small>
          </div>
          <div className="field">
            Publish
            <div className="row options">
              {['Now', 'Schedule'].map((label, i) => (
                <button
                  type="button"
                  key={label}
                  aria-pressed={scheduled === !!i}
                  onClick={() => setScheduled(!!i)}
                >
                  {label}
                </button>
              ))}
            </div>
            {scheduled && (
              <label>
                Publish date and time ({zone})
                <input name="publishAt" type="datetime-local" required />
              </label>
            )}
          </div>
          <ErrorText error={error} />
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : scheduled ? 'Schedule event' : 'Publish event'}
          </button>
        </form>
      )}
    </Dialog>
  )
}
