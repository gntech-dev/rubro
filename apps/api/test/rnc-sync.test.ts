import { afterEach, expect, it, vi } from 'vitest';
import { DgiiRncRegistryService } from '../src/modules/fiscal/dgii-rnc-registry.service';
import type { DatabaseService } from '../src/modules/database/database.service';

afterEach(() => { vi.unstubAllGlobals(); });

function sync(zip: string) {
  vi.stubGlobal('fetch', async () => new Response(Buffer.from(zip, 'base64')));
  const upsertBatch = vi.fn(async () => {
    // The small ZIP exits while the last database write is still pending.
    await new Promise(resolve => setTimeout(resolve, 150));
  });
  const registry = new DgiiRncRegistryService({
    repositories: { dgiiTaxpayers: { count: async () => upsertBatch.mock.calls.length, upsertBatch } },
  } as unknown as DatabaseService);
  registry.startRemoteSync();
  return registry;
}

it('finishes after unzip closes during the last batch, then accepts a new sync', async () => {
  const zip = 'UEsDBBQAAAAAAHJCnl2wSCbiVwAAAFcAAAAIAAAAdGVzdC50eHQxMDEwMDAwMDF8UlVCUk8gREVNTyBTUkx8UlVCUk98U0VSVklDSU9TfHx8fHwwMS8wMS8yMDIwfEFDVElWT3xOT1JNQUwKSU5WQUxJRHxTS0lQfFJPVwpQSwECFAMUAAAAAAByQp5dsEgm4lcAAABXAAAACAAAAAAAAAAAAAAAgAEAAAAAdGVzdC50eHRQSwUGAAAAAAEAAQA2AAAAfQAAAAAA';
  const registry = sync(zip);
  const completed = async () => expect(await registry.getSyncStatus()).toMatchObject({
    state: 'completed', processed: 2, imported: 1, skipped: 1, finishedAt: expect.any(String),
  });
  await vi.waitFor(completed, { timeout: 1800 });
  registry.startRemoteSync();
  await vi.waitFor(completed, { timeout: 1800 });
});

it('reports a corrupt ZIP as failed', async () => {
  const registry = sync('YmFk');
  await vi.waitFor(async () => expect(await registry.getSyncStatus()).toMatchObject({
    state: 'failed', finishedAt: expect.any(String),
  }));
});
