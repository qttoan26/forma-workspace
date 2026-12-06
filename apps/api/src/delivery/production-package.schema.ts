import { z } from 'zod'

import {
  deliveryAudience,
  deliveryExpectedRevision,
  deliveryIdentifier,
  deliveryProjectScope,
} from './delivery-relationship.schema'

export const productionPackageParams = deliveryProjectScope.extend({
  packageId: deliveryIdentifier,
})

export const productionPackageShareParams = productionPackageParams.extend({
  audience: deliveryAudience,
})

export const productionPackageCreate = z.strictObject({
  title: z.string().trim().min(3).max(160),
})

type ProductionMilestone = 'ready' | 'handed-off'
type ProductionStatus =
  | 'draft'
  | 'queued'
  | 'processing'
  | 'quality'
  | 'approved'
  | ProductionMilestone
type DeliveryAudience = z.infer<typeof deliveryAudience>

export const productionPackageTransitions: Record<
  ProductionStatus,
  readonly ProductionStatus[]
> = {
  draft: ['queued'],
  queued: ['draft', 'processing'],
  processing: ['queued', 'quality'],
  quality: ['processing', 'approved', 'queued'],
  approved: ['ready', 'processing', 'queued'],
  ready: ['handed-off', 'approved'],
  'handed-off': [],
}

const transitionFields = z.strictObject({
  expectedRevision: deliveryExpectedRevision,
  note: z.string().trim().max(2000).default(''),
})

export const productionPackageTransition = z.discriminatedUnion('status', [
  transitionFields.extend({
    status: z.enum(['draft', 'queued', 'processing', 'quality', 'approved']),
  }),
  transitionFields.extend({
    status: z.literal('ready'),
    releaseConfirmed: z.literal(true),
  }),
  transitionFields.extend({
    status: z.literal('handed-off'),
    recipient: z.string().trim().min(1).max(160),
  }),
])

export const productionPackageShareChange = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('publish'),
    expectedRevision: deliveryExpectedRevision,
    relationshipId: deliveryIdentifier,
    expectedRelationshipRevision: z.int().positive(),
    externalLabel: z.string().trim().min(1).max(160),
  }),
  z.strictObject({
    action: z.literal('revoke'),
    expectedRevision: deliveryExpectedRevision,
    shareId: z.uuid(),
  }),
])

export type ProductionPackageScope = z.infer<typeof productionPackageParams>
export type ProductionPackageShareScope = z.infer<
  typeof productionPackageShareParams
>
export type ProductionPackageCreate = z.infer<typeof productionPackageCreate>
export type ProductionPackageTransition = z.infer<
  typeof productionPackageTransition
>
export type ProductionPackageShareChange = z.infer<
  typeof productionPackageShareChange
>

export interface ProductionPackageShare {
  id: string
  relationshipId: string
  relationshipRevision: number
  organizationId: string
  externalLabel: string
  status: ProductionMilestone
  recordedAt: Date
}

interface ProductionPackageEventBase {
  actorId: string
  at: Date
  revision: number
}

export type ProductionPackageEvent = ProductionPackageEventBase &
  (
    | { action: 'created' }
    | {
        action: 'transitioned'
        from: ProductionStatus
        to: ProductionStatus
        note: string
        recipient?: string
      }
    | {
        action: 'published' | 'revoked'
        audience: DeliveryAudience
        share: ProductionPackageShare
      }
  )

export interface ProductionPackage {
  _id: string
  scope: ProductionPackageScope
  title: string
  status: ProductionStatus
  recordedAt: Date
  revision: number
  shares: Partial<Record<DeliveryAudience, ProductionPackageShare>>
  history: ProductionPackageEvent[]
}

export const productionPackageCollection = 'production_packages'
export const productionPackageOperatorCollection =
  'production_package_operators'
export const productionShareOperatorCollection = 'production_share_operators'

export function productionPackageKey(scope: ProductionPackageScope) {
  return JSON.stringify([scope.workspaceId, scope.projectId, scope.packageId])
}

export function productionPackageOperatorKey(
  scope: z.infer<typeof deliveryProjectScope>,
  accountId: string,
) {
  return JSON.stringify([scope.workspaceId, scope.projectId, accountId])
}
