import { describe, expect, it } from 'vitest'
import { compareKernelMigrations, MIGRATE_PRODUCTION_MESSAGE } from './kernel.js'
import { configOnlyPayload, diffSnapshots } from './diff.js'
import type { ConfigSnapshot } from './types.js'

function emptySnap(over: Partial<ConfigSnapshot> = {}): ConfigSnapshot {
  return {
    kind: 'coreengine-config-snapshot',
    kernelMigrations: ['a.sql'],
    kernelMigrationId: 'a.sql',
    entities: [],
    platformEntities: [],
    roles: [],
    tasks: [],
    layouts: [],
    navigation: [],
    dashboards: [],
    panels: [],
    reports: [],
    docTemplates: [],
    ...over,
  }
}

describe('kernel compare', () => {
  it('blocks when sandbox is ahead of production', () => {
    const result = compareKernelMigrations(['a.sql', 'b.sql'], ['a.sql'])
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.message).toBe(MIGRATE_PRODUCTION_MESSAGE)
  })
})

describe('diffSnapshots', () => {
  it('reports added entity from sandbox', () => {
    const report = diffSnapshots(
      emptySnap({
        entities: [{ apiName: 'item', label: 'Item', fields: [] }],
      }),
      emptySnap(),
    )
    expect(report.kernel.ok).toBe(true)
    expect(report.counts.added).toBe(1)
    expect(report.changes[0]).toMatchObject({
      section: 'entities',
      key: 'item',
      kind: 'added',
    })
  })

  it('marks removed layouts as destructive', () => {
    const report = diffSnapshots(
      emptySnap(),
      emptySnap({
        layouts: [
          {
            entityApiName: 'item',
            groupKey: 'list',
            subGroup: 'full',
            roleId: 'Sales Rep',
            settingId: 'item-list',
            payload: { name: 'Default' },
          },
        ],
      }),
    )
    expect(report.counts.removed).toBe(1)
    expect(report.destructive[0]?.kind).toBe('removed')
  })

  it('strips records before deploy payload', () => {
    const cleaned = configOnlyPayload({
      ...emptySnap(),
      records: { item: [] },
    } as ConfigSnapshot & { records: unknown })
    expect('records' in cleaned).toBe(false)
  })
})
