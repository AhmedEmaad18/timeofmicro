import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  LeaveBalance,
  SyncJob,
  SyncJobStatus,
  SyncJobType,
} from '../entities/domain.entities';

@Injectable()
export class SyncService {
  constructor(
    @InjectRepository(LeaveBalance)
    private readonly balances: Repository<LeaveBalance>,
    @InjectRepository(SyncJob)
    private readonly jobs: Repository<SyncJob>,
  ) {}

  async realtimeRefresh(balanceId: string): Promise<LeaveBalance> {
    // In production this would call HCM, here we model by touching sync timestamp.
    const balance = await this.balances.findOneByOrFail({ id: balanceId });
    balance.lastSyncedAt = new Date();
    return this.balances.save(balance);
  }

  async handleWebhook(payload: {
    employeeId: string;
    locationId: string;
    leaveTypeId: string;
    totalDays: number;
    hcmVersion?: string;
  }): Promise<void> {
    const job = this.jobs.create({
      type: SyncJobType.SINGLE_EMPLOYEE,
      status: SyncJobStatus.PENDING,
      triggeredBy: 'webhook',
      payload,
      startedAt: new Date(),
    });
    await this.jobs.save(job);
    await this.applyIncomingBalance(payload);
    job.status = SyncJobStatus.COMPLETED;
    job.completedAt = new Date();
    await this.jobs.save(job);
  }

  async batchReconcile(incoming: Array<{ employeeId: string; locationId: string; leaveTypeId: string; totalDays: number; hcmVersion?: string }>): Promise<SyncJob> {
    const job = this.jobs.create({
      type: SyncJobType.FULL_BATCH,
      status: SyncJobStatus.RUNNING,
      triggeredBy: 'schedule',
      payload: { count: incoming.length },
      startedAt: new Date(),
    });
    await this.jobs.save(job);
    for (const row of incoming) {
      await this.applyIncomingBalance(row);
    }
    job.status = SyncJobStatus.COMPLETED;
    job.completedAt = new Date();
    return this.jobs.save(job);
  }

  async getLastStatus(): Promise<SyncJob | null> {
    return this.jobs.findOne({ where: {}, order: { startedAt: 'DESC' } });
  }

  private async applyIncomingBalance(payload: {
    employeeId: string;
    locationId: string;
    leaveTypeId: string;
    totalDays: number;
    hcmVersion?: string;
  }): Promise<LeaveBalance> {
    let balance = await this.balances.findOneBy({
      employeeId: payload.employeeId,
      locationId: payload.locationId,
      leaveTypeId: payload.leaveTypeId,
    });
    if (!balance) {
      balance = this.balances.create({
        ...payload,
        usedDays: 0,
        pendingDays: 0,
        lastSyncedAt: new Date(),
      });
      return this.balances.save(balance);
    }
    if (balance.hcmVersion && payload.hcmVersion && balance.hcmVersion >= payload.hcmVersion) {
      return balance;
    }
    balance.totalDays = payload.totalDays; // HCM wins
    balance.hcmVersion = payload.hcmVersion ?? balance.hcmVersion;
    balance.lastSyncedAt = new Date();
    return this.balances.save(balance);
  }
}
