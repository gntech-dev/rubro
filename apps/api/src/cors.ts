import type { NestFastifyApplication } from '@nestjs/platform-fastify';

export function configureCors(app: NestFastifyApplication) {
  app.enableCors({
    origin: true,
    methods: ['GET', 'HEAD', 'POST', 'PATCH'],
    credentials: true,
  });
}
