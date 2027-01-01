import { useState, type FormEvent } from 'react'
import { Folder, FolderOpen, Plus } from 'lucide-react'
import { client, categoryOptions, post, useCategories, type Category } from './api'
import { Dialog, ErrorText, LoadError, Picker } from './components'

function Tree({ items, add }: { items: Category[]; add: (id: number) => void }) {
  return (
    <ul className="tree">
      {items.map((item) => (
        <li key={item.id}>
          <div className="row between">
            {item.children?.length ? <FolderOpen /> : <Folder />}
            <span>{item.name}</span>
            <button
              className="icon"
              title="Add subcategory"
              aria-label={'Add subcategory to ' + item.name}
              onClick={() => add(item.id)}
            >
              <Plus />
            </button>
          </div>
          {!!item.children?.length && <Tree items={item.children} add={add} />}
        </li>
      ))}
    </ul>
  )
}

export function Categories() {
  const { data = [], isPending, isError, refetch } = useCategories()
  const [parent, setParent] = useState<number | null>(null)
  const [error, setError] = useState<unknown>()
  const [busy, setBusy] = useState(false)
  function open(id: number) {
    setError(null)
    setParent(id)
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const form = new FormData(e.currentTarget)
    try {
      await post('categories', {
        name: form.get('name'),
        parentId: Number(form.get('parent')) || null,
      })
      await client.invalidateQueries({ queryKey: ['categories'] })
      setParent(null)
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="row between heading">
        <h1>Categories</h1>
        <button className="btn primary" onClick={() => open(0)}>
          <Plus />
          Add category
        </button>
      </div>
      {isError ? (
        <LoadError retry={refetch} />
      ) : isPending ? (
        <p role="status">Loading categories…</p>
      ) : data.length ? (
        <div className="tree-box">
          <Tree items={data} add={open} />
        </div>
      ) : (
        <div className="state">
          <FolderOpen />
          <h2>No categories yet</h2>
          <p>Add a category to start creating events.</p>
        </div>
      )}
      {parent !== null && (
        <Dialog
          title="Add category"
          close={() => {
            if (!busy) setParent(null)
          }}
        >
          <form onSubmit={save}>
            <label>
              Category name
              <input name="name" required maxLength={80} pattern=".*\S.*" />
            </label>
            <div className="field">
              Parent category
              <Picker name="parent" label="Parent category" defaultValue={parent}>
                <option value={0}>None (top level)</option>
                {categoryOptions(data).map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name}
                  </option>
                ))}
              </Picker>
            </div>
            <ErrorText error={error} />
            <button className="btn primary" disabled={busy}>
              {busy ? 'Saving…' : 'Add category'}
            </button>
          </form>
        </Dialog>
      )}
    </>
  )
}
