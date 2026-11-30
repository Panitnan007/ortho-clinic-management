import type { Role } from './types'

/**
 * Which roles may open each area of the app (by path prefix). Used by the route guards and by the login page,
 * so "take me back where I was" never lands a newly signed-in user on a page their role can't open.
 * The API enforces the same rules on every endpoint.
 */
export const AREA_ROLES: { prefix: string; roles: Role[] }[] = [
  { prefix: '/treatments', roles: ['ADMIN', 'DENTIST'] },
  { prefix: '/billing', roles: ['ADMIN', 'STAFF'] },
  { prefix: '/notifications', roles: ['ADMIN', 'STAFF'] },
  { prefix: '/users', roles: ['ADMIN'] },
  { prefix: '/audit', roles: ['ADMIN'] },
]

export const rolesFor = (prefix: string) => AREA_ROLES.find((a) => a.prefix === prefix)!.roles

/** true when a user with `role` can open `path` (areas not listed are open to every signed-in user) */
export function canOpen(path: string, role: Role): boolean {
  const area = AREA_ROLES.find((a) => path === a.prefix || path.startsWith(a.prefix + '/') || path.startsWith(a.prefix + '?'))
  return !area || area.roles.includes(role)
}
