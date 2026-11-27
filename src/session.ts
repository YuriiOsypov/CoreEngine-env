import { loadToolConfig, type ToolConfig } from './config.js'
import { SnapshotClient } from './client.js'

export type Session = {
  config: ToolConfig
  production: SnapshotClient
  sandbox: SnapshotClient
}

export async function openSession(
  config: ToolConfig = loadToolConfig(),
): Promise<Session> {
  let production = new SnapshotClient(config.production)
  let sandbox = new SnapshotClient(config.sandbox)

  if (!config.production.token && config.productionLogin) {
    const token = await production.login(
      config.productionLogin.email,
      config.productionLogin.password,
    )
    production = production.withToken(token)
  }
  if (!config.sandbox.token && config.sandboxLogin) {
    const token = await sandbox.login(
      config.sandboxLogin.email,
      config.sandboxLogin.password,
    )
    sandbox = sandbox.withToken(token)
  }

  return { config, production, sandbox }
}
