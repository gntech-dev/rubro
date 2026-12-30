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
import { AuthService } from './auth.service';
import { REQUIRED_PERMISSION_KEY } from './rbac.decorator';

@Injectable()
export class RbacGuard implements CanActivate {
  constructor(
    @Inject(Reflector)
    private readonly reflector: Reflector,
    @Inject(AuthService)
    private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermission = this.reflector.getAllAndOverride<Permission | undefined>(
      REQUIRED_PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredPermission) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<{
        actorUserId?: string;
        actorScope?: { companyId: string; branchId?: string };
        actorRole?: CompanyRole;
        actorUserName?: string;
        headers?: Record<string, string | string[] | undefined>;
      }>();

    const enforceAuth = process.env.RUBRO_ENFORCE_AUTH === 'true';

    // 1. Verificar sesión real (Bearer token o cookie rubro_session)
    const token = this.authService.extractTokenFromHeaders(request.headers);
    if (token) {
      const session = await this.authService.getSession(token);
      if (session) {
        if (!hasPermission(session.role, requiredPermission)) {
          throw new ForbiddenException(
            `El rol ${session.role} no tiene el permiso requerido (${requiredPermission}).`,
          );
        }
        request.actorScope = { companyId: session.companyId, branchId: session.branchId };
        request.actorUserId = session.user.id;
        request.actorRole = session.role;
        request.actorUserName = session.user.name;
        return true;
      }
    }

    // 2. Cuando RUBRO_ENFORCE_AUTH=true, exigir SIEMPRE sesión real (nunca permitir bypass por header)
    if (enforceAuth) {
      throw new UnauthorizedException(
        'Autenticación requerida: inicie sesión en /v1/identity/auth/login o proporcione un token Bearer válido.',
      );
    }

    // 3. Fallback por encabezado x-rubro-role solo en desarrollo/tests sin RUBRO_ENFORCE_AUTH
    const rawRole = request.headers?.['x-rubro-role'];
    const roleHeader = Array.isArray(rawRole) ? rawRole[0] : rawRole;
    if (!roleHeader) {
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

    request.actorRole = normalizedRole;
    request.actorUserName = normalizedRole;
    return true;
  }
}
