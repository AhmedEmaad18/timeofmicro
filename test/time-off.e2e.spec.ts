import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { Repository } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  LeaveBalance,
  LeaveType,
  RequestStatus,
  TimeOffRequest,
} from '../src/entities/domain.entities';
import { Employee } from '../src/entities/employee.entity';

describe('Time Off scenarios', () => {
  let app: INestApplication;
  let leaveTypes: Repository<LeaveType>;
  let balances: Repository<LeaveBalance>;
  let employees: Repository<Employee>;
  let requestsRepo: Repository<TimeOffRequest>;
  let seeded = { employeeId: '', locationId: 'loc-1', leaveTypeId: '' };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    leaveTypes = moduleRef.get(getRepositoryToken(LeaveType));
    balances = moduleRef.get(getRepositoryToken(LeaveBalance));
    employees = moduleRef.get(getRepositoryToken(Employee));
    requestsRepo = moduleRef.get(getRepositoryToken(TimeOffRequest));

    const e = await employees.save(
      employees.create({ externalId: 'E1', name: 'Emp One', email: 'e1@test.local' }),
    );
    const lt = await leaveTypes.save(
      leaveTypes.create({ code: 'VACATION', name: 'Vacation', requiresApproval: false }),
    );
    await balances.save(
      balances.create({
        employeeId: e.id,
        locationId: seeded.locationId,
        leaveTypeId: lt.id,
        totalDays: 10,
        usedDays: 0,
        pendingDays: 0,
        hcmVersion: '1',
      }),
    );
    seeded = { employeeId: e.id, locationId: seeded.locationId, leaveTypeId: lt.id };
  });

  afterAll(async () => {
    await app.close();
  });

  it('1 happy path create request approved', async () => {
    const res = await request(app.getHttpServer()).post('/requests').send({
      ...seeded,
      startDate: '2026-05-04',
      endDate: '2026-05-05',
    });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe(RequestStatus.APPROVED);
  });

  it('2 insufficient balance returns 422', async () => {
    const res = await request(app.getHttpServer()).post('/requests').send({
      ...seeded,
      startDate: '2026-05-01',
      endDate: '2026-06-30',
    });
    expect(res.status).toBe(422);
  });

  it('3 list balances endpoint works', async () => {
    const res = await request(app.getHttpServer()).get('/balances');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('4 refresh balance path', async () => {
    const one = await balances.findOneByOrFail({ employeeId: seeded.employeeId });
    const res = await request(app.getHttpServer()).get(`/balances/${one.id}/refresh`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(one.id);
  });

  it('5 pending approval then cancel releases hold', async () => {
    const lt = await leaveTypes.save(
      leaveTypes.create({ code: 'SICK', name: 'Sick', requiresApproval: true }),
    );
    await balances.save(
      balances.create({
        employeeId: seeded.employeeId,
        locationId: seeded.locationId,
        leaveTypeId: lt.id,
        totalDays: 5,
        usedDays: 0,
        pendingDays: 0,
      }),
    );
    const create = await request(app.getHttpServer()).post('/requests').send({
      employeeId: seeded.employeeId,
      locationId: seeded.locationId,
      leaveTypeId: lt.id,
      startDate: '2026-05-06',
      endDate: '2026-05-06',
    });
    expect(create.body.status).toBe(RequestStatus.PENDING_APPROVAL);
    const cancel = await request(app.getHttpServer()).patch(`/requests/${create.body.id}/cancel`);
    expect(cancel.status).toBe(200);
    expect(cancel.body.status).toBe(RequestStatus.CANCELLED);
  });

  it('6 manager approve path', async () => {
    const req = await requestsRepo.findOneByOrFail({ status: RequestStatus.PENDING_APPROVAL });
    const res = await request(app.getHttpServer()).patch(`/requests/${req.id}/approve`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe(RequestStatus.APPROVED);
  });

  it('7 manager reject path', async () => {
    const lt = await leaveTypes.save(
      leaveTypes.create({ code: 'PERSONAL', name: 'Personal', requiresApproval: true }),
    );
    await balances.save(
      balances.create({
        employeeId: seeded.employeeId,
        locationId: seeded.locationId,
        leaveTypeId: lt.id,
        totalDays: 3,
        usedDays: 0,
        pendingDays: 0,
      }),
    );
    const create = await request(app.getHttpServer()).post('/requests').send({
      employeeId: seeded.employeeId,
      locationId: seeded.locationId,
      leaveTypeId: lt.id,
      startDate: '2026-05-08',
      endDate: '2026-05-08',
    });
    const res = await request(app.getHttpServer()).patch(`/requests/${create.body.id}/reject`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe(RequestStatus.REJECTED);
  });

  it('8 webhook sync updates total', async () => {
    const res = await request(app.getHttpServer()).post('/sync/webhook').send({
      employeeId: seeded.employeeId,
      locationId: seeded.locationId,
      leaveTypeId: seeded.leaveTypeId,
      totalDays: 25,
      hcmVersion: '99',
    });
    expect(res.status).toBe(201);
  });

  it('9 batch sync endpoint returns job', async () => {
    const res = await request(app.getHttpServer()).post('/sync/batch').send({
      rows: [
        {
          employeeId: seeded.employeeId,
          locationId: seeded.locationId,
          leaveTypeId: seeded.leaveTypeId,
          totalDays: 24,
          hcmVersion: '100',
        },
      ],
    });
    expect(res.status).toBe(201);
    expect(res.body.type).toBe('FULL_BATCH');
  });

  it('10 sync status endpoint returns latest job', async () => {
    const res = await request(app.getHttpServer()).get('/sync/status');
    expect(res.status).toBe(200);
    expect(res.body).toBeTruthy();
  });
});
