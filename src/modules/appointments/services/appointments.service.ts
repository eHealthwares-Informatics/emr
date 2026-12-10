import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { AppointmentOrmEntity } from '../entities/appointment.orm-entity';
import {
  CancelAppointmentDto,
  CheckInAppointmentDto,
  CreateAppointmentDto,
  RescheduleAppointmentDto,
  UpdateAppointmentDto,
} from '../dto/appointment.dto';
import {
  normalizeTenantId,
  TenantContext,
} from '../../../common/tenant-context';
import { applyTenantScope } from '../../../common/tenant-scope';
import { TenantLocationService } from '../../../common/tenant-location.service';
import type { RequestUser } from '../../../common/decorators/current-user.decorator';
import { ListQueryDto } from '../../../shared/dto/list-query.dto';
import {
  applyFilters,
  applySort,
  applyTimestampFilter,
} from '../../../database/list';
import { generateNumber } from '../../../shared/utils/numbers';
import { VisitsService } from '../../visits/services/visits.service';
import { ExternalNotificationsService } from '../../notifications/services/external-notifications.service';

const SORT_ALLOW_LIST = [
  'appointmentNumber',
  'patientName',
  'date',
  'startTime',
  'status',
  'createdAt',
  'updatedAt',
];

@Injectable()
export class AppointmentsService {
  constructor(
    @InjectRepository(AppointmentOrmEntity)
    private readonly repo: Repository<AppointmentOrmEntity>,
    private readonly visitsService: VisitsService,
    private readonly externalNotifications: ExternalNotificationsService,
    private readonly tenantLocations: TenantLocationService,
  ) {}

  async list(
    query: ListQueryDto & {
      status?: string;
      date?: string;
      providerId?: string;
      patientId?: string;
      patientName?: string;
      createdAt?: string;
    },
    tenant: TenantContext,
  ) {
    const qb = this.repo
      .createQueryBuilder('appointment')
      .where('appointment.deleted_at IS NULL');

    // Appointments are transactional: a selected organisation/location must
    // actually narrow the list (including the "Global" org scope and the
    // super-admin "All organisations" + picked location combination).
    applyTenantScope(qb, 'appointment', tenant, {
      mode: 'strict',
      locationMode: 'strict',
    });

    if (query.search) {
      qb.andWhere(
        '(appointment.patient_name ILIKE :search OR appointment.patient_id ILIKE :search OR appointment.appointment_number ILIKE :search OR appointment.conversation_id ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }

    // DSL column filters from the frontend filter pattern (field=TYPE|value|valueTo).
    const dslFilters: Record<string, string> = {};
    for (const [field, raw] of [
      ['date', query.date],
      ['status', query.status],
      ['providerId', query.providerId],
      ['patientId', query.patientId],
    ] as const) {
      if (raw && raw.includes('|')) {
        dslFilters[field] = raw;
      }
    }
    if (Object.keys(dslFilters).length > 0) {
      applyFilters(qb, 'appointment', dslFilters);
    }

    // `created_at` is a timestamp: day-based DATE filters are expanded to
    // full-day ranges so they match rows at any time inside the day.
    if (query.createdAt && query.createdAt.includes('|')) {
      applyTimestampFilter(qb, 'appointment', 'createdAt', query.createdAt);
    }

    if (query.status && !query.status.includes('|')) {
      qb.andWhere('appointment.status = :status', { status: query.status });
    }
    if (query.date && !query.date.includes('|')) {
      qb.andWhere('appointment.date = :date', { date: query.date });
    }
    if (query.providerId && !query.providerId.includes('|')) {
      qb.andWhere('appointment.provider_id = :providerId', {
        providerId: query.providerId,
      });
    }
    if (query.patientId && !query.patientId.includes('|')) {
      qb.andWhere('appointment.patient_id = :patientId', {
        patientId: query.patientId,
      });
    }

    // Patient free-text filter: matches either the display name or the MRN.
    if (query.patientName) {
      const value = query.patientName.split('|')[1];
      if (value) {
        qb.andWhere(
          '(appointment.patient_name ILIKE :p OR appointment.patient_id ILIKE :p)',
          { p: `%${value}%` },
        );
      }
    }

    const sortBy = SORT_ALLOW_LIST.includes(query.sortBy)
      ? query.sortBy
      : 'date';
    applySort(qb, 'appointment', sortBy, query.sortOrder);

    const [data, total] = await qb
      .skip(query.offset)
      .take(query.limit)
      .getManyAndCount();

    return { data, total };
  }

  /**
   * The caller's appointment linked to a conversation.
   *
   * The consultation room IS the conversation id, so the patient client can
   * resolve the appointment (APT code, clinician, slot) from the thread it is
   * already in — no extra id to carry. Scoped by patient and tenant, so one
   * patient can never read another's appointment.
   */
  async findByConversation(
    conversationId: string,
    patientId: string,
    tenant: TenantContext,
  ) {
    if (!conversationId) return null;
    const qb = this.repo
      .createQueryBuilder('appointment')
      .where('appointment.deleted_at IS NULL')
      .andWhere('appointment.conversation_id = :conversationId', {
        conversationId,
      })
      .andWhere('appointment.patient_id = :patientId', { patientId });
    applyTenantScope(qb, 'appointment', tenant, {
      mode: 'strict',
      locationMode: 'strict',
    });
    return (await qb.getOne()) ?? null;
  }

  async get(id: string, tenant: TenantContext) {
    return this.findOneScoped(id, tenant);
  }

  /**
   * Attach the consultation room link to one of the caller's appointments.
   *
   * Scoped by patient id so a patient token can only touch its own row; the
   * appointment number is the identifier the conversation already carries.
   */
  async setConversationId(
    appointmentNumber: string,
    patientId: string,
    conversationId: string,
    tenant: TenantContext,
  ) {
    const row = await this.repo.findOne({
      where: {
        appointmentNumber,
        patientId,
        deletedAt: IsNull(),
      },
    });
    if (!row) {
      throw new NotFoundException(
        `Appointment ${appointmentNumber} not found for this patient`,
      );
    }
    row.conversationId = conversationId;
    return this.repo.save(row);
  }

  async create(
    dto: CreateAppointmentDto,
    tenant: TenantContext,
    user: RequestUser,
  ) {
    // The form's "Schedule location" picker posts `scheduleLocation`; treat it
    // and `locationId` as the same clinical site so the tenant location filter
    // matches what the user actually picked.
    const explicitLocation =
      normalizeTenantId(dto.locationId) ??
      normalizeTenantId(dto.scheduleLocation);
    const locationId = explicitLocation ?? tenant.locationId;

    await this.tenantLocations.assertBelongsToOrganization(
      locationId,
      tenant.organizationId,
    );
    const entity = this.repo.create({
      ...dto,
      appointmentNumber: generateNumber('APT'),
      status: 'SCHEDULED',
      priority: dto.priority ?? 'ROUTINE',
      organizationId: tenant.organizationId,
      locationId,
      scheduleLocation:
        normalizeTenantId(dto.scheduleLocation) ?? explicitLocation,
      createdById: user.sub,
    });
    const saved = await this.repo.save(entity);
    void this.externalNotifications.notifyAppointment(saved, 'created');
    return saved;
  }

  async update(id: string, dto: UpdateAppointmentDto, tenant: TenantContext) {
    const appointment = await this.findOneScoped(id, tenant);
    if (
      appointment.status === 'COMPLETED' ||
      appointment.status === 'CANCELLED'
    ) {
      throw new BadRequestException(
        'Completed or cancelled appointments cannot be edited',
      );
    }
    if (dto.locationId !== undefined || dto.scheduleLocation !== undefined) {
      const explicitLocation =
        normalizeTenantId(dto.locationId) ??
        normalizeTenantId(dto.scheduleLocation);
      const locationId = explicitLocation ?? tenant.locationId;
      await this.tenantLocations.assertBelongsToOrganization(
        locationId,
        tenant.organizationId,
      );
      Object.assign(appointment, dto);
      appointment.locationId = locationId;
      appointment.scheduleLocation =
        normalizeTenantId(dto.scheduleLocation) ?? explicitLocation;
    } else {
      Object.assign(appointment, dto);
    }
    const saved = await this.repo.save(appointment);
    void this.externalNotifications.notifyAppointment(saved, 'updated');
    return saved;
  }

  async checkIn(
    id: string,
    dto: CheckInAppointmentDto,
    tenant: TenantContext,
    user: RequestUser,
  ) {
    const appointment = await this.findOneScoped(id, tenant);

    if (
      appointment.status !== 'SCHEDULED' &&
      appointment.status !== 'CHECKED_IN'
    ) {
      throw new BadRequestException(
        `Appointment in status ${appointment.status} cannot be checked in`,
      );
    }

    appointment.status = 'CHECKED_IN';
    if (dto.locationId) {
      await this.tenantLocations.assertBelongsToOrganization(
        dto.locationId,
        tenant.organizationId,
      );
      appointment.locationId = dto.locationId;
    }
    if (dto.providerId) {
      appointment.providerId = dto.providerId;
      appointment.providerName = dto.providerName ?? appointment.providerName;
    }
    await this.repo.save(appointment);

    const visit = await this.visitsService.create(
      {
        patientId: appointment.patientId,
        patientName: appointment.patientName,
        visitType: 'OUTPATIENT',
        providerId: appointment.providerId ?? undefined,
        providerName: appointment.providerName ?? undefined,
        locationId: appointment.locationId ?? undefined,
        appointmentId: appointment.id,
      },
      tenant,
      user,
    );

    appointment.visitId = visit.id;
    appointment.status = 'IN_PROGRESS';
    await this.repo.save(appointment);
    void this.externalNotifications.notifyAppointment(
      appointment,
      'checked_in',
    );

    return { appointment, visit };
  }

  async transition(
    id: string,
    status: 'CANCELLED' | 'NO_SHOW' | 'COMPLETED',
    tenant: TenantContext,
  ) {
    const appointment = await this.findOneScoped(id, tenant);

    if (status === 'COMPLETED' && appointment.status !== 'IN_PROGRESS') {
      throw new BadRequestException(
        'Only in-progress appointments can be completed',
      );
    }

    if (
      status === 'CANCELLED' &&
      ['COMPLETED', 'CANCELLED'].includes(appointment.status)
    ) {
      throw new BadRequestException(
        `Appointment in status ${appointment.status} cannot be cancelled`,
      );
    }

    if (status === 'NO_SHOW' && appointment.status !== 'SCHEDULED') {
      throw new BadRequestException(
        'Only scheduled appointments can be marked as no-show',
      );
    }

    appointment.status = status;
    const saved = await this.repo.save(appointment);
    void this.externalNotifications.notifyAppointment(
      saved,
      status === 'CANCELLED'
        ? 'cancelled'
        : status === 'NO_SHOW'
          ? 'no_show'
          : 'completed',
    );
    return saved;
  }

  async cancel(id: string, dto: CancelAppointmentDto, tenant: TenantContext) {
    const appointment = await this.findOneScoped(id, tenant);
    if (['COMPLETED', 'CANCELLED'].includes(appointment.status)) {
      throw new BadRequestException('Appointment is already closed');
    }
    appointment.status = 'CANCELLED';
    if (dto.reason) appointment.notes = dto.reason;
    const saved = await this.repo.save(appointment);
    void this.externalNotifications.notifyAppointment(saved, 'cancelled');
    return saved;
  }

  async reschedule(
    id: string,
    dto: RescheduleAppointmentDto,
    tenant: TenantContext,
  ) {
    const appointment = await this.findOneScoped(id, tenant);

    if (
      appointment.status === 'COMPLETED' ||
      appointment.status === 'CANCELLED' ||
      appointment.status === 'NO_SHOW' ||
      appointment.status === 'MISSED'
    ) {
      throw new BadRequestException(
        `Appointment in status ${appointment.status} cannot be rescheduled`,
      );
    }

    appointment.date = dto.date;
    appointment.startTime = dto.startTime;
    if (dto.endTime !== undefined) {
      appointment.endTime = dto.endTime;
    }

    const saved = await this.repo.save(appointment);
    void this.externalNotifications.notifyAppointment(saved, 'rescheduled');
    return saved;
  }

  async remove(id: string, tenant: TenantContext) {
    const appointment = await this.findOneScoped(id, tenant);
    await this.repo.softRemove(appointment);
    return { ok: true };
  }

  private async findOneScoped(id: string, tenant: TenantContext) {
    const qb = this.repo
      .createQueryBuilder('appointment')
      .where('appointment.id = :id', { id })
      .andWhere('appointment.deleted_at IS NULL');

    // Direct-by-id access (detail page, notification link) stays organisation
    // scoped, but not location scoped: the row is addressed explicitly and a
    // clinician with a different working location must still be able to open
    // or act on it. Lists remain strictly location filtered.
    applyTenantScope(qb, 'appointment', tenant, {
      mode: 'strict',
      locationMode: 'ignore',
    });

    const appointment = await qb.getOne();
    if (!appointment) {
      throw new NotFoundException('Appointment not found');
    }
    return appointment;
  }
}
