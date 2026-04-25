import { Body, Controller, Get, Post } from '@nestjs/common';
import { WebhookDto } from '../dto/request.dto';
import { SyncService } from '../services/sync.service';

@Controller('sync')
export class SyncController {
  constructor(private readonly syncService: SyncService) {}

  @Post('webhook')
  async webhook(@Body() body: WebhookDto) {
    await this.syncService.handleWebhook(body);
    return { ok: true };
  }

  @Post('batch')
  async batch(@Body() body: { rows: WebhookDto[] }) {
    return this.syncService.batchReconcile(body.rows ?? []);
  }

  @Get('status')
  status() {
    return this.syncService.getLastStatus();
  }
}
