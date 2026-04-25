import {
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BalanceService } from './balance.service';
import {
  LeaveBalance,
  LeaveType,
  RequestAuditLog,
  RequestStatus,
  TimeOffRequest,
} from '../entities/domain.entities';
import { CreateRequestDto } from '../dto/request.dto';

@Injectable()
export class RequestService {
  constructor(
    @InjectRepository(TimeOffRequest)
    private readonly requests: Repository<TimeOffRequest>,
    @InjectRepository(RequestAuditLog)
    private readonly audits: Repository<RequestAuditLog>,
    @InjectRepository(LeaveType)
    private readonly leaveTypes: Repository<LeaveType>,
    @InjectRepository(LeaveBalance)
    private readonly balances: Repository<LeaveBalance>,
    private readonly balanceService: BalanceService,
  ) {}

  async createAndSubmit(dto: CreateRequestDto, actorId: string): Promise<TimeOffRequest> {
    const leaveType = await this.leaveTypes.findOneByOrFail({ id: dto.leaveTypeId });
    const workingDays = this.computeWorkingDays(dto.startDate, dto.endDate);
    const balance = await this.balanceService.readFromLocalCache(dto.employeeId, dto.locationId, dto.leaveTypeId);
    if (this.balanceService.getAvailable(balance) < workingDays) {
      throw new UnprocessableEntityException({
        error: {
          code: 'INSUFFICIENT_BALANCE',
          message: `Requested ${workingDays} days; only ${this.balanceService.getAvailable(balance)} available.`,
        },
      });
    }

    // Saga 8.3 step 1: create request in HCM_SUBMITTED or pending approval.
    const status = leaveType.requiresApproval
      ? RequestStatus.PENDING_APPROVAL
      : RequestStatus.HCM_SUBMITTED;
    let req = this.requests.create({
      ...dto,
      workingDays,
      notes: dto.notes ?? null,
      status,
    });
    req = await this.requests.save(req);

    // Saga 8.3 step 2: increment pending hold.
    await this.balanceService.incrementPendingHold(balance.id, workingDays);

    if (leaveType.requiresApproval) {
      await this.writeAudit(req.id, actorId, 'submit_for_approval', null, RequestStatus.PENDING_APPROVAL);
      return req;
    }

    // Saga 8.3 step 3: stand-in HCM submit with deterministic success.
    const approved = true;
    if (approved) {
      req.status = RequestStatus.APPROVED;
      await this.balanceService.movePendingToUsed(balance.id, workingDays);
      await this.writeAudit(req.id, actorId, 'auto_approve', RequestStatus.HCM_SUBMITTED, RequestStatus.APPROVED);
      return this.requests.save(req);
    }

    req.status = RequestStatus.REJECTED;
    await this.balanceService.releasePendingHold(balance.id, workingDays);
    await this.writeAudit(req.id, actorId, 'hcm_reject', RequestStatus.HCM_SUBMITTED, RequestStatus.REJECTED);
    return this.requests.save(req);
  }

  async cancel(id: string, actorId: string): Promise<TimeOffRequest> {
    const req = await this.requests.findOneByOrFail({ id });
    if ([RequestStatus.DRAFT, RequestStatus.PENDING_APPROVAL].includes(req.status)) {
      req.status = RequestStatus.CANCELLED;
      const bal = await this.balances.findOneByOrFail({
        employeeId: req.employeeId,
        locationId: req.locationId,
        leaveTypeId: req.leaveTypeId,
      });
      await this.balanceService.releasePendingHold(bal.id, req.workingDays);
      await this.writeAudit(req.id, actorId, 'cancel', RequestStatus.PENDING_APPROVAL, RequestStatus.CANCELLED);
    }
    return this.requests.save(req);
  }

  async approve(id: string, actorId: string): Promise<TimeOffRequest> {
    const req = await this.requests.findOneByOrFail({ id });
    req.status = RequestStatus.APPROVED;
    const bal = await this.balances.findOneByOrFail({
      employeeId: req.employeeId,
      locationId: req.locationId,
      leaveTypeId: req.leaveTypeId,
    });
    await this.balanceService.movePendingToUsed(bal.id, req.workingDays);
    await this.writeAudit(req.id, actorId, 'approve', RequestStatus.PENDING_APPROVAL, RequestStatus.APPROVED);
    return this.requests.save(req);
  }

  async reject(id: string, actorId: string): Promise<TimeOffRequest> {
    const req = await this.requests.findOneByOrFail({ id });
    req.status = RequestStatus.REJECTED;
    const bal = await this.balances.findOneByOrFail({
      employeeId: req.employeeId,
      locationId: req.locationId,
      leaveTypeId: req.leaveTypeId,
    });
    await this.balanceService.releasePendingHold(bal.id, req.workingDays);
    await this.writeAudit(req.id, actorId, 'reject', RequestStatus.PENDING_APPROVAL, RequestStatus.REJECTED);
    return this.requests.save(req);
  }

  list(): Promise<TimeOffRequest[]> {
    return this.requests.find({ order: { createdAt: 'DESC' } });
  }

  detail(id: string): Promise<TimeOffRequest | null> {
    return this.requests.findOneBy({ id });
  }

  computeWorkingDays(startDate: string, endDate: string): number {
    let days = 0;
    const start = new Date(startDate);
    const end = new Date(endDate);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const dow = d.getDay();
      if (dow !== 0 && dow !== 6) days += 1;
    }
    return days;
  }

  private async writeAudit(
    requestId: string,
    actorId: string,
    action: string,
    fromStatus: RequestStatus | null,
    toStatus: RequestStatus,
  ): Promise<void> {
    await this.audits.save(
      this.audits.create({
        requestId,
        actorId,
        action,
        fromStatus,
        toStatus,
      }),
    );
  }
}
