import {
  BadRequestException,
  Body,
  Controller,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
} from 'class-validator';
import { AppointmentsService } from '../services/appointments.service';
import { PatientIdentityService } from '../../patients/services/patient-identity.service';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import type { RequestUser } from '../../../common/decorators/current-user.decorator';
import { tenantFromUser } from '../../../common/tenant-context';

/**
 * Service-to-service appointment booking for the conversation workflow.
 *
 * The workflow only knows the participant phone and the collected answers; the
 * patient record (MRN/name) is resolved here, and the appointment is linked to
 * the conversation in the same write so the patient client can read it back by
 * conversation id. Callers are internal services (the conversation engine's
 * service token); this is not exposed to patient clients.
 */
class InternalBookAppointmentDto {
  @IsString()
  phone!: string;

  @IsISO8601()
  date!: string;

  /** Workflow slot answer (MORNING/AFTERNOON); maps to 09:00/14:00. */
  @IsOptional()
  @IsString()
  slot?: string;

  @IsOptional()
  @IsString()
  startTime?: string;

  @IsOptional()
  @IsIn(['IN_PERSON', 'VIDEO', 'AUDIO'])
  modality?: 'IN_PERSON' | 'VIDEO' | 'AUDIO';

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsString()
  providerName?: string;

  @IsOptional()
  @IsString()
  patientName?: string;

  @IsString()
  conversationId!: string;
}

@ApiTags('Internal')
@Controller('internal/appointments')
export class InternalAppointmentsController {
  constructor(
    private readonly appointments: AppointmentsService,
    private readonly identity: PatientIdentityService,
  ) {}

  @Post()
  @ApiOperation({
    summary: 'Book an appointment for a conversation participant (internal)',
  })
  async book(
    @Body() dto: InternalBookAppointmentDto,
    @CurrentUser() user: RequestUser,
  ) {
    if (!dto?.phone || !dto?.date || !dto?.conversationId) {
      throw new BadRequestException(
        'phone, date and conversationId are required',
      );
    }

    const tenant = tenantFromUser(user);
    const nameParts = (dto.patientName ?? '').trim().split(/\s+/).filter(Boolean);
    const patient = await this.identity.resolve(
      {
        phone: dto.phone,
        firstName: nameParts[0],
        lastName: nameParts.slice(1).join(' ') || undefined,
      },
      tenant,
      user,
    );

    const slot = (dto.slot ?? '').toUpperCase();
    const startTime =
      dto.startTime ??
      (slot === 'MORNING'
        ? '09:00'
        : slot === 'AFTERNOON'
          ? '14:00'
          : undefined);
    if (!startTime) {
      throw new BadRequestException(
        'startTime or slot (MORNING/AFTERNOON) is required',
      );
    }

    return this.appointments.create(
      {
        patientId: patient.patientId,
        patientName:
          [patient.firstName, patient.lastName].filter(Boolean).join(' ') ||
          dto.patientName ||
          patient.patientId,
        date: dto.date,
        startTime,
        appointmentType: 'CONSULTATION',
        modality: dto.modality ?? 'VIDEO',
        reason: dto.reason ?? null,
        providerName: dto.providerName ?? null,
        conversationId: dto.conversationId,
      } as any,
      tenant,
      user,
    );
  }
}
