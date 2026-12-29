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
