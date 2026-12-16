import { createRubroWorkers, parseRedisConnection, RUBRO_QUEUE_NAMES } from './queues.js';

export function startWorkerRuntime() {
  const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';
  const connection = parseRedisConnection(redisUrl);
  const workers = createRubroWorkers(connection);

  console.log(
    `[rubro-worker] Colas registradas: ${Object.values(RUBRO_QUEUE_NAMES).join(', ')}`,
  );

  const shutdown = async (signal: string) => {
    console.log(`[rubro-worker] Cerrando workers (${signal})...`);
    await Promise.all(workers.map((worker) => worker.close()));
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  return workers;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  startWorkerRuntime();
}
