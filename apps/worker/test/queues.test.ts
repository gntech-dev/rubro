import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BULLMQ_JOB_OPTIONS,
  parseRedisConnection,
  RUBRO_QUEUE_NAMES,
} from '../src/queues.js';

describe('@rubro/worker queues', () => {
  it('exposes expected domain queue names and exponential backoff', () => {
    expect(Object.values(RUBRO_QUEUE_NAMES)).toEqual([
      'ecf-dispatch',
      'statutory-reports',
      'pdf-rendering',
      'alerts',
    ]);
    expect(DEFAULT_BULLMQ_JOB_OPTIONS.attempts).toBe(5);
    expect(DEFAULT_BULLMQ_JOB_OPTIONS.backoff).toEqual({
      type: 'exponential',
      delay: 5000,
    });
  });

  it('parses Redis connection URLs cleanly', () => {
    const conn = parseRedisConnection('redis://default:secret@redis.internal:6380/2');
    expect(conn).toMatchObject({
      host: 'redis.internal',
      port: 6380,
      username: 'default',
      password: 'secret',
      db: 2,
      maxRetriesPerRequest: null,
    });
  });
});
