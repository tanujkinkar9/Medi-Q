const test = require('node:test')
const assert = require('node:assert/strict')
const { app, validateProductionConfiguration } = require('./index')

test('production configuration requires HTTPS origins and a strong JWT secret', () => {
    const validConfiguration = {
        NODE_ENV: 'production',
        JWT_SECRET: 's'.repeat(32),
        MONGO_URI: 'mongodb+srv://database.example/mediq',
        CLIENT_ORIGIN: 'https://app.example.com',
        CLIENT_URL: 'https://app.example.com',
        TRUST_PROXY_HOPS: '1'
    }
    assert.doesNotThrow(() => validateProductionConfiguration(validConfiguration))
    assert.throws(() => validateProductionConfiguration({
        ...validConfiguration,
        JWT_SECRET: 'too-short'
    }), /JWT_SECRET/)
    assert.throws(() => validateProductionConfiguration({
        ...validConfiguration,
        CLIENT_URL: 'http://app.example.com'
    }), /CLIENT_URL/)
})

test('API sets security headers, disables caching, and reports health', async (t) => {
    const server = app.listen(0, '127.0.0.1')
    await new Promise((resolve) => server.once('listening', resolve))
    t.after(() => new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve())
    }))

    const address = server.address()
    const rootUrl = `http://127.0.0.1:${address.port}`
    const liveResponse = await fetch(`${rootUrl}/health/live`)
    assert.equal(liveResponse.status, 200)
    assert.equal(liveResponse.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(liveResponse.headers.get('x-powered-by'), null)

    const apiResponse = await fetch(`${rootUrl}/api/not-a-route`)
    assert.equal(apiResponse.headers.get('cache-control'), 'no-store')

    const readyResponse = await fetch(`${rootUrl}/health/ready`)
    assert.equal(readyResponse.status, 503)
})

test('cross-site cookie-authenticated state changes are rejected', async (t) => {
    const server = app.listen(0, '127.0.0.1')
    await new Promise((resolve) => server.once('listening', resolve))
    t.after(() => new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve())
    }))

    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/queue/next`, {
        method: 'POST',
        headers: {
            'Cookie': 'token=fake',
            'Origin': 'http://localhost:5173',
            'Sec-Fetch-Site': 'cross-site',
            'Content-Type': 'application/json'
        },
        body: '{}'
    })

    assert.equal(response.status, 403)
    assert.match((await response.json()).message, /CSRF validation failed/i)
})

test('login attempts are rate limited before credential processing', async (t) => {
    const server = app.listen(0, '127.0.0.1')
    await new Promise((resolve) => server.once('listening', resolve))
    t.after(() => new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve())
    }))

    const url = `http://127.0.0.1:${server.address().port}/api/auth/login`
    let lastResponse
    for (let attempt = 0; attempt < 11; attempt += 1) {
        lastResponse = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({})
        })
    }

    assert.equal(lastResponse.status, 429)
    assert.match((await lastResponse.json()).message, /too many sign-in attempts/i)
})

test('public clinic setup requests are rate limited before request validation', async (t) => {
    const server = app.listen(0, '127.0.0.1')
    await new Promise((resolve) => server.once('listening', resolve))
    t.after(() => new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve())
    }))

    const url = `http://127.0.0.1:${server.address().port}/api/clinics/requests`
    let lastResponse
    for (let attempt = 0; attempt < 6; attempt += 1) {
        lastResponse = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({})
        })
    }

    assert.equal(lastResponse.status, 429)
    assert.match((await lastResponse.json()).message, /too many clinic setup requests/i)
})
