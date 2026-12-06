require('reflect-metadata')

const assert = require('node:assert/strict')
const { NestFactory } = require('@nestjs/core')

const { AppModule } = require('./dist/app.module')
const {
  MongoDatabaseService,
} = require('./dist/database/mongo-database.service')
const {
  deliveryRelationshipCollection,
  deliveryRelationshipId,
} = require('./dist/delivery/delivery-relationship.schema')
const {
  productionPackageCollection,
  productionPackageKey,
  productionPackageOperatorCollection,
  productionPackageOperatorKey,
  productionShareOperatorCollection,
} = require('./dist/delivery/production-package.schema')

const actorId = 'production-smoke-operator'
const scope = {
  workspaceId: 'production-smoke-workspace',
  projectId: 'production-smoke-project',
  packageId: 'package-1',
}
const path = `/api/production/workspaces/${scope.workspaceId}/projects/${scope.projectId}/packages/${scope.packageId}`
const relationshipId = 'request-or-assignment-1'

async function verify() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
  })
  try {
    const database = app.get(MongoDatabaseService)
    const token = await tokenFor(actorId)
    const request = (suffix, body) => send(path + suffix, token, body)
    const create = { title: 'Production smoke package' }
    assert.equal((await send(path, undefined, create)).status, 401)
    assert.equal((await request('', create)).status, 404)

    await database.collection(productionPackageOperatorCollection).insertOne({
      _id: productionPackageOperatorKey(scope, actorId),
      active: true,
    })
    assert.equal(
      (await request('', { ...create, status: 'ready' })).status,
      400,
    )
    assert.equal(
      (
        await send(
          path.replace(scope.projectId, 'other-project'),
          token,
          create,
        )
      ).status,
      404,
    )
    const creates = await Promise.all([
      request('', create),
      request('', create),
    ])
    assert.deepEqual(creates.map(({ status }) => status).sort(), [200, 409])
    let pkg = await snapshot(creates.find(({ ok }) => ok))
    assert.equal(pkg.status, 'draft')
    assert.equal(pkg.revision, 1)

    const advance = async (status, additional = {}) => {
      pkg = await snapshot(
        await request('/transition', {
          status,
          expectedRevision: pkg.revision,
          ...additional,
        }),
      )
      assert.equal(pkg.status, status)
    }
    const publish = (audience, overrides = {}) =>
      request(`/shares/${audience}`, {
        action: 'publish',
        expectedRevision: pkg.revision,
        relationshipId,
        expectedRelationshipRevision: 1,
        externalLabel: 'Approved delivery reference',
        ...overrides,
      })

    assert.equal(
      (
        await request('/transition', {
          status: 'approved',
          expectedRevision: 1,
        })
      ).status,
      409,
    )
    await advance('queued')
    await advance('processing')
    assert.equal(
      (await request('/transition', { status: 'quality', expectedRevision: 3 }))
        .status,
      400,
    )
    await advance('quality', { note: 'Prepared output for quality review' })
    await advance('approved', { note: 'Verified output' })
    assert.equal(
      (await request('/transition', { status: 'ready', expectedRevision: 5 }))
        .status,
      400,
    )

    const shareOperators = database.collection(
      productionShareOperatorCollection,
    )
    const relationships = database.collection(deliveryRelationshipCollection)
    for (const audience of ['customer', 'vendor']) {
      await relationships.insertOne({
        _id: deliveryRelationshipId({ ...scope, audience }, relationshipId),
        organizationId: `${audience}-organization`,
        active: true,
        revision: 1,
      })
    }
    await shareOperators.insertOne({
      _id: deliveryRelationshipId({ ...scope, audience: 'customer' }, actorId),
      active: true,
    })
    assert.equal((await publish('customer')).status, 409)
    const release = { note: 'Release reviewed', releaseConfirmed: true }
    await advance('ready', release)

    assert.equal((await publish('vendor')).status, 404)
    assert.equal(
      (await publish('customer', { expectedRevision: pkg.revision - 1 }))
        .status,
      409,
    )
    assert.equal(
      (await publish('customer', { expectedRelationshipRevision: 2 })).status,
      409,
    )
    assert.equal(
      (await publish('customer', { organizationId: 'forged-org' })).status,
      400,
    )
    const publications = await Promise.all([
      publish('customer'),
      publish('customer'),
    ])
    assert.deepEqual(
      publications.map(({ status }) => status).sort(),
      [200, 409],
    )
    pkg = await snapshot(publications.find(({ ok }) => ok))
    const firstShare = pkg.shares.customer
    assert.equal(firstShare.organizationId, 'customer-organization')
    assert.equal(firstShare.recordedAt, pkg.recordedAt)

    await shareOperators.insertOne({
      _id: deliveryRelationshipId({ ...scope, audience: 'vendor' }, actorId),
      active: true,
    })
    pkg = await snapshot(await publish('vendor'))
    const firstVendorShare = pkg.shares.vendor
    assert.equal(firstVendorShare.organizationId, 'vendor-organization')
    assert.notEqual(firstVendorShare.id, firstShare.id)

    const revoke = {
      action: 'revoke',
      shareId: firstShare.id,
      expectedRevision: pkg.revision,
    }
    assert.equal((await request('/shares/vendor', revoke)).status, 404)
    pkg = await snapshot(await request('/shares/customer', revoke))
    assert.deepEqual(pkg.shares, { vendor: firstVendorShare })
    await advance('approved', { note: 'Withdrew readiness' })
    assert.deepEqual(pkg.shares, {})
    await advance('ready', release)
    assert.deepEqual(pkg.shares, {})
    pkg = await snapshot(await publish('vendor'))
    assert.notEqual(pkg.shares.vendor.id, firstVendorShare.id)
    await advance('handed-off', {
      note: 'Recorded handoff',
      recipient: 'Intake desk',
    })
    assert.deepEqual(pkg.shares, {})
    assert.equal(
      (
        await request('/transition', {
          status: 'approved',
          expectedRevision: pkg.revision,
        })
      ).status,
      409,
    )

    await relationships.updateOne(
      {
        _id: deliveryRelationshipId(
          { ...scope, audience: 'customer' },
          relationshipId,
        ),
      },
      { $set: { organizationId: 'new-customer-organization', revision: 2 } },
    )
    assert.equal((await publish('customer')).status, 409)
    pkg = await snapshot(
      await publish('customer', { expectedRelationshipRevision: 2 }),
    )
    assert.equal(pkg.shares.customer.status, 'handed-off')
    assert.equal(
      pkg.shares.customer.organizationId,
      'new-customer-organization',
    )
    assert.equal(pkg.shares.customer.recordedAt, pkg.recordedAt)
    assert.deepEqual(await snapshot(await request('')), pkg)

    const stored = await database
      .collection(productionPackageCollection)
      .findOne({ _id: productionPackageKey(scope) })
    assert.equal(stored.history.length, pkg.revision)
    assert.deepEqual(
      stored.history.map(({ revision }) => revision),
      Array.from({ length: pkg.revision }, (_, index) => index + 1),
    )
    assert.ok(
      stored.history.every(
        ({ actorId: actor, at }) => actor === actorId && at instanceof Date,
      ),
    )
    const revoked = stored.history.find(({ action }) => action === 'revoked')
    assert.equal(revoked.audience, 'customer')
    assert.equal(revoked.share.id, firstShare.id)
    assert.ok(!('history' in pkg))
    console.log('MongoDB Production delivery checks passed.')
  } finally {
    await app.close()
  }
}

async function snapshot(response) {
  const body = await response.json()
  assert.equal(response.status, 200, JSON.stringify(body))
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  return body
}

async function tokenFor(accountId) {
  const { SignJWT } = await import('jose')
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(accountId)
    .setIssuer(process.env.AUTH_ISSUER)
    .setAudience(process.env.AUTH_AUDIENCE)
    .setExpirationTime('5m')
    .sign(new TextEncoder().encode(process.env.AUTH_JWT_SECRET))
}

function send(path, token, body) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {}
  const url = 'http://127.0.0.1:3001' + path
  if (!body) return fetch(url, { headers })
  return fetch(url, {
    method: 'PUT',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

verify().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
