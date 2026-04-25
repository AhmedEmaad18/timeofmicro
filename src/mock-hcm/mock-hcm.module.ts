import { Body, Controller, Get, Module, Post, Query } from '@nestjs/common';

type Key = string;
type Balance = { totalDays: number; version: number };

const store = new Map<Key, Balance>();
let silentFailure = false;
const key = (e: string, l: string, t: string) => `${e}:${l}:${t}`;

@Controller('hcm')
class HcmController {
  @Get('balance')
  balance(
    @Query('employeeId') employeeId: string,
    @Query('locationId') locationId: string,
    @Query('leaveTypeId') leaveTypeId: string,
  ) {
    const k = key(employeeId, locationId, leaveTypeId);
    if (!store.has(k)) store.set(k, { totalDays: 20, version: 1 });
    return store.get(k);
  }

  @Post('time-off')
  timeOff(@Body() body: { employeeId: string; locationId: string; leaveTypeId: string; days: number }) {
    const k = key(body.employeeId, body.locationId, body.leaveTypeId);
    if (!store.has(k)) store.set(k, { totalDays: 20, version: 1 });
    const bal = store.get(k)!;
    if (bal.totalDays < body.days) return { status: 'rejected', reason: 'INSUFFICIENT_BALANCE' };
    if (!silentFailure) {
      bal.totalDays -= body.days;
      bal.version += 1;
      store.set(k, bal);
    }
    return { status: 'accepted', reference: `hcm_${Date.now()}` };
  }

  @Get('batch')
  batch(@Query('page') page = '1', @Query('size') size = '1000') {
    const rows = [...store.entries()].map(([k, v]) => {
      const [employeeId, locationId, leaveTypeId] = k.split(':');
      return { employeeId, locationId, leaveTypeId, totalDays: v.totalDays, hcmVersion: `${v.version}` };
    });
    return { page: Number(page), size: Number(size), rows };
  }

  @Post('simulate/anniversary')
  anniversary(@Body() body: { employeeId: string; locationId: string; leaveTypeId: string; grantDays: number }) {
    const k = key(body.employeeId, body.locationId, body.leaveTypeId);
    if (!store.has(k)) store.set(k, { totalDays: 20, version: 1 });
    const bal = store.get(k)!;
    bal.totalDays += body.grantDays;
    bal.version += 1;
    store.set(k, bal);
    return { ok: true, hcmVersion: `${bal.version}` };
  }

  @Post('mode/silent-failure')
  setSilent(@Body() body: { enabled: boolean }) {
    silentFailure = body.enabled;
    return { ok: true, silentFailure };
  }
}

@Module({
  controllers: [HcmController],
})
export class MockHcmModule {}
