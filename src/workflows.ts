import { configOnlyPayload, diffSnapshots } from './diff.js'
import { compareKernelMigrations } from './kernel.js'
import type { Session } from './session.js'
import type { ConfigSnapshot, DiffReport } from './types.js'
import { ApiError } from './client.js'

export async function statusWorkflow(session: Session) {
  const [productionHealth, sandboxHealth] = await Promise.all([
    session.production.health(),
    session.sandbox.health(),
  ])
  let productionSnap: ConfigSnapshot | null = null
  let sandboxSnap: ConfigSnapshot | null = null
  let productionError: string | null = null
  let sandboxError: string | null = null
  try {
    productionSnap = await session.production.exportConfig()
  } catch (error) {
    productionError = error instanceof Error ? error.message : String(error)
  }
  try {
    sandboxSnap = await session.sandbox.exportConfig()
  } catch (error) {
    sandboxError = error instanceof Error ? error.message : String(error)
  }
  return {
    production: {
      url: session.production.baseUrl,
      health: productionHealth,
      kernelMigrationId: productionSnap?.kernelMigrationId ?? null,
      error: productionError,
    },
    sandbox: {
      url: session.sandbox.baseUrl,
      health: sandboxHealth,
      kernelMigrationId: sandboxSnap?.kernelMigrationId ?? null,
      error: sandboxError,
      bannerExpected: sandboxHealth.environment === 'sandbox',
    },
  }
}

export async function seedSandboxWorkflow(
  session: Session,
  options: {
    entities?: string[]
    confirmSensitive?: boolean
    skipRecords?: boolean
  } = {},
) {
  const [productionConfig, sandboxConfig] = await Promise.all([
    session.production.exportConfig(),
    session.sandbox.exportConfig(),
  ])
  const kernel = compareKernelMigrations(
    productionConfig.kernelMigrations ?? [],
    sandboxConfig.kernelMigrations ?? [],
  )
  if (!kernel.ok) {
    const sandboxBehind = kernel.message.includes('Production')
    throw new ApiError(
      409,
      sandboxBehind
        ? `Sandbox kernel is behind production. Run registry:migrate on the sandbox first.${
            kernel.extra?.length ? ` Missing: ${kernel.extra.join(', ')}` : ''
          }`
        : `Sandbox kernel is ahead of production. Run registry:migrate on production, or re-export after aligning releases.${
            kernel.extra?.length ? ` Extra on sandbox: ${kernel.extra.join(', ')}` : ''
          }`,
    )
  }
  await session.sandbox.applyConfig(configOnlyPayload(productionConfig))

  let records: { imported: number; order: string[] } | null = null
  if (!options.skipRecords && options.entities?.length) {
    const exported = await session.production.exportRecords({
      entities: options.entities,
      confirmSensitive: options.confirmSensitive,
    })
    const imported = await session.sandbox.importRecords({
      entities: options.entities,
      records: exported.records,
      confirmSensitive: options.confirmSensitive,
    })
    records = { imported: imported.imported, order: exported.order }
  }

  return {
    configApplied: true,
    records,
    kernelMigrationId: productionConfig.kernelMigrationId,
  }
}

export async function diffWorkflow(session: Session): Promise<{
  report: DiffReport
  sandbox: ConfigSnapshot
  production: ConfigSnapshot
}> {
  const [sandbox, production] = await Promise.all([
    session.sandbox.exportConfig(),
    session.production.exportConfig(),
  ])
  return {
    report: diffSnapshots(sandbox, production),
    sandbox,
    production,
  }
}

export async function deployWorkflow(
  session: Session,
  options: { force?: boolean } = {},
) {
  const { report, sandbox } = await diffWorkflow(session)
  if (!report.kernel.ok) {
    throw new ApiError(
      409,
      `${report.kernel.message || 'Kernel mismatch'}${
        report.kernel.extra?.length ? ` ${report.kernel.extra.join(', ')}` : ''
      }`,
    )
  }
  if (!options.force && report.counts.added + report.counts.removed + report.counts.changed === 0) {
    return { applied: false, reason: 'No configuration differences', report }
  }
  const result = await session.production.applyConfig(configOnlyPayload(sandbox))
  return { applied: result.applied, report }
}

function entityApiName(row: Record<string, unknown>): string | null {
  const name = row.apiName ?? row.api_name
  if (typeof name !== 'string') return null
  const trimmed = name.trim().toLowerCase()
  return trimmed || null
}

/** Business objects available on production for seed selection. */
export async function listProductionEntities(session: Session): Promise<{
  entities: string[]
}> {
  const snap = await session.production.exportConfig()
  const names = new Set<string>()
  for (const row of snap.entities ?? []) {
    const name = entityApiName(row)
    if (name) names.add(name)
  }
  return { entities: [...names].sort() }
}

export async function expandRelatedEntities(
  session: Session,
  root: string,
  selected: string[],
): Promise<{
  selected: string[]
  suggestions: Array<{ entity: string; direction: 'outgoing' | 'incoming'; field: string }>
}> {
  const current = new Set(selected.map((name) => name.trim().toLowerCase()).filter(Boolean))
  if (root.trim()) current.add(root.trim().toLowerCase())
  const suggestions: Array<{
    entity: string
    direction: 'outgoing' | 'incoming'
    field: string
  }> = []
  for (const entity of [...current]) {
    const rel = await session.production.relations(entity)
    for (const edge of rel.outgoing) {
      if (!current.has(edge.toEntity)) {
        suggestions.push({
          entity: edge.toEntity,
          direction: 'outgoing',
          field: `${entity}.${edge.field}`,
        })
      }
    }
    for (const edge of rel.incoming) {
      if (!current.has(edge.fromEntity)) {
        suggestions.push({
          entity: edge.fromEntity,
          direction: 'incoming',
          field: `${edge.fromEntity}.${edge.field}`,
        })
      }
    }
  }
  suggestions.sort((a, b) => a.entity.localeCompare(b.entity))
  return { selected: [...current].sort(), suggestions }
}
