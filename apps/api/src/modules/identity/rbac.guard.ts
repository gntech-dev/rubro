import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { COMPANY_ROLES, hasPermission, type CompanyRole, type Permission } from '@rubro/core-domain';
import { REQUIRED_PERMISSION_KEY } from './rbac.decorator';

@Injectable()
export class RbacGuard implements CanActivate {
  constructor(
    @Inject(Reflector)
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermission = this.reflector.getAllAndOverride<Permission | undefined>(
      REQUIRED_PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredPermission) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ headers?: Record<string, string | string[] | undefined> }>();
    const rawRole = request.headers?.['x-rubro-role'];
    const roleHeader = Array.isArray(rawRole) ? rawRole[0] : rawRole;
    const enforceAuth = process.env.RUBRO_ENFORCE_AUTH === 'true';

    if (!roleHeader) {
      if (enforceAuth) {
        throw new UnauthorizedException(
          'Autenticación requerida: proporcione una sesión Better Auth o el encabezado x-rubro-role.',
        );
      }
      return true;
    }

    const normalizedRole = roleHeader.trim().toUpperCase() as CompanyRole;
    if (!COMPANY_ROLES.includes(normalizedRole)) {
      throw new ForbiddenException(`Rol no reconocido: ${roleHeader}`);
    }

    if (!hasPermission(normalizedRole, requiredPermission)) {
      throw new ForbiddenException(
        `El rol ${normalizedRole} no tiene el permiso requerido (${requiredPermission}).`,
      );
    }

    return true;
  }
}
