import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Inject,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  COMPANY_ROLES,
  ROLE_PERMISSIONS,
  hasPermission,
  type CompanyRole,
  type Permission,
} from '@rubro/core-domain';
import { DatabaseService } from '../database/database.service';
import { AuthService } from './auth.service';
import { RequirePermission } from './rbac.decorator';
import { RbacGuard } from './rbac.guard';

@ApiTags('identity')
@Controller('v1/identity')
export class IdentityController {
  constructor(
    @Inject(DatabaseService)
    private readonly database: DatabaseService,
    @Inject(AuthService)
    private readonly authService: AuthService,
  ) {}

  @Post('auth/register')
  @ApiOperation({ summary: 'Registra un nuevo usuario administrador con contraseña cifrada (scrypt)' })
  register(
    @Body()
    body: {
      name?: string;
      email?: string;
      password?: string;
      companyName?: string;
      taxId?: string;
    },
  ) {
    return this.authService.register(body);
  }

  @Post('auth/login')
  @ApiOperation({ summary: 'Inicia sesión y crea un token de sesión persistido' })
  login(@Body() body: { email?: string; password?: string }) {
    return this.authService.login(body);
  }

  @Get('auth/me')
  @ApiOperation({ summary: 'Obtiene la sesión autenticada actual' })
  async me(@Headers() headers: Record<string, string | string[] | undefined>) {
    const token = this.authService.extractTokenFromHeaders(headers);
    const session = await this.authService.getSession(token);
    if (!session) {
      throw new UnauthorizedException('Sesión no válida o expirada.');
    }
    return session;
  }

  @Post('auth/logout')
  @ApiOperation({ summary: 'Cierra y revoca la sesión autenticada actual' })
  logout(@Headers() headers: Record<string, string | string[] | undefined>) {
    const token = this.authService.extractTokenFromHeaders(headers);
    return this.authService.logout(token);
  }

  @Get('roles')
  @ApiOperation({ summary: 'Lista los roles RBAC y la matriz de permisos de Rubro' })
  listRoles() {
    return {
      roles: COMPANY_ROLES,
      permissions: ROLE_PERMISSIONS,
    };
  }

  @Get('auth-status')
  @ApiOperation({ summary: 'Consulta el estado de Better Auth, base de datos y modo RBAC' })
  getAuthStatus() {
    return {
      provider: 'better-auth',
      emailAndPassword: true,
      databaseMode: this.database.mode,
      enforceAuth: process.env.RUBRO_ENFORCE_AUTH === 'true',
      authSecretConfigured: Boolean(process.env.BETTER_AUTH_SECRET),
    };
  }

  @Post('check-permission')
  @ApiOperation({ summary: 'Verifica si un rol RBAC posee un permiso específico' })
  checkPermission(@Body() body: { role?: string; permission?: string }) {
    if (!body?.role || !body?.permission) {
      throw new BadRequestException('Debe enviar role y permission.');
    }
    const role = body.role.trim().toUpperCase() as CompanyRole;
    if (!COMPANY_ROLES.includes(role)) {
      throw new BadRequestException(`Rol inválido: ${body.role}`);
    }
    const permission = body.permission.trim() as Permission;
    return {
      role,
      permission,
      allowed: hasPermission(role, permission),
    };
  }

  @Get('protected-audit')
  @UseGuards(RbacGuard)
  @RequirePermission('audit:read')
  @ApiOperation({ summary: 'Endpoint protegido de ejemplo que exige permiso audit:read' })
  getProtectedAuditStatus() {
    return {
      ok: true,
      permission: 'audit:read',
      message: 'Acceso autorizado al registro de auditoría.',
    };
  }
}
