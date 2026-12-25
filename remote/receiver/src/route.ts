export type Route =
  | { name: 'home' }
  | { name: 'project'; projectId: string; view: 'sessions' | 'settings' }
  | { name: 'session'; projectId: string; sessionId: string }

export function parseHash(): Route {
  const [root, projectId, view, sessionId] = location.hash.replace(/^#/, '').split('/').filter(Boolean)
  if (root !== 'project' || !projectId) return { name: 'home' }
  if (view === 'session' && sessionId) return { name: 'session', projectId, sessionId }
  return { name: 'project', projectId, view: view === 'settings' ? 'settings' : 'sessions' }
}

export function buildHash(route: Route): string {
  if (route.name === 'home') return ''
  if (route.name === 'session') return `/project/${route.projectId}/session/${route.sessionId}`
  return `/project/${route.projectId}${route.view === 'settings' ? '/settings' : ''}`
}
