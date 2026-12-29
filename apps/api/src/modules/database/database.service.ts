import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import {
  createDbClient,
  createRubroRepositories,
  type RubroDatabase,
  type RubroRepositories,
} from '@rubro/database';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly client: ReturnType<typeof createDbClient> | null;
  private readonly repos: RubroRepositories | null;
  private defaultCompanyUuid: string | null = null;

  constructor() {
    const databaseUrl = process.env.DATABASE_URL?.trim();
    if (databaseUrl) {
      this.client = createDbClient(databaseUrl);
      this.repos = createRubroRepositories(this.client.db);
    } else {
      this.client = null;
      this.repos = null;
    }
  }

  get mode(): 'postgresql' | 'in-memory' {
    return this.client ? 'postgresql' : 'in-memory';
  }

  get db(): RubroDatabase | null {
    return this.client?.db ?? null;
  }

  get repositories(): RubroRepositories | null {
    return this.repos;
  }

  /**
   * Resuelve un companyId compatible con la columna UUID de PostgreSQL.
   * Si se recibe 'default-company' o vacío, crea/obtiene la empresa por defecto.
   */
  async resolveCompanyId(companyId?: string): Promise<string> {
    const trimmed = companyId?.trim();
    const isUuid =
      trimmed !== undefined &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed);

    if (!this.repos) {
      return trimmed || 'default-company';
    }
    if (isUuid && trimmed) {
      return trimmed;
    }
    if (this.defaultCompanyUuid) {
      return this.defaultCompanyUuid;
    }
    const company = await this.repos.companies.ensureDefault();
    this.defaultCompanyUuid = company.id;
    return company.id;
  }

  async checkConnection(): Promise<{ mode: 'postgresql' | 'in-memory'; connected: boolean }> {
    if (!this.client) {
      return { mode: 'in-memory', connected: true };
    }
    try {
      await this.client.sql`SELECT 1`;
      return { mode: 'postgresql', connected: true };
    } catch {
      return { mode: 'postgresql', connected: false };
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      await this.client.close();
    }
  }
}
