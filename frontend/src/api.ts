import { QueryClient, useQuery } from '@tanstack/react-query'

export interface User {
  id: number
  username: string
  role: 'admin' | 'user'
}

export interface Category {
  id: number
  name: string
  children?: Category[]
}

export interface EventItem {
  id: number
  title: string
  description: string
  category: Category
  photos: { id: number; url: string; filename?: string; bytes?: number; mimeType?: string }[]
  publishAt: string
  publishAtLocal: string
  user?: User
  status?: 'published' | 'waiting' | 'deleted'
}

export interface EventPage {
  items: EventItem[]
  total: number
  page: number
  limit: number
}

export const client = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 15000 } },
})

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch('/api/' + path, { credentials: 'include', ...options })
  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => null)
  if (response.status === 401 && path !== 'auth/login') {
    if (client.getQueryData(['session'])) window.dispatchEvent(new Event('session-ended'))
    if (path === 'auth/me') return null as T
  }
  if (!response.ok || !data) {
    if (response.status === 429) throw new Error('Too many attempts. Please try again in a minute.')
    if (response.status >= 500 || !data)
      throw new Error('Could not reach the event service. Please try again.')
    throw new Error([data.message].flat().join(' ') || 'Something went wrong. Please try again.')
  }
  return data as T
}

export const post = <T>(path: string, data: unknown) =>
  api<T>(path, {
    method: 'POST',
    body: JSON.stringify(data),
    headers: { 'Content-Type': 'application/json' },
  })

export function useCategories(publishedOnly = false) {
  const path = publishedOnly ? 'events/categories' : 'categories'
  return useQuery({
    queryKey: ['categories', path],
    queryFn: ({ signal }) => api<Category[]>(path, { signal }),
    refetchInterval: publishedOnly ? 60000 : false,
  })
}

export function categoryOptions(categories: Category[], prefix = ''): Category[] {
  return categories.flatMap((category) => {
    const name = prefix + category.name
    return [{ id: category.id, name }, ...categoryOptions(category.children ?? [], name + ' / ')]
  })
}

export const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone
export function formatDate(value: string, timeZone: string) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value))
}
