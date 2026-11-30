import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StaffOrmEntity } from './entities/staff.orm-entity';
import { IdentityRegistryClient } from '../patients/services/identity-registry.client';
import { StaffService } from './services/staff.service';
import { StaffController } from './controllers/staff.controller';

@Module({
  imports: [TypeOrmModule.forFeature([StaffOrmEntity])],
  controllers: [StaffController],
  providers: [StaffService, IdentityRegistryClient],
  exports: [StaffService],
})
export class StaffModule {}
