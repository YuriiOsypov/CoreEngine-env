import Fastify from 'fastify'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadToolConfig, projectRoot } from './config.js'
import { openSession } from './session.js'
import {
  deployWorkflow,
  diffWorkflow,
  expandRelatedEntities,
  listProductionEntities,
  seedSandboxWorkflow,
  statusWorkflow,
} from './workflows.js'
import { ApiError } from './client.js'

async function main(): Promise<void> {
  const config = loadToolConfig()
  const app = Fastify({ logger: true })

  app.get('/', async (_request, reply) => {
    const html = readFileSync(resolve(projectRoot, 'public/index.html'), 'utf8')
    return reply.type('text/html').send(html)
  })

  app.get('/api/status', async (_request, reply) => {
    const session = await openSession(config)
    return reply.send(await statusWorkflow(session))
  })

  app.get('/api/entities', async (_request, reply) => {
    const session = await openSession(config)
    return reply.send(await listProductionEntities(session))
  })

  app.post('/api/relations', async (request, reply) => {
    const body = (request.body ?? {}) as { root?: string; selected?: string[] }
    const session = await openSession(config)
    return reply.send(
      await expandRelatedEntities(session, body.root || '', body.selected || []),
    )
  })

  app.post('/api/seed', async (request, reply) => {
    const body = (request.body ?? {}) as {
      entities?: string[]
      confirmSensitive?: boolean
      configOnly?: boolean
    }
    const session = await openSession(config)
    return reply.send(
      await seedSandboxWorkflow(session, {
        entities: body.entities || [],
        confirmSensitive: body.confirmSensitive,
        skipRecords: Boolean(body.configOnly) || !(body.entities || []).length,
      }),
    )
  })

  app.get('/api/diff', async (_request, reply) => {
    const session = await openSession(config)
    const { report } = await diffWorkflow(session)
    return reply.send(report)
  })

  app.post('/api/deploy', async (request, reply) => {
    const body = (request.body ?? {}) as { confirm?: boolean }
    if (!body.confirm) {
      return reply.status(400).send({ error: 'Set confirm: true after reviewing the diff.' })
    }
    const session = await openSession(config)
    return reply.send(await deployWorkflow(session))
  })

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ApiError) {
      return reply.status(error.status).send({ error: error.message })
    }
    const message = error instanceof Error ? error.message : String(error)
    return reply.status(500).send({ error: message })
  })

  await app.listen({ port: config.port, host: '127.0.0.1' })
  console.log(`EnvironmentEngine UI: http://127.0.0.1:${config.port}`)
}

void main()
