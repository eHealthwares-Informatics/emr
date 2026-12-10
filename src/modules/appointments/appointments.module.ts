import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppointmentOrmEntity } from './entities/appointment.orm-entity';
import { AppointmentsService } from './services/appointments.service';
import { AppointmentsController } from './controllers/appointments.controller';
import { PatientSelfController } from './controllers/patient-self.controller';
import { InternalAppointmentsController } from './controllers/internal-appointments.controller';
import { PatientsModule } from '../patients/patients.module';
import { VisitsModule } from '../visits/visits.module';
import { PdfModule } from '../pdf/pdf.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([AppointmentOrmEntity]),
    VisitsModule,
    PdfModule,
    NotificationsModule,
    PatientsModule,
  ],
  controllers: [
    AppointmentsController,
    PatientSelfController,
    InternalAppointmentsController,
  ],
  providers: [AppointmentsService],
  exports: [AppointmentsService],
})
export class AppointmentsModule {}
