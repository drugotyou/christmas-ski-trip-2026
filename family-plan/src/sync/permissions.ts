import type { Doc, Me } from './types'

// Mirror of bozel.can_write in supabase/migrations. Returns null when allowed, otherwise a reason.
// The database is the authority. This copy keeps the interface honest and powers the local test server.
export function canWrite(
  me: Pick<Me, 'id' | 'role'>,
  id: string,
  kind: string,
  data: any,
  existing?: Doc | null,
  bookIsFriendVisible?: (bookId: string) => boolean,
): string | null {
  if (!id || !kind || id.length > 200 || kind.length > 20) return 'bad_id'
  if (id.split(':')[0] !== kind) return 'bad_id'
  if (kind === 'member') return 'server_only'
  if (me.role === 'admin') return null
  if (existing && existing.kind !== kind) return 'kind_mismatch'
  if (me.role === 'family') {
    if (['tick', 'ptick', 'ctick', 'drv', 'bstate'].includes(kind)) return null
    if (kind === 'vote' || kind === 'react') return id.endsWith(':' + me.id) ? null : 'not_yours'
    if (kind === 'status') return id === 'status:' + me.id ? null : 'not_yours'
    if (['cmt', 'msg', 'sugg', 'exp'].includes(kind)) {
      if ((data?.by ?? '') !== me.id) return 'not_yours'
      if (existing && !existing.del && (existing.data?.by ?? '') !== me.id) return 'not_yours'
      return null
    }
    return 'admin_only'
  }
  if (me.role === 'friend') {
    if (kind === 'bstate') return bookIsFriendVisible?.('book:' + id.slice(7)) ? null : 'not_visible'
    return 'read_only'
  }
  return 'denied'
}

export const isAdmin = (me?: Me | null) => me?.role === 'admin'
export const isFamily = (me?: Me | null) => me?.role === 'admin' || me?.role === 'family'
