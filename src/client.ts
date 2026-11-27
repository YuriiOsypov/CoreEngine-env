import type { ConfigSnapshot, EnvTarget, FkEdge } from './types.js'

export class ApiError extends Error {
  readonly status: number
  readonly body: unknown

  constructor(status: number, message: string, body?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
  }
}

async function parseJson(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

function errorMessage(body: unknown, fallback: string): string {
  if (body && typeof body === 'object' && 'error' in body) {
    return String((body as { error: unknown }).error || fallback)
  }
  if (typeof body === 'string' && body.trim()) return body
  return fallback
}

export class SnapshotClient {
  constructor(private readonly target: EnvTarget) {}

  get name(): string {
    return this.target.name
  }

  get baseUrl(): string {
    return this.target.baseUrl
  }

  withToken(token: string): SnapshotClient {
    return new SnapshotClient({ ...this.target, token })
  }

  async login(email: string, password: string): Promise<string> {
    const response = await fetch(`${this.target.baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    const body = await parseJson(response)
    if (!response.ok) {
      throw new ApiError(
        response.status,
        errorMessage(body, `Login failed on ${this.target.name}`),
        body,
      )
    }
    const token =
      body && typeof body === 'object'
        ? String(
            (body as { accessToken?: string; access_token?: string })
              .accessToken ||
              (body as { access_token?: string }).access_token ||
              '',
          )
        : ''
    if (!token) {
      throw new ApiError(500, `Login response missing access token (${this.target.name})`)
    }
    return token
  }

  private headers(json = true): Record<string, string> {
    if (!this.target.token) {
      throw new Error(
        `Missing token for ${this.target.name}. Set PRODUCTION_TOKEN / SANDBOX_TOKEN or login credentials.`,
      )
    }
    return {
      Authorization: `Bearer ${this.target.token}`,
      ...(json ? { 'Content-Type': 'application/json' } : {}),
    }
  }

  async health(): Promise<{ ok: boolean; environment?: string; service?: string }> {
    const response = await fetch(`${this.target.baseUrl}/health`)
    const body = (await parseJson(response)) as {
      ok?: boolean
      environment?: string
      service?: string
    }
    if (!response.ok) {
      throw new ApiError(response.status, `Health check failed on ${this.target.name}`, body)
    }
    return {
      ok: Boolean(body?.ok),
      environment: body?.environment,
      service: body?.service,
    }
  }

  async exportConfig(): Promise<ConfigSnapshot> {
    const response = await fetch(`${this.target.baseUrl}/api/v1/snapshot`, {
      headers: this.headers(false),
    })
    const body = await parseJson(response)
    if (!response.ok) {
      throw new ApiError(
        response.status,
        errorMessage(body, `Export failed on ${this.target.name}`),
        body,
      )
    }
    return body as ConfigSnapshot
  }

  async applyConfig(snapshot: ConfigSnapshot): Promise<{ applied: true }> {
    const response = await fetch(`${this.target.baseUrl}/api/v1/snapshot/apply`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(snapshot),
    })
    const body = await parseJson(response)
    if (!response.ok) {
      throw new ApiError(
        response.status,
        errorMessage(body, `Apply failed on ${this.target.name}`),
        body,
      )
    }
    return body as { applied: true }
  }

  async relations(entity: string): Promise<{
    outgoing: FkEdge[]
    incoming: FkEdge[]
  }> {
    const url = new URL(`${this.target.baseUrl}/api/v1/snapshot/relations`)
    url.searchParams.set('entity', entity)
    const response = await fetch(url, { headers: this.headers(false) })
    const body = await parseJson(response)
    if (!response.ok) {
      throw new ApiError(
        response.status,
        errorMessage(body, `Relations failed on ${this.target.name}`),
        body,
      )
    }
    return body as { outgoing: FkEdge[]; incoming: FkEdge[] }
  }

  async exportRecords(input: {
    entities: string[]
    confirmSensitive?: boolean
  }): Promise<{ order: string[]; records: Record<string, unknown[]> }> {
    const response = await fetch(`${this.target.baseUrl}/api/v1/snapshot/records`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(input),
    })
    const body = await parseJson(response)
    if (!response.ok) {
      throw new ApiError(
        response.status,
        errorMessage(body, `Record export failed on ${this.target.name}`),
        body,
      )
    }
    return body as { order: string[]; records: Record<string, unknown[]> }
  }

  async importRecords(input: {
    entities: string[]
    records: Record<string, unknown[]>
    confirmSensitive?: boolean
  }): Promise<{ imported: number }> {
    const response = await fetch(
      `${this.target.baseUrl}/api/v1/snapshot/records/import`,
      {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify(input),
      },
    )
    const body = await parseJson(response)
    if (!response.ok) {
      throw new ApiError(
        response.status,
        errorMessage(body, `Record import failed on ${this.target.name}`),
        body,
      )
    }
    return body as { imported: number }
  }
}
