import { z } from 'zod'

export const deliveryIdentifier = z
  .string()
  .min(1)
  .max(256)
  .refine((value) => value.trim().length > 0)

export const deliveryAudience = z.enum(['customer', 'vendor'])
export const deliveryExpectedRevision = z
  .int()
  .nonnegative()
  .max(Number.MAX_SAFE_INTEGER - 1)

export const deliveryProjectScope = z.object({
  workspaceId: deliveryIdentifier,
  projectId: deliveryIdentifier,
})

export const deliveryRelationshipScope = deliveryProjectScope.extend({
  audience: deliveryAudience,
})

export const deliveryRelationshipParams = deliveryRelationshipScope.extend({
  relationshipId: deliveryIdentifier,
})

export const deliveryRelationshipChange = z.strictObject({
  organizationId: deliveryIdentifier,
  active: z.boolean(),
  expectedRevision: deliveryExpectedRevision,
})

export type DeliveryRelationshipScope = z.infer<
  typeof deliveryRelationshipScope
>
export type DeliveryRelationshipChange = z.infer<
  typeof deliveryRelationshipChange
>

export interface DeliveryRelationship {
  _id: string
  organizationId: string
  active: boolean
  revision: number
  updatedBy: string
  updatedAt: Date
}

export const deliveryRelationshipCollection = 'delivery_relationships'
export const deliveryRelationshipAdminCollection =
  'delivery_relationship_admins'

export function deliveryRelationshipId(
  scope: DeliveryRelationshipScope,
  relationshipOrAccountId: string,
): string {
  return JSON.stringify([
    scope.workspaceId,
    scope.projectId,
    scope.audience,
    relationshipOrAccountId,
  ])
}
