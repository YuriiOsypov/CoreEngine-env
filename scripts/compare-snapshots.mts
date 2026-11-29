import { diffSnapshots } from '../src/diff.ts'

async function login(port: number) {
  const response = await fetch(`http://127.0.0.1:${port}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@example.com', password: '12345678' }),
  })
  const body = (await response.json()) as { accessToken?: string; access_token?: string }
  return body.accessToken || body.access_token || ''
}

const prodToken = await login(4000)
const sandToken = await login(4001)
const [prod, sand] = await Promise.all([
  fetch('http://127.0.0.1:4000/api/v1/snapshot', {
    headers: { Authorization: `Bearer ${prodToken}` },
  }).then((r) => r.json()),
  fetch('http://127.0.0.1:4001/api/v1/snapshot', {
    headers: { Authorization: `Bearer ${sandToken}` },
  }).then((r) => r.json()),
])

const report = diffSnapshots(sand, prod)
console.log('counts', report.counts)
for (const change of report.changes) {
  console.log(change.kind, change.section, change.key)
}

function stable(value: unknown): string {
  return JSON.stringify(value, (_key, item) => {
    if (item == null) return undefined
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item
    return Object.fromEntries(
      Object.keys(item as Record<string, unknown>)
        .sort()
        .map((key) => [key, (item as Record<string, unknown>)[key]])
        .filter(([, v]) => v != null),
    )
  })
}

if (report.changes.some((c) => c.section === 'docTemplates')) {
  const key = 'item_price|Price List Template v2'
  const a = (prod.docTemplates || []).find(
    (t: { collection: string; name: string }) =>
      `${t.collection}|${t.name}` === key,
  )
  const b = (sand.docTemplates || []).find(
    (t: { collection: string; name: string }) =>
      `${t.collection}|${t.name}` === key,
  )
  const keys = [...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].filter(
    (k) => stable((a as any)?.[k]) !== stable((b as any)?.[k]),
  )
  console.log('docTemplate deltas', keys)
  for (const k of keys) {
    console.log(' ', k, 'prod', JSON.stringify((a as any)?.[k])?.slice(0, 160))
    console.log(' ', k, 'sand', JSON.stringify((b as any)?.[k])?.slice(0, 160))
  }
}

if (report.changes.some((c) => c.section === 'layouts')) {
  const layouts = report.changes.filter((c) => c.section === 'layouts')
  console.log('layout changes', layouts)
}
