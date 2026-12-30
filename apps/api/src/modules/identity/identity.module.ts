import { Global, Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { IdentityController } from './identity.controller';
import { RbacGuard } from './rbac.guard';

@Global()
@Module({
  controllers: [IdentityController],
  providers: [AuthService, RbacGuard],
  exports: [AuthService, RbacGuard],
})
export class IdentityModule {}
