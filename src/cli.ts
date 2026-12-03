#!/usr/bin/env node
import { openSession } from './session.js'
import {
  deployWorkflow,
  diffWorkflow,
  expandRelatedEntities,
  seedSandboxWorkflow,
  statusWorkflow,
} from './workflows.js'
import { ApiError } from './client.js'

function usage(): never {
  console.log(`EnvironmentEngine (coreengine-env) — sandbox seed, config diff, production deploy

Usage:
  npm run status
  npm run seed -- --entities item_group,variant,item [--confirm-sensitive]
  npm run seed -- --config-only
  npm run diff
  npm run deploy -- --yes
  npm run ui

Environment: copy .env.example to .env (PRODUCTION_URL, SANDBOX_URL, tokens or login).
Deploy never sends business records. Seed can copy selected objects into the sandbox only.
`)
  process.exit(1)
}

function argValue(args: string[], name: string): string | null {
  const index = args.indexOf(name)
  if (index < 0) return null
  return args[index + 1] ?? null
}

function hasFlag(args: string[], name: string): boolean {
  return args.includes(name)
}

function printDiff(report: Awaited<ReturnType<typeof diffWorkflow>>['report']): void {
  if (!report.kernel.ok) {
    console.log(`KERNEL BLOCKED: ${report.kernel.message}`)
    if (report.kernel.extra?.length) {
      console.log(`  extra: ${report.kernel.extra.join(', ')}`)
    }
  } else {
    console.log('KERNEL: match')
  }
  console.log(
    `CHANGES: +${report.counts.added} ~${report.counts.changed} -${report.counts.removed}`,
  )
  if (report.destructive.length) {
    console.log('DESTRUCTIVE:')
    for (const change of report.destructive.slice(0, 50)) {
      console.log(`  [${change.kind}] ${change.section} ${change.key}`)
    }
    if (report.destructive.length > 50) {
      console.log(`  … ${report.destructive.length - 50} more`)
    }
  }
  for (const change of report.changes.slice(0, 80)) {
    if (report.destructive.includes(change)) continue
    console.log(`  [${change.kind}] ${change.section} ${change.key}`)
  }
  if (report.changes.length > 80) {
    console.log(`  … ${report.changes.length - 80} more`)
  }
}

async function main(): Promise<void> {
  const [, , command, ...args] = process.argv
  if (!command || command === '-h' || command === '--help') usage()

  try {
    const session = await openSession()

    if (command === 'status') {
      const status = await statusWorkflow(session)
      console.log(JSON.stringify(status, null, 2))
      if (status.sandbox.health.environment !== 'sandbox') {
        console.warn(
          '\nWarning: sandbox BFF environment is not "sandbox". Set APP_ENV=sandbox on that install.',
        )
      }
      return
    }

    if (command === 'relations') {
      const entity = argValue(args, '--entity') || args[0]
      if (!entity) {
        console.error('Pass --entity <apiName>')
        process.exit(1)
      }
      const selected = (argValue(args, '--selected') || entity)
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
      console.log(JSON.stringify(await expandRelatedEntities(session, entity, selected), null, 2))
      return
    }

    if (command === 'seed') {
      const configOnly = hasFlag(args, '--config-only')
      const entitiesRaw = argValue(args, '--entities') || ''
      const entities = entitiesRaw
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
      if (!configOnly && !entities.length) {
        console.error('Pass --entities a,b,c or --config-only')
        process.exit(1)
      }
      const result = await seedSandboxWorkflow(session, {
        entities,
        skipRecords: configOnly,
        confirmSensitive: hasFlag(args, '--confirm-sensitive'),
      })
      console.log(JSON.stringify(result, null, 2))
      return
    }

    if (command === 'diff') {
      const { report } = await diffWorkflow(session)
      printDiff(report)
      process.exit(report.kernel.ok ? 0 : 2)
    }

    if (command === 'deploy') {
      if (!hasFlag(args, '--yes')) {
        console.error('Deploy requires --yes after reviewing npm run diff')
        process.exit(1)
      }
      const result = await deployWorkflow(session)
      printDiff(result.report)
      console.log(result.applied ? 'DEPLOYED configuration to production.' : result.reason)
      return
    }

    usage()
  } catch (error) {
    if (error instanceof ApiError) {
      console.error(`HTTP ${error.status}: ${error.message}`)
      process.exit(error.status === 409 ? 2 : 1)
    }
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  }
}

void main()
