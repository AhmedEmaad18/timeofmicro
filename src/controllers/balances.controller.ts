import { Controller, Get, Param, Query } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LeaveBalance } from '../entities/domain.entities';
import { SyncService } from '../services/sync.service';

@Controller('balances')
export class BalancesController {
  constructor(
    @InjectRepository(LeaveBalance)
    private readonly balances: Repository<LeaveBalance>,
    private readonly syncService: SyncService,
  ) {}

  @Get()
  async list(@Query('employee_id') employeeId?: string): Promise<LeaveBalance[]> {
    if (employeeId) {
      return this.balances.findBy({ employeeId });
    }
    return this.balances.find();
  }

  @Get(':id/refresh')
  async refresh(@Param('id') id: string): Promise<LeaveBalance> {
    return this.syncService.realtimeRefresh(id);
  }
}
