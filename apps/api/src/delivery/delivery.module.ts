import { Module } from '@nestjs/common'

import { DeliveryRelationshipController } from './delivery-relationship.controller'
import { DeliveryRelationshipService } from './delivery-relationship.service'
import { ProductionPackageController } from './production-package.controller'
import { ProductionPackageService } from './production-package.service'

@Module({
  controllers: [DeliveryRelationshipController, ProductionPackageController],
  providers: [DeliveryRelationshipService, ProductionPackageService],
  exports: [DeliveryRelationshipService],
})
export class DeliveryModule {}
