// Run after npm run build with node --test test/vite.test.mjs on a supported LTS.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

async function run(cwd, prompts) {
  const cli = spawn(process.execPath, [fileURLToPath(new URL('../dist/index.js', import.meta.url))], {
    cwd, timeout: 10000, env: { ...process.env, NO_COLOR: '1' },
  })
  let buffer = ''
  cli.stdout.on('data', chunk => {
    buffer += chunk
    if (prompts.length && buffer.includes(prompts[0][0])) {
      buffer = ''
      cli.stdin.write(prompts.shift()[1] + '\n')
    }
  })
  const [code] = await once(cli, 'close')
  assert.equal(prompts.length, 0)
  return code
}

test('Vite starter registers one public client, keeps secrets out and refuses reuse', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'clavex-vite-'))
  t.after(() => rm(cwd, { recursive: true }))
  const requests = []
  const api = createServer(async (req, res) => {
    assert.equal(req.headers['x-api-key'], 'clv_fixture')
    assert.equal(req.headers.authorization, undefined)
    let body = ''
    for await (const chunk of req) body += chunk
    requests.push([req.method, req.url, JSON.parse(body)])
    res.writeHead(201, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ client: { client_id: 'samplepublic' }, client_secret: null }))
  })
  api.listen(0, '127.0.0.1')
  await once(api, 'listening')
  t.after(() => api.close())
  const org = '11111111-1111-4111-8111-111111111111'
  const start = () => [['App name', 'example'], ['Framework', '\x1b[A']]
  assert.equal(await run(cwd, [...start(),
    ['Clavex base URL', 'http://127.0.0.1:' + api.address().port],
    ['Exact tenant', 'https://issuer.invalid/demo'], ['Org ID', org], ['Admin API key', 'clv_fixture'],
  ]), 0)
  assert.equal(await run(cwd, start()), 1)
  assert.deepEqual(requests, [['POST', '/api/v1/organizations/' + org + '/clients', {
    name: 'example', is_public: true, redirect_uris: ['https://localhost:3000/callback'],
    post_logout_redirect_uris: ['https://issuer.invalid/demo/account/login'], grant_types: ['authorization_code'], response_types: ['code'],
  }]])
  const read = name => readFile(join(cwd, 'example', name), 'utf8')
  const pkg = JSON.parse(await read('package.json'))
  assert.equal(pkg.devDependencies.vite, '~8.3.8')
  assert.equal(pkg.devDependencies['@vitejs/plugin-react'], '6.3.1')
  assert.equal(pkg.dependencies['@clavex/react'], '1.1.1')
  const env = await read('.env.local')
  assert.doesNotMatch(env, /clv_fixture|secret/i)
  assert.match(env, /^VITE_CLAVEX_CLIENT_ID=samplepublic$/m)
})
