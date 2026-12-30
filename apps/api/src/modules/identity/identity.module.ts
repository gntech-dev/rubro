import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { CompanyScopeInterceptor } from './company-scope.interceptor';
import { AuthService } from './auth.service';
import { IdentityController } from './identity.controller';
import { RbacGuard } from './rbac.guard';

@Global()
@Module({
  controllers: [IdentityController],
  providers: [AuthService, RbacGuard, { provide: APP_INTERCEPTOR, useClass: CompanyScopeInterceptor }],
  exports: [AuthService, RbacGuard],
})
export class IdentityModule {}
