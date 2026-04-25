import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';
import { Employee } from './employee.entity';

@Entity('locations')
export class Location {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  externalId!: string;

  @Column()
  name!: string;
}

@Entity('leave_types')
export class LeaveType {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  code!: string;

  @Column()
  name!: string;

  @Column({ default: true })
  requiresApproval!: boolean;
}

@Entity('leave_balances')
@Unique(['employeeId', 'locationId', 'leaveTypeId'])
export class LeaveBalance {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  employeeId!: string;

  @Column()
  locationId!: string;

  @Column()
  leaveTypeId!: string;

  @Column('float')
  totalDays!: number;

  @Column('float', { default: 0 })
  usedDays!: number;

  @Column('float', { default: 0 })
  pendingDays!: number;

  @Column({ nullable: true })
  hcmVersion!: string | null;

  @Column({ type: 'datetime', nullable: true })
  lastSyncedAt!: Date | null;

  @VersionColumn()
  version!: number;
}

export enum RequestStatus {
  DRAFT = 'DRAFT',
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  HCM_SUBMITTED = 'HCM_SUBMITTED',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  CANCELLED = 'CANCELLED',
  HCM_FAILED = 'HCM_FAILED',
}

@Entity('time_off_requests')
export class TimeOffRequest {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  employeeId!: string;

  @Column()
  locationId!: string;

  @Column()
  leaveTypeId!: string;

  @Column({ type: 'date' })
  startDate!: string;

  @Column({ type: 'date' })
  endDate!: string;

  @Column('float')
  workingDays!: number;

  @Column({ type: 'text', nullable: true })
  notes!: string | null;

  @Column({ type: 'text' })
  status!: RequestStatus;

  @Column({ nullable: true })
  hcmReference!: string | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

@Entity('request_audit_log')
export class RequestAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  requestId!: string;

  @Column()
  actorId!: string;

  @Column()
  action!: string;

  @Column({ nullable: true })
  fromStatus!: string | null;

  @Column()
  toStatus!: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata!: Record<string, unknown> | null;

  @CreateDateColumn()
  createdAt!: Date;
}

export enum SyncJobType {
  FULL_BATCH = 'FULL_BATCH',
  INCREMENTAL = 'INCREMENTAL',
  SINGLE_EMPLOYEE = 'SINGLE_EMPLOYEE',
}

export enum SyncJobStatus {
  PENDING = 'PENDING',
  RUNNING = 'RUNNING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

@Entity('sync_jobs')
export class SyncJob {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'text' })
  type!: SyncJobType;

  @Column({ type: 'text' })
  status!: SyncJobStatus;

  @Column()
  triggeredBy!: string;

  @Column({ type: 'simple-json', nullable: true })
  payload!: Record<string, unknown> | null;

  @Column({ type: 'datetime', nullable: true })
  startedAt!: Date | null;

  @Column({ type: 'datetime', nullable: true })
  completedAt!: Date | null;

  @Column({ type: 'text', nullable: true })
  error!: string | null;
}

export const ENTITIES = [
  Employee,
  Location,
  LeaveType,
  LeaveBalance,
  TimeOffRequest,
  RequestAuditLog,
  SyncJob,
];
