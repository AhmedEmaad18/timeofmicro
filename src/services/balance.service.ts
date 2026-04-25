import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LeaveBalance } from '../entities/domain.entities';

@Injectable()
export class BalanceService {
  private readonly cache = new Map<string, LeaveBalance>();

  constructor(
    @InjectRepository(LeaveBalance)
    private readonly balances: Repository<LeaveBalance>,
  ) {}

  private key(employeeId: string, locationId: string, leaveTypeId: string): string {
    return `${employeeId}:${locationId}:${leaveTypeId}`;
  }

  getAvailable(balance: LeaveBalance): number {
    return balance.totalDays - balance.usedDays - balance.pendingDays;
  }

  async readFromLocalCache(employeeId: string, locationId: string, leaveTypeId: string): Promise<LeaveBalance> {
    const cacheKey = this.key(employeeId, locationId, leaveTypeId);
    const fromCache = this.cache.get(cacheKey);
    if (fromCache) {
      return fromCache;
    }
    const found = await this.balances.findOneBy({ employeeId, locationId, leaveTypeId });
    if (!found) throw new NotFoundException('Balance not found');
    this.cache.set(cacheKey, found);
    return found;
  }

  async withOptimisticRetry<T>(
    fn: () => Promise<T>,
    maxRetries = 3,
  ): Promise<T> {
    let lastErr: unknown;
    for (let i = 0; i < maxRetries; i++) {
      try {
        return await fn();
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr;
  }

  async incrementPendingHold(balanceId: string, amount: number): Promise<LeaveBalance> {
    return this.withOptimisticRetry(async () => {
      const current = await this.balances.findOneBy({ id: balanceId });
      if (!current) throw new NotFoundException('Balance not found');
      current.pendingDays += amount;
      const saved = await this.balances.save(current);
      this.cache.set(this.key(saved.employeeId, saved.locationId, saved.leaveTypeId), saved);
      return saved;
    });
  }

  async releasePendingHold(balanceId: string, amount: number): Promise<LeaveBalance> {
    return this.withOptimisticRetry(async () => {
      const current = await this.balances.findOneBy({ id: balanceId });
      if (!current) throw new NotFoundException('Balance not found');
      current.pendingDays = Math.max(0, current.pendingDays - amount);
      const saved = await this.balances.save(current);
      this.cache.set(this.key(saved.employeeId, saved.locationId, saved.leaveTypeId), saved);
      return saved;
    });
  }

  async movePendingToUsed(balanceId: string, amount: number): Promise<LeaveBalance> {
    return this.withOptimisticRetry(async () => {
      const current = await this.balances.findOneBy({ id: balanceId });
      if (!current) throw new NotFoundException('Balance not found');
      current.pendingDays = Math.max(0, current.pendingDays - amount);
      current.usedDays += amount;
      const saved = await this.balances.save(current);
      this.cache.set(this.key(saved.employeeId, saved.locationId, saved.leaveTypeId), saved);
      return saved;
    });
  }

  // TRD 9.1: after a 2xx submit we re-read HCM and verify expected deduction.
  validatePostHcmSubmission(localBefore: LeaveBalance, hcmAfterTotal: number, expectedDays: number): boolean {
    const expected = localBefore.totalDays - expectedDays;
    return Math.abs(hcmAfterTotal - expected) < 0.0001;
  }
}
