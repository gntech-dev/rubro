import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { CompanyRole } from '@rubro/core-domain';
import { DatabaseService } from '../database/database.service';

export interface AuthSessionView {
  token: string;
  expiresAt: string;
  user: {
    id: string;
    name: string;
    email: string;
  };
  companyId: string;
  role: CompanyRole;
  branchId?: string;
}

interface MemoryUserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  companyId: string;
  role: CompanyRole;
}

interface MemorySessionRecord {
  token: string;
  userId: string;
  expiresAt: number;
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = scryptSync(password, salt, 64);
  const stored = Buffer.from(keyHex, 'hex');
  if (derived.length !== stored.length) return false;
  return timingSafeEqual(derived, stored);
}

@Injectable()
export class AuthService {
  private readonly memoryUsers = new Map<string, MemoryUserRecord>();
  private readonly memoryUsersByEmail = new Map<string, string>();
  private readonly memorySessions = new Map<string, MemorySessionRecord>();

  constructor(
    @Inject(DatabaseService)
    private readonly database: DatabaseService,
  ) {}

  async register(body: {
    name?: string;
    email?: string;
    password?: string;
    companyName?: string;
    taxId?: string;
  }, invitation?: { companyId: string; role: CompanyRole; branchId?: string; noSession?: boolean }): Promise<AuthSessionView> {
    const name = body?.name?.trim();
    const email = body?.email?.trim().toLowerCase();
    const password = body?.password ?? '';

    if (!name || name.length < 2) {
      throw new BadRequestException('El nombre completo es obligatorio (mínimo 2 caracteres).');
    }
    if (!email || !email.includes('@')) {
      throw new BadRequestException('Debe proporcionar un correo electrónico válido.');
    }
    if (password.length < 8) {
      throw new BadRequestException('La contraseña debe tener al menos 8 caracteres.');
    }

    const passwordHash = hashPassword(password);
    const repos = this.database.repositories;

    if (repos) {
      const existing = await repos.auth.findUserByEmail(email);
      if (existing) {
        throw new ConflictException(`Ya existe una cuenta registrada con el correo ${email}.`);
      }

      const companyId = invitation?.companyId ?? await this.database.resolveCompanyId();
      const userId = randomUUID();
      const accountId = randomUUID();
      const token = randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

      const assignedRole = await repos.auth.createUserWithSession({
        companyId, invitedRole: invitation?.role, branchId: invitation?.branchId,
        user: {
          id: userId,
          name,
          email,
          emailVerified: false,
        },
        account: {
          id: accountId,
          accountId: email,
          providerId: 'credential',
          userId,
          password: passwordHash,
        },
        session: invitation?.noSession ? undefined : {
          id: randomUUID(),
          token,
          userId,
          expiresAt,
        },
      });

      if (!assignedRole) throw new ForbiddenException('Solicita acceso al administrador de la empresa.');

      return {
        token,
        expiresAt: expiresAt.toISOString(),
        user: { id: userId, name, email },
        companyId,
        role: assignedRole,
        branchId: invitation?.branchId,
      };
    }

    if (this.memoryUsersByEmail.has(email)) {
      throw new ConflictException(`Ya existe una cuenta registrada con el correo ${email}.`);
    }

    const userId = randomUUID();
    if (this.memoryUsers.size && !invitation) throw new ForbiddenException('Solicita acceso al administrador.');
    const assignedRole: CompanyRole = invitation?.role ?? 'OWNER';
    const user: MemoryUserRecord = {
      id: userId,
      name,
      email,
      passwordHash,
      companyId: 'default-company',
      role: assignedRole,
    };
    this.memoryUsers.set(userId, user);
    this.memoryUsersByEmail.set(email, userId);

    const token = randomBytes(32).toString('hex');
    const expiresAtMs = Date.now() + SESSION_TTL_MS;
    this.memorySessions.set(token, { token, userId, expiresAt: expiresAtMs });

    return {
      token,
      expiresAt: new Date(expiresAtMs).toISOString(),
      user: { id: user.id, name: user.name, email: user.email },
      companyId: user.companyId,
      role: user.role,
    };
  }

  async login(body: { email?: string; password?: string }): Promise<AuthSessionView> {
    const email = body?.email?.trim().toLowerCase();
    const password = body?.password ?? '';

    if (!email || !password) {
      throw new BadRequestException('Debe enviar correo electrónico y contraseña.');
    }

    const repos = this.database.repositories;
    if (repos) {
      const user = await repos.auth.findUserByEmail(email);
      if (!user) {
        throw new UnauthorizedException('Credenciales inválidas.');
      }

      const account = await repos.auth.findCredentialAccount(user.id);
      if (!account?.password || !verifyPassword(password, account.password)) {
        throw new UnauthorizedException('Credenciales inválidas.');
      }

      const membership = await repos.memberships.activeForUser(user.id);
      if (!membership) throw new UnauthorizedException('Se requiere una membresía activa y única.');
      const { companyId, role } = membership;
      const token = randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

      await repos.auth.createSession({
        id: randomUUID(),
        token,
        userId: user.id,
        expiresAt,
      });

      return {
        token,
        expiresAt: expiresAt.toISOString(),
        user: { id: user.id, name: user.name, email: user.email },
        companyId,
        branchId: membership.branchId ?? undefined,
        role,
      };
    }

    const userId = this.memoryUsersByEmail.get(email);
    const user = userId ? this.memoryUsers.get(userId) : undefined;
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new UnauthorizedException('Credenciales inválidas.');
    }

    const token = randomBytes(32).toString('hex');
    const expiresAtMs = Date.now() + SESSION_TTL_MS;
    this.memorySessions.set(token, { token, userId: user.id, expiresAt: expiresAtMs });

    return {
      token,
      expiresAt: new Date(expiresAtMs).toISOString(),
      user: { id: user.id, name: user.name, email: user.email },
      companyId: user.companyId,
      role: user.role,
    };
  }

  async getSession(token?: string | null): Promise<AuthSessionView | null> {
    const cleanToken = token?.trim();
    if (!cleanToken) return null;

    const repos = this.database.repositories;
    if (repos) {
      const session = await repos.auth.findSessionByToken(cleanToken);
      if (!session || session.expiresAt.getTime() < Date.now()) {
        return null;
      }

      const user = await repos.auth.findUserById(session.userId);
      if (!user) return null;

      const membership = await repos.memberships.activeForUser(user.id);
      if (!membership) return null;
      const { companyId, role } = membership;
      return {
        token: session.token,
        expiresAt: session.expiresAt.toISOString(),
        user: { id: user.id, name: user.name, email: user.email },
        companyId,
        branchId: membership.branchId ?? undefined,
        role,
      };
    }

    const session = this.memorySessions.get(cleanToken);
    if (!session || session.expiresAt < Date.now()) {
      return null;
    }
    const user = this.memoryUsers.get(session.userId);
    if (!user) return null;

    return {
      token: session.token,
      expiresAt: new Date(session.expiresAt).toISOString(),
      user: { id: user.id, name: user.name, email: user.email },
      companyId: user.companyId,
      role: user.role,
    };
  }

  async logout(token?: string | null): Promise<{ ok: true }> {
    const cleanToken = token?.trim();
    if (!cleanToken) return { ok: true };

    const repos = this.database.repositories;
    if (repos) {
      await repos.auth.deleteSessionByToken(cleanToken);
      return { ok: true };
    }

    this.memorySessions.delete(cleanToken);
    return { ok: true };
  }

  extractTokenFromHeaders(headers?: Record<string, string | string[] | undefined>): string | null {
    const rawAuth = headers?.authorization;
    const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
    if (authHeader?.toLowerCase().startsWith('bearer ')) {
      return authHeader.slice(7).trim() || null;
    }
    const rawCookie = headers?.cookie;
    const cookieHeader = Array.isArray(rawCookie) ? rawCookie[0] : rawCookie;
    if (cookieHeader) {
      const match = cookieHeader.match(/(?:^|;\s*)rubro_session=([^;]+)/);
      if (match?.[1]) {
        return decodeURIComponent(match[1]);
      }
    }
    return null;
  }
}
