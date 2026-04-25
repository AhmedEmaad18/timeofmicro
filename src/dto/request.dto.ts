import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { RequestStatus } from '../entities/domain.entities';

export class CreateRequestDto {
  @IsUUID()
  employeeId!: string;

  @IsUUID()
  locationId!: string;

  @IsUUID()
  leaveTypeId!: string;

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class ListRequestQueryDto {
  @IsOptional()
  @IsEnum(RequestStatus)
  status?: RequestStatus;

  @IsOptional()
  @IsUUID()
  employeeId?: string;
}

export class WebhookDto {
  @IsUUID()
  employeeId!: string;

  @IsUUID()
  locationId!: string;

  @IsUUID()
  leaveTypeId!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  totalDays!: number;

  @IsOptional()
  @IsString()
  hcmVersion?: string;
}
