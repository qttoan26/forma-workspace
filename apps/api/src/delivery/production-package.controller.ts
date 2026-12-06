import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Param,
  Put,
} from '@nestjs/common'
import { z } from 'zod'

import type { AuthenticatedUser } from '../auth/auth.types'
import { CurrentUser } from '../auth/current-user.decorator'
import {
  productionPackageCreate,
  productionPackageParams,
  productionPackageShareChange,
  productionPackageShareParams,
  productionPackageTransition,
} from './production-package.schema'
import { ProductionPackageService } from './production-package.service'

@Controller(
  'production/workspaces/:workspaceId/projects/:projectId/packages/:packageId',
)
export class ProductionPackageController {
  constructor(private readonly packages: ProductionPackageService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  get(@Param() params: unknown, @CurrentUser() actor: AuthenticatedUser) {
    return this.packages.get(actor, parse(productionPackageParams, params))
  }

  @Put()
  @Header('Cache-Control', 'private, no-store')
  create(
    @Param() params: unknown,
    @Body() body: unknown,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.packages.create(
      actor,
      parse(productionPackageParams, params),
      parse(productionPackageCreate, body),
    )
  }

  @Put('transition')
  @Header('Cache-Control', 'private, no-store')
  transition(
    @Param() params: unknown,
    @Body() body: unknown,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.packages.transition(
      actor,
      parse(productionPackageParams, params),
      parse(productionPackageTransition, body),
    )
  }

  @Put('shares/:audience')
  @Header('Cache-Control', 'private, no-store')
  changeShare(
    @Param() params: unknown,
    @Body() body: unknown,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.packages.changeShare(
      actor,
      parse(productionPackageShareParams, params),
      parse(productionPackageShareChange, body),
    )
  }
}

function parse<Schema extends z.ZodType>(schema: Schema, input: unknown) {
  const parsed = schema.safeParse(input)
  if (!parsed.success) {
    throw new BadRequestException('Invalid Production package request')
  }
  return parsed.data
}
