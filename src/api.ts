export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, options)
  const payload = await response.json().catch(() => null)
  if (!response.ok || !payload) {
    throw new Error(typeof payload?.error === 'string' ? payload.error : 'The press could not be reached. Please try again.')
  }
  return payload as T
}

export function postJson(body: unknown): RequestInit {
  return { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
}
