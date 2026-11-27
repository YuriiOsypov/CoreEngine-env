import { config as loadDotenv } from 'dotenv'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { EnvTarget } from './types.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
loadDotenv({ path: resolve(root, '.env') })

function env(name: string, fallback = ''): string {
  return String(process.env[name] ?? fallback).trim()
}

function requireUrl(name: string): string {
  const value = env(name).replace(/\/$/, '')
  if (!value) throw new Error(`Set ${name} in .env`)
  return value
}

export type ToolConfig = {
  production: EnvTarget
  sandbox: EnvTarget
  productionLogin: { email: string; password: string } | null
  sandboxLogin: { email: string; password: string } | null
  port: number
}

export function loadToolConfig(): ToolConfig {
  const productionEmail = env('PRODUCTION_EMAIL')
  const productionPassword = env('PRODUCTION_PASSWORD')
  const sandboxEmail = env('SANDBOX_EMAIL')
  const sandboxPassword = env('SANDBOX_PASSWORD')
  return {
    production: {
      name: 'production',
      baseUrl: requireUrl('PRODUCTION_URL'),
      token: env('PRODUCTION_TOKEN'),
    },
    sandbox: {
      name: 'sandbox',
      baseUrl: requireUrl('SANDBOX_URL'),
      token: env('SANDBOX_TOKEN'),
    },
    productionLogin:
      productionEmail && productionPassword
        ? { email: productionEmail, password: productionPassword }
        : null,
    sandboxLogin:
      sandboxEmail && sandboxPassword
        ? { email: sandboxEmail, password: sandboxPassword }
        : null,
    port: Number(env('PORT', '4100') || 4100),
  }
}

export { root as projectRoot }
