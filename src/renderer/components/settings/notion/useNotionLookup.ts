import { useEffect, useState } from 'react'
import type { NotionDatabaseSchema, NotionRelationOption, NotionUser } from '../../../../shared/types'

/** What was fetched, kept so that every row and redraw doesn't fetch it again. */
const cache = new Map<string, Promise<unknown>>()

interface Lookup<T> {
  data: T | null
  error: string | null
}

function useLookup<T>(key: string | null, fetch: () => Promise<T>): Lookup<T> {
  const [state, setState] = useState<Lookup<T>>({ data: null, error: null })
  useEffect(() => {
    if (!key) return
    let stale = false
    const pending = (cache.get(key) as Promise<T> | undefined) ?? fetch()
    cache.set(key, pending)
    pending.then(
      (data) => {
        if (!stale) setState({ data, error: null })
      },
      (err: unknown) => {
        cache.delete(key)
        if (!stale) setState({ data: null, error: err instanceof Error ? err.message : String(err) })
      }
    )
    return () => {
      stale = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return state
}

export const useRelatedSchema = (token: string, databaseId: string) =>
  useLookup<NotionDatabaseSchema>(token && databaseId ? `schema:${token}:${databaseId}` : null, () =>
    window.api.notion.getDatabaseSchema(token, databaseId)
  )

export const useRelatedPages = (token: string, databaseId: string) =>
  useLookup<NotionRelationOption[]>(token && databaseId ? `pages:${token}:${databaseId}` : null, () =>
    window.api.notion.listRelationOptions(token, databaseId)
  )

export const useNotionUsers = (token: string) =>
  useLookup<NotionUser[]>(token ? `users:${token}` : null, () => window.api.notion.listUsers(token))
