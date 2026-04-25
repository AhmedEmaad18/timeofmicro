import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { CreateRequestDto, ListRequestQueryDto } from '../dto/request.dto';
import { RequestService } from '../services/request.service';

@Controller('requests')
export class RequestsController {
  constructor(private readonly requestService: RequestService) {}

  @Get()
  list(@Query() _query: ListRequestQueryDto) {
    return this.requestService.list();
  }

  @Post()
  create(@Body() dto: CreateRequestDto, @Req() req: { headers: Record<string, string> }) {
    return this.requestService.createAndSubmit(dto, req.headers['x-actor-id'] ?? 'employee');
  }

  @Get(':id')
  detail(@Param('id') id: string) {
    return this.requestService.detail(id);
  }

  @Patch(':id/cancel')
  cancel(@Param('id') id: string, @Req() req: { headers: Record<string, string> }) {
    return this.requestService.cancel(id, req.headers['x-actor-id'] ?? 'employee');
  }

  @Patch(':id/approve')
  approve(@Param('id') id: string, @Req() req: { headers: Record<string, string> }) {
    return this.requestService.approve(id, req.headers['x-actor-id'] ?? 'manager');
  }

  @Patch(':id/reject')
  reject(@Param('id') id: string, @Req() req: { headers: Record<string, string> }) {
    return this.requestService.reject(id, req.headers['x-actor-id'] ?? 'manager');
  }
}
