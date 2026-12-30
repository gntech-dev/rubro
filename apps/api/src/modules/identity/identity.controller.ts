import {
  BadRequestException,
  ForbiddenException,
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
  @ApiOperation({ summary: 'Crea el primer propietario de la instalación' })
  register(@Body() body: { name?: string; email?: string; password?: string }) {
    return this.authService.register(body);
  }

  @Post('members')
  @UseGuards(RbacGuard)
  @RequirePermission('users:manage')
  @ApiOperation({ summary: 'Agrega un usuario sin iniciar una sesión a su nombre' })
  async createMember(@Body() body: {
    name?: string; email?: string; password?: string; role?: CompanyRole; branchId?: string;
  }) {
    const actor = this.database.scope.getStore();
    if (!actor || actor.branchId) throw new ForbiddenException();
    const role = body?.role;
    if (!role || !COMPANY_ROLES.includes(role) || role === 'OWNER') throw new BadRequestException('Rol inválido.');
    const branchId = body.branchId;
    if (branchId !== undefined) {
      const branches = await this.database.repositories?.branches.listByCompany(actor.companyId);
      if (!branches?.some(branch => branch.isActive && branch.id === branchId) ||
          !['CASHIER', 'WAREHOUSE'].includes(role)) throw new BadRequestException('Sucursal o rol inválido.');
    }
    const created = await this.authService.register(body, { companyId: actor.companyId, role, branchId, noSession: true });
    return { user: created.user, role, branchId };
  }

  @Get('pos-settings')
  @UseGuards(RbacGuard)
  @RequirePermission('pos:operate')
  @ApiOperation({ summary: 'Consulta la modalidad fiscal de caja' })
  async posSettings() {
    const company = await this.getCompany();
    return { electronicInvoicingEnabled: company.electronicInvoicingEnabled };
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

  @Get('company')
  @UseGuards(RbacGuard)
  @RequirePermission('company:manage')
  @ApiOperation({ summary: 'Obtiene los datos fiscales de la empresa activa' })
  async getCompany() {
    const repos = this.database.repositories;
    if (!repos) {
      return {
        id: 'default-company',
        legalName: 'Rubro Demo SRL',
        tradeName: 'Rubro Demo SRL',
        taxId: '101000001',
        address: null,
        phone: null,
        email: null,
        logoUrl: null,
        taxRegime: 'ORDINARIO',
        electronicInvoicingEnabled: true,
        countryCode: 'DO',
        defaultCurrency: 'DOP',
        timezone: 'America/Santo_Domingo',
      };
    }
    return this.database.currentCompany();
  }

  @Post('company')
  @UseGuards(RbacGuard)
  @RequirePermission('company:manage')
  @ApiOperation({ summary: 'Actualiza los datos fiscales de la empresa activa' })
  async updateCompany(
    @Body()
    body: {
      electronicInvoicingEnabled?: boolean;
      legalName?: string;
      tradeName?: string;
      taxId?: string;
      address?: string | null;
      phone?: string | null;
      email?: string | null;
      logoUrl?: string | null;
      taxRegime?: 'ORDINARIO' | 'RST_INGRESOS' | 'RST_COMPRAS' | 'EXENTO';
      defaultCurrency?: 'DOP' | 'USD';
    },
  ) {
    const validRegimes = ['ORDINARIO', 'RST_INGRESOS', 'RST_COMPRAS', 'EXENTO'] as const;
    const taxRegime =
      body.taxRegime && validRegimes.includes(body.taxRegime) ? body.taxRegime : undefined;

    const cleanLogo =
      body.logoUrl === undefined
        ? undefined
        : body.logoUrl === null || body.logoUrl.trim() === ''
          ? null
          : body.logoUrl.trim();
    if (
      cleanLogo &&
      !/^(https?:\/\/|\/(?!\/))/i.test(cleanLogo)
    ) {
      throw new BadRequestException(
        'El logotipo debe ser una URL http(s):// válida o una ruta relativa que inicie con /.',
      );
    }

    const repos = this.database.repositories;
    if (!repos) {
      return {
        id: 'default-company',
        legalName: body.legalName?.trim() || 'Rubro Demo SRL',
        tradeName: body.tradeName?.trim() || body.legalName?.trim() || 'Rubro Demo SRL',
        taxId: body.taxId?.replace(/\D+/g, '') || '101000001',
        address: body.address === undefined ? null : body.address?.trim() || null,
        phone: body.phone === undefined ? null : body.phone?.trim() || null,
        email: body.email === undefined ? null : body.email?.trim() || null,
        logoUrl: cleanLogo ?? null,
        taxRegime: taxRegime ?? 'ORDINARIO',
        electronicInvoicingEnabled:
          typeof body.electronicInvoicingEnabled === 'boolean'
            ? body.electronicInvoicingEnabled
            : true,
        defaultCurrency: body.defaultCurrency === 'USD' ? 'USD' : 'DOP',
        timezone: 'America/Santo_Domingo',
      };
    }
    const current = await this.database.currentCompany();
    const updated = await repos.companies.update(current.id, {
      ...(typeof body.electronicInvoicingEnabled === 'boolean'
        ? { electronicInvoicingEnabled: body.electronicInvoicingEnabled }
        : {}),
      ...(body.legalName?.trim() ? { legalName: body.legalName.trim() } : {}),
      ...(body.tradeName !== undefined ? { tradeName: body.tradeName.trim() || null } : {}),
      ...(body.taxId?.trim() ? { taxId: body.taxId.replace(/\D+/g, '') } : {}),
      ...(body.address !== undefined ? { address: body.address?.trim() || null } : {}),
      ...(body.phone !== undefined ? { phone: body.phone?.trim() || null } : {}),
      ...(body.email !== undefined ? { email: body.email?.trim() || null } : {}),
      ...(cleanLogo !== undefined ? { logoUrl: cleanLogo } : {}),
      ...(taxRegime ? { taxRegime } : {}),
      ...(body.defaultCurrency === 'USD' || body.defaultCurrency === 'DOP'
        ? { defaultCurrency: body.defaultCurrency }
        : {}),
    });
    return updated ?? current;
  }

  @Get('branches')
  @UseGuards(RbacGuard)
  @RequirePermission('company:manage')
  @ApiOperation({ summary: 'Lista las sucursales de la empresa' })
  async listBranches() {
    const repos = this.database.repositories;
    if (!repos) {
      return [
        {
          id: 'main-branch',
          code: 'MAIN',
          name: 'Sucursal Principal',
          isMain: true,
          isActive: true,
        },
      ];
    }
    const company = await this.database.currentCompany();
    await repos.branches.ensureDefault(company.id);
    return repos.branches.listByCompany(company.id);
  }

  @Post('branches')
  @UseGuards(RbacGuard)
  @RequirePermission('company:manage')
  @ApiOperation({ summary: 'Crea una nueva sucursal' })
  async createBranch(@Body() body: { code?: string; name?: string; address?: string }) {
    const code = body.code?.trim().toUpperCase();
    const name = body.name?.trim();
    if (!code || !name) {
      throw new BadRequestException('Debe indicar código y nombre de la sucursal.');
    }
    const repos = this.database.repositories;
    if (!repos) {
      return {
        id: `branch-${code.toLowerCase()}`,
        code,
        name,
        address: body.address?.trim() || null,
        isMain: false,
        isActive: true,
      };
    }
    const company = await this.database.currentCompany();
    return repos.branches.create({
      companyId: company.id,
      code,
      name,
      address: body.address?.trim() || null,
      isMain: false,
      isActive: true,
    });
  }

  @Get('members')
  @UseGuards(RbacGuard)
  @RequirePermission('users:manage')
  @ApiOperation({ summary: 'Lista los usuarios y roles (memberships) de la empresa' })
  async listMembers() {
    const repos = this.database.repositories;
    if (!repos) {
      return [];
    }
    const company = await this.database.currentCompany();
    return repos.memberships.listByCompanyWithUsers(company.id);
  }

  @Get('audit-logs')
  @UseGuards(RbacGuard)
  @RequirePermission('audit:read')
  @ApiOperation({ summary: 'Consulta la bitácora de auditoría de la empresa' })
  async listAuditLogs() {
    const repos = this.database.repositories;
    if (!repos) {
      return [];
    }
    const company = await this.database.currentCompany();
    return repos.auditLogs.listByCompany(company.id, 100);
  }
}
