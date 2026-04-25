import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { MockHcmModule } from '../src/mock-hcm/mock-hcm.module';

describe('Mock HCM server', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [MockHcmModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('supports balance and time-off endpoints', async () => {
    const bal = await request(app.getHttpServer())
      .get('/hcm/balance')
      .query({ employeeId: 'e1', locationId: 'l1', leaveTypeId: 'VAC' });
    expect(bal.status).toBe(200);
    const submit = await request(app.getHttpServer())
      .post('/hcm/time-off')
      .send({ employeeId: 'e1', locationId: 'l1', leaveTypeId: 'VAC', days: 2 });
    expect(submit.status).toBe(201);
  });

  it('supports silent failure mode and anniversary simulation', async () => {
    await request(app.getHttpServer()).post('/hcm/mode/silent-failure').send({ enabled: true });
    const submit = await request(app.getHttpServer())
      .post('/hcm/time-off')
      .send({ employeeId: 'e2', locationId: 'l1', leaveTypeId: 'VAC', days: 1 });
    expect(submit.body.status).toBe('accepted');
    const ann = await request(app.getHttpServer())
      .post('/hcm/simulate/anniversary')
      .send({ employeeId: 'e2', locationId: 'l1', leaveTypeId: 'VAC', grantDays: 5 });
    expect(ann.status).toBe(201);
  });
});
