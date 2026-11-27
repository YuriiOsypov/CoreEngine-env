import { compareKernelMigrations } from './kernel.js'
import type { ConfigSnapshot, DiffChange, DiffReport } from './types.js'

function str(value: unknown): string {
  return value == null ? '' : String(value).trim()
}

function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item
    const sorted: Record<string, unknown> = {}
    for (const key of Object.keys(item as Record<string, unknown>).sort()) {
      sorted[key] = (item as Record<string, unknown>)[key]
    }
    return sorted
  })
}

function layoutKey(row: Record<string, unknown>): string {
  const payload =
    row.payload && typeof row.payload === 'object'
      ? (row.payload as Record<string, unknown>)
      : {}
  const meta =
    payload.__meta && typeof payload.__meta === 'object'
      ? (payload.__meta as Record<string, unknown>)
      : {}
  const name = str(payload.name) || str(meta.name) || str(row.settingId)
  return [
    str(row.entityApiName),
    str(row.groupKey),
    str(row.subGroup),
    str(row.roleId) || str(meta.role),
    name,
  ].join('|')
}

function mapByKey(
  rows: Array<Record<string, unknown>>,
  keyOf: (row: Record<string, unknown>) => string,
): Map<string, Record<string, unknown>> {
  const map = new Map<string, Record<string, unknown>>()
  for (const row of rows) {
    const key = keyOf(row)
    if (!key) continue
    map.set(key, row)
  }
  return map
}

function diffMaps(
  section: string,
  left: Map<string, Record<string, unknown>>,
  right: Map<string, Record<string, unknown>>,
  changes: DiffChange[],
): void {
  for (const [key, row] of right) {
    if (!left.has(key)) {
      changes.push({ section, key, kind: 'added' })
      continue
    }
    if (stableJson(left.get(key)) !== stableJson(row)) {
      changes.push({ section, key, kind: 'changed' })
    }
  }
  for (const key of left.keys()) {
    if (!right.has(key)) {
      changes.push({ section, key, kind: 'removed' })
    }
  }
}

function entityKey(row: Record<string, unknown>): string {
  return str(row.apiName).toLowerCase()
}

function roleKey(row: Record<string, unknown>): string {
  return str(row.name).toLowerCase()
}

function taskKey(row: Record<string, unknown>): string {
  return str(row.key)
}

function navKey(row: Record<string, unknown>): string {
  return [str(row.name), str(row.roleId)].join('|')
}

function dashboardKey(row: Record<string, unknown>): string {
  return str(row.name)
}

function panelKey(row: Record<string, unknown>): string {
  return [str(row.dashboard), str(row.name), str(row.type)].join('|')
}

function templateKey(row: Record<string, unknown>): string {
  return [str(row.collection), str(row.name)].join('|')
}

function isDestructive(change: DiffChange): boolean {
  if (change.kind === 'removed') return true
  if (change.section === 'entities' && change.kind === 'changed') return true
  if (change.section === 'roles' && change.kind === 'changed') return true
  return false
}

/** Diff sandbox (source of promote) against production (target). */
export function diffSnapshots(
  sandbox: ConfigSnapshot,
  production: ConfigSnapshot,
): DiffReport {
  const kernel = compareKernelMigrations(
    sandbox.kernelMigrations ?? [],
    production.kernelMigrations ?? [],
  )
  const changes: DiffChange[] = []
  diffMaps(
    'entities',
    mapByKey(production.entities ?? [], entityKey),
    mapByKey(sandbox.entities ?? [], entityKey),
    changes,
  )
  diffMaps(
    'platformEntities',
    mapByKey(production.platformEntities ?? [], entityKey),
    mapByKey(sandbox.platformEntities ?? [], entityKey),
    changes,
  )
  diffMaps(
    'roles',
    mapByKey(production.roles ?? [], roleKey),
    mapByKey(sandbox.roles ?? [], roleKey),
    changes,
  )
  diffMaps(
    'tasks',
    mapByKey(production.tasks ?? [], taskKey),
    mapByKey(sandbox.tasks ?? [], taskKey),
    changes,
  )
  diffMaps(
    'layouts',
    mapByKey(production.layouts ?? [], layoutKey),
    mapByKey(sandbox.layouts ?? [], layoutKey),
    changes,
  )
  diffMaps(
    'navigation',
    mapByKey(production.navigation ?? [], navKey),
    mapByKey(sandbox.navigation ?? [], navKey),
    changes,
  )
  diffMaps(
    'dashboards',
    mapByKey(production.dashboards ?? [], dashboardKey),
    mapByKey(sandbox.dashboards ?? [], dashboardKey),
    changes,
  )
  diffMaps(
    'panels',
    mapByKey(production.panels ?? [], panelKey),
    mapByKey(sandbox.panels ?? [], panelKey),
    changes,
  )
  diffMaps(
    'reports',
    mapByKey(production.reports ?? [], layoutKey),
    mapByKey(sandbox.reports ?? [], layoutKey),
    changes,
  )
  diffMaps(
    'docTemplates',
    mapByKey(production.docTemplates ?? [], templateKey),
    mapByKey(sandbox.docTemplates ?? [], templateKey),
    changes,
  )

  const counts = {
    added: changes.filter((c) => c.kind === 'added').length,
    removed: changes.filter((c) => c.kind === 'removed').length,
    changed: changes.filter((c) => c.kind === 'changed').length,
  }
  return {
    kernel: kernel.ok
      ? { ok: true }
      : { ok: false, message: kernel.message, extra: kernel.extra },
    changes,
    counts,
    destructive: changes.filter(isDestructive),
  }
}

/** Strip any accidental records key before deploy. */
export function configOnlyPayload(snapshot: ConfigSnapshot): ConfigSnapshot {
  const { records: _drop, ...rest } = snapshot as ConfigSnapshot & {
    records?: unknown
  }
  return rest
}
