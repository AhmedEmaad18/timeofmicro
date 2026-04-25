import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { BalancesController } from './controllers/balances.controller';
import { RequestsController } from './controllers/requests.controller';
import { SyncController } from './controllers/sync.controller';
import { ENTITIES } from './entities/domain.entities';
import { BalanceService } from './services/balance.service';
import { RequestService } from './services/request.service';
import { SyncService } from './services/sync.service';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    TypeOrmModule.forRoot({
      type: 'better-sqlite3',
      database: 'time-off.db',
      entities: ENTITIES,
      synchronize: true,
      prepareDatabase: (db) => {
        db.pragma('journal_mode = WAL');
        db.pragma('synchronous = NORMAL');
      },
    }),
    TypeOrmModule.forFeature(ENTITIES),
  ],
  controllers: [BalancesController, RequestsController, SyncController],
  providers: [BalanceService, RequestService, SyncService],
})
export class AppModule {}
