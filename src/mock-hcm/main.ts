import { NestFactory } from '@nestjs/core';
import { MockHcmModule } from './mock-hcm.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(MockHcmModule);
  await app.listen(3010);
}

void bootstrap();
