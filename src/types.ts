export type ConfigSnapshot = {
  kind?: string
  kernelMigrations: string[]
  kernelMigrationId: string | null
  entities: Array<Record<string, unknown>>
  platformEntities: Array<Record<string, unknown>>
  roles: Array<Record<string, unknown>>
  tasks: Array<Record<string, unknown>>
  layouts: Array<Record<string, unknown>>
  navigation: Array<Record<string, unknown>>
  dashboards: Array<Record<string, unknown>>
  panels: Array<Record<string, unknown>>
  reports: Array<Record<string, unknown>>
  docTemplates: Array<Record<string, unknown>>
}

export type EnvName = 'production' | 'sandbox'

export type EnvTarget = {
  name: EnvName
  baseUrl: string
  token: string
}

export type FkEdge = {
  fromEntity: string
  field: string
  toEntity: string
  onDelete: string
  required: boolean
}

export type DiffChange = {
  section: string
  key: string
  kind: 'added' | 'removed' | 'changed'
}

export type DiffReport = {
  kernel: { ok: boolean; message?: string; extra?: string[] }
  changes: DiffChange[]
  counts: {
    added: number
    removed: number
    changed: number
  }
  destructive: DiffChange[]
}
