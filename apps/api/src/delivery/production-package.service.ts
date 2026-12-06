import { randomUUID } from 'node:crypto'

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import { MongoServerError, type UpdateFilter } from 'mongodb'

import type { AuthenticatedUser } from '../auth/auth.types'
import { MongoDatabaseService } from '../database/mongo-database.service'
import { deliveryRelationshipId } from './delivery-relationship.schema'
import { DeliveryRelationshipService } from './delivery-relationship.service'
import {
  productionPackageCollection,
  productionPackageKey,
  productionPackageOperatorCollection,
  productionPackageOperatorKey,
  productionPackageTransitions,
  productionShareOperatorCollection,
  type ProductionPackage,
  type ProductionPackageCreate,
  type ProductionPackageEvent,
  type ProductionPackageScope,
  type ProductionPackageShare,
  type ProductionPackageShareChange,
  type ProductionPackageShareScope,
  type ProductionPackageTransition,
} from './production-package.schema'

@Injectable()
export class ProductionPackageService {
  constructor(
    private readonly database: MongoDatabaseService,
    private readonly relationships: DeliveryRelationshipService,
  ) {}

  async get(actor: AuthenticatedUser, scope: ProductionPackageScope) {
    await this.requirePackageOperator(actor, scope)
    return snapshot(await this.read(scope))
  }

  async create(
    actor: AuthenticatedUser,
    scope: ProductionPackageScope,
    input: ProductionPackageCreate,
  ) {
    await this.requirePackageOperator(actor, scope)
    const now = new Date()
    const record: ProductionPackage = {
      _id: productionPackageKey(scope),
      scope,
      title: input.title,
      status: 'draft',
      recordedAt: now,
      revision: 1,
      shares: {},
      history: [{ action: 'created', actorId: actor.id, at: now, revision: 1 }],
    }

    try {
      await this.packages.insertOne(record, { writeConcern: { w: 'majority' } })
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000) {
        throw new ConflictException('Production package already exists')
      }
      throw error
    }
    return snapshot(record)
  }

  async transition(
    actor: AuthenticatedUser,
    scope: ProductionPackageScope,
    change: ProductionPackageTransition,
  ) {
    await this.requirePackageOperator(actor, scope)
    const record = await this.read(scope)
    this.requireRevision(record, change.expectedRevision)
    if (!productionPackageTransitions[record.status].includes(change.status)) {
      throw new ConflictException('Production package transition unavailable')
    }
    if (
      (change.status === 'quality' ||
        record.status === 'quality' ||
        record.status === 'approved' ||
        record.status === 'ready') &&
      !change.note
    ) {
      throw new BadRequestException('A workflow note is required')
    }

    const now = new Date()
    const event: ProductionPackageEvent = {
      action: 'transitioned',
      actorId: actor.id,
      at: now,
      revision: record.revision + 1,
      from: record.status,
      to: change.status,
      note: change.note,
      ...(change.status === 'handed-off' && { recipient: change.recipient }),
    }
    return this.save(record, event, {
      $set: { status: change.status, recordedAt: now, shares: {} },
    })
  }

  async changeShare(
    actor: AuthenticatedUser,
    scope: ProductionPackageShareScope,
    change: ProductionPackageShareChange,
  ) {
    await this.requirePackageOperator(actor, scope)
    await this.requireOperator(
      productionShareOperatorCollection,
      deliveryRelationshipId(scope, actor.id),
    )

    const { audience } = scope
    const record = await this.read(scope)
    this.requireRevision(record, change.expectedRevision)
    const previousShare = record.shares[audience]
    const sharePath = `shares.${audience}`
    const event = {
      actorId: actor.id,
      at: new Date(),
      revision: record.revision + 1,
      audience,
    }

    if (change.action === 'revoke') {
      if (previousShare?.id !== change.shareId) {
        throw new NotFoundException('Production package share not found')
      }
      return this.save(
        record,
        { ...event, action: 'revoked', share: previousShare },
        { $unset: { [sharePath]: '' } },
      )
    }

    if (record.status !== 'ready' && record.status !== 'handed-off') {
      throw new ConflictException(
        'Production package has no publishable milestone',
      )
    }
    if (previousShare) {
      throw new ConflictException('Revoke the existing share before publishing')
    }

    const relationship = await this.relationships.findActive(
      scope,
      change.relationshipId,
    )
    if (
      !relationship ||
      relationship.revision !== change.expectedRelationshipRevision
    ) {
      throw new ConflictException('Delivery relationship revision conflict')
    }

    // External reads must match this exact binding against the live relationship.
    // Its revision can change independently of this package's atomic write.
    const share: ProductionPackageShare = {
      id: randomUUID(),
      relationshipId: change.relationshipId,
      relationshipRevision: relationship.revision,
      organizationId: relationship.organizationId,
      externalLabel: change.externalLabel,
      status: record.status,
      recordedAt: record.recordedAt,
    }
    return this.save(
      record,
      { ...event, action: 'published', share },
      { $set: { [sharePath]: share } },
    )
  }

  private get packages() {
    return this.database.collection<ProductionPackage>(
      productionPackageCollection,
    )
  }

  private async read(scope: ProductionPackageScope) {
    const record = await this.packages.findOne(
      { _id: productionPackageKey(scope) },
      { readPreference: 'primary', projection: { history: 0 } },
    )
    if (!record) {
      throw new NotFoundException('Production package not found')
    }
    return record
  }

  private requireRevision(record: ProductionPackage, expectedRevision: number) {
    if (record.revision !== expectedRevision) {
      throw new ConflictException('Production package revision conflict')
    }
  }

  private async save(
    record: ProductionPackage,
    event: ProductionPackageEvent,
    update: UpdateFilter<ProductionPackage>,
  ) {
    const updated = await this.packages.findOneAndUpdate(
      { _id: record._id, revision: record.revision },
      {
        ...update,
        $inc: { revision: 1 },
        $push: { history: event },
      },
      {
        returnDocument: 'after',
        projection: { history: 0 },
        writeConcern: { w: 'majority' },
      },
    )
    if (!updated) {
      throw new ConflictException('Production package revision conflict')
    }
    return snapshot(updated)
  }

  private requirePackageOperator(
    actor: AuthenticatedUser,
    scope: ProductionPackageScope,
  ) {
    return this.requireOperator(
      productionPackageOperatorCollection,
      productionPackageOperatorKey(scope, actor.id),
    )
  }

  private async requireOperator(collection: string, key: string) {
    if (!this.database.isConfigured) {
      throw new ServiceUnavailableException('Production delivery unavailable')
    }
    const operator = await this.database
      .collection<{ _id: string; active: boolean }>(collection)
      .findOne(
        { _id: key },
        { readPreference: 'primary', projection: { active: 1 } },
      )
    if (operator?.active !== true) {
      throw new NotFoundException('Production package not found')
    }
  }
}

function snapshot(record: ProductionPackage) {
  return {
    id: record.scope.packageId,
    title: record.title,
    status: record.status,
    recordedAt: record.recordedAt,
    revision: record.revision,
    shares: record.shares,
  }
}
