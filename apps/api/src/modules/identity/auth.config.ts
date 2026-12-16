import { accounts, sessions, users, verifications, type RubroDatabase } from '@rubro/database';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';

export interface CreateRubroAuthOptions {
  db: RubroDatabase;
  secret: string;
  baseURL: string;
}

export function createRubroAuth(options: CreateRubroAuthOptions) {
  return betterAuth({
    secret: options.secret,
    baseURL: options.baseURL,
    database: drizzleAdapter(options.db, {
      provider: 'pg',
      schema: {
        user: users,
        session: sessions,
        account: accounts,
        verification: verifications,
      },
    }),
    emailAndPassword: {
      enabled: true,
    },
  });
}
