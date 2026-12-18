import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { StaffOrmEntity } from '../entities/staff.orm-entity';
import { CreateStaffDto, UpdateStaffDto } from '../dto/staff.dto';
import { IdentityRegistryClient } from '../../patients/services/identity-registry.client';
import type { StaffRoleType } from '../../../shared/domain/enums';
import type { RequestUser } from '../../../common/decorators/current-user.decorator';
import { TenantContext } from '../../../common/tenant-context';
import { ListQueryDto } from '../../../shared/dto/list-query.dto';
import { applySort, dslFilterValue } from '../../../database/list';
import { generateNumber } from '../../../shared/utils/numbers';

const SORT_ALLOW_LIST = [
  'staffNumber',
  'firstName',
  'lastName',
  'roleType',
  'department',
  'createdAt',
];

@Injectable()
export class StaffService {
  constructor(
    @InjectRepository(StaffOrmEntity)
    private readonly repo: Repository<StaffOrmEntity>,
    private readonly registry: IdentityRegistryClient,
  ) {}

  async list(
    query: ListQueryDto & {
      roleType?: string;
      category?: string;
      department?: string;
      isActive?: string;
      userId?: string;
    },
    tenant: TenantContext,
  ) {
    const qb = this.repo
      .createQueryBuilder('staff')
      .where('staff.deleted_at IS NULL');

    if (tenant.organizationId) {
      qb.andWhere(
        '(staff.organization_id = :orgId OR staff.organization_id IS NULL)',
        { orgId: tenant.organizationId },
      );
    }

    if (query.search) {
      qb.andWhere(
        '(staff.first_name ILIKE :search OR staff.last_name ILIKE :search OR staff.other_names ILIKE :search OR staff.staff_number ILIKE :search OR staff.email ILIKE :search OR staff.department ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }
    const roleType = dslFilterValue(query.roleType);
    if (roleType) {
      qb.andWhere('staff.role_type = :roleType', { roleType });
    }
    const category = dslFilterValue(query.category);
    if (category) {
      qb.andWhere('staff.category = :category', { category });
    }
    const department = dslFilterValue(query.department);
    if (department) {
      qb.andWhere('staff.department ILIKE :department', {
        department: `%${department}%`,
      });
    }
    if (query.isActive !== undefined) {
      const active = dslFilterValue(query.isActive);
      if (active !== undefined) {
        qb.andWhere('staff.is_active = :isActive', {
          isActive: active === 'true',
        });
      }
    }
    const userId = dslFilterValue(query.userId);
    if (userId) {
      qb.andWhere('staff.user_id = :userId', { userId });
    }

    const sortBy = SORT_ALLOW_LIST.includes(query.sortBy)
      ? query.sortBy
      : 'staffNumber';
    applySort(qb, 'staff', sortBy, query.sortOrder);

    const [data, total] = await qb
      .skip(query.offset)
      .take(query.limit)
      .getManyAndCount();
    return { data, total };
  }

  async get(id: string, tenant: TenantContext) {
    return this.findOneScoped(id, tenant);
  }

  async create(dto: CreateStaffDto, tenant: TenantContext) {
    const staffNumber = dto.staffNumber?.trim() || generateNumber('STF');

    // Claim the person first: a phone/email already owned by someone in this
    // organisation is refused (409) instead of creating a second staff record.
    const userId = await this.registry.claim({
      organizationId: tenant.organizationId,
      name: [dto.firstName, dto.lastName].filter(Boolean).join(' ') || staffNumber,
      phone: dto.phone ?? null,
      email: dto.email ?? null,
      module: 'emr',
      artifactType: 'staff',
      artifactId: staffNumber,
    });

    const entity = this.repo.create({
      ...dto,
      userId,
      staffNumber,
      isActive: dto.isActive ?? true,
      organizationId: tenant.organizationId,
      locationId: tenant.locationId,
    });
    return this.repo.save(entity);
  }

  /**
   * Doctors with their online slots for a date.
   *
   * Falls back to a Mon–Fri 09:00–12:00 / 30-minute window when a clinician has
   * no explicit availability, so the patient app always has bookable times
   * while the rota is being filled in.
   */
  async specialists(
    date: string,
    tenant: TenantContext,
    filters: { specialty?: string } = {},
  ) {
    const requestDay = new Date(`${date}T00:00:00Z`);
    const weekday = Number.isNaN(requestDay.getTime())
      ? new Date().getUTCDay()
      : requestDay.getUTCDay();
    const isToday = date === new Date().toISOString().slice(0, 10);
    // A slot must be bookable: give a 30-minute lead so nobody books "now".
    const earliest = new Date(Date.now() + 30 * 60 * 1000);
    const earliestMinutes = earliest.getUTCHours() * 60 + earliest.getUTCMinutes();

    const rows = await this.repo.find({
      where: {
        organizationId: tenant.organizationId as string,
        roleType: 'Doctor' as StaffRoleType,
        isActive: true,
        deletedAt: IsNull(),
      },
      order: { firstName: 'ASC', lastName: 'ASC' },
    });

    const DEFAULT_WINDOWS = [
      { weekday, startTime: '09:00', endTime: '12:00', slotMinutes: 30 },
      { weekday, startTime: '14:00', endTime: '17:00', slotMinutes: 30 },
    ];

    const build = (
      staff: (typeof rows)[number],
      windows: Array<{ startTime: string; endTime: string; slotMinutes: number }>,
    ) => ({
      id: staff.id,
      staffNumber: staff.staffNumber,
      name: [staff.firstName, staff.lastName].filter(Boolean).join(' '),
      specialty: staff.category ?? 'General Practice',
      phone: staff.phone,
      slots: this.expandSlots(windows).filter(
        (slot) => !isToday || this.toMinutes(slot) > earliestMinutes,
      ),
    });

    let specialists = rows.map((staff) => {
      const rota = staff.onlineAvailability ?? [];
      if (!rota.length) {
        // No rota configured: treat as an always-on clinician, but only for
        // weekdays — weekends belong to whoever has a weekend rota.
        return build(staff, weekday >= 1 && weekday <= 5 ? DEFAULT_WINDOWS : []);
      }
      return build(staff, rota.filter((w) => w.weekday === weekday));
    });

    // Coverage guarantee: a patient must always be able to reach someone, so if
    // nobody is on the rota for this day, open the default windows for all.
    if (!specialists.some((d) => d.slots.length > 0) && rows.length) {
      specialists = rows.map((staff) => build(staff, DEFAULT_WINDOWS));
    }

    const available = specialists.filter((doctor) => doctor.slots.length > 0);
    return filters.specialty
      ? available.filter(
          (doctor) =>
            doctor.specialty?.toLowerCase() === filters.specialty?.toLowerCase(),
        )
      : available;
  }

  private toMinutes(slot: string): number {
    const [h, m] = slot.split(':').map(Number);
    return h * 60 + m;
  }

  /** "09:00 → 12:00, 30 min" becomes ["09:00", "09:30", …]. */
  private expandSlots(
    windows: Array<{ startTime: string; endTime: string; slotMinutes: number }>,
  ): string[] {
    const out: string[] = [];
    for (const window of windows) {
      const [sh, sm] = window.startTime.split(':').map(Number);
      const [eh, em] = window.endTime.split(':').map(Number);
      const step = Math.max(5, window.slotMinutes || 30);
      let cursor = sh * 60 + sm;
      const end = eh * 60 + em;
      while (cursor + step <= end) {
        out.push(
          `${String(Math.floor(cursor / 60)).padStart(2, '0')}:${String(cursor % 60).padStart(2, '0')}`,
        );
        cursor += step;
      }
    }
    return out;
  }

  /** The staff row linked to the signed-in identity user (or null). */
  async findMe(user: RequestUser, tenant: TenantContext) {
    const orgId = tenant.organizationId ?? user.organizationId ?? null;
    const qb = this.repo
      .createQueryBuilder('staff')
      .where('staff.user_id = :userId', { userId: user.sub })
      .andWhere('staff.deleted_at IS NULL');
    if (orgId) {
      qb.andWhere(
        '(staff.organization_id = :orgId OR staff.organization_id IS NULL)',
        { orgId },
      );
    }
    return qb.getOne();
  }

  /**
   * Upsert the clinician profile for the signed-in user. Used by onboarding
   * (after provisioning + sign-in) and by Settings → Clinician.
   */
  async upsertMe(
    user: RequestUser,
    dto: UpdateStaffDto,
    tenant: TenantContext,
  ) {
    const existing = await this.findMe(user, tenant);
    const defined = Object.fromEntries(
      Object.entries(dto).filter(([, value]) => value !== undefined),
    );
    if (existing) {
      Object.assign(existing, defined);
      return this.repo.save(existing);
    }

    const roleByProfession: Record<string, StaffRoleType> = {
      Doctor: 'Doctor',
      Nurse: 'Nurse',
      Pharmacist: 'Specialist',
      'Laboratory Technician': 'Technician',
      Dietician: 'Therapist',
    };
    const username = user.username ?? 'clinician';
    const firstName =
      dto.firstName?.trim() || username.split('@')[0] || 'Clinician';
    const lastName = dto.lastName?.trim() || '';
    const mappedRole = dto.clinicalProfession
      ? roleByProfession[dto.clinicalProfession]
      : undefined;
    const roleType = dto.roleType ?? mappedRole ?? 'Doctor';
    const entity = this.repo.create({
      ...defined,
      firstName,
      lastName,
      roleType,
      staffNumber: generateNumber('STF'),
      userId: user.sub,
      isActive: dto.isActive ?? true,
      organizationId: tenant.organizationId ?? user.organizationId ?? null,
      locationId: tenant.locationId,
    });
    return this.repo.save(entity);
  }

  async update(id: string, dto: UpdateStaffDto, tenant: TenantContext) {
    const staff = await this.findOneScoped(id, tenant);
    Object.assign(staff, dto);
    return this.repo.save(staff);
  }

  async remove(id: string, tenant: TenantContext) {
    const staff = await this.findOneScoped(id, tenant);
    await this.repo.softRemove(staff);
    return { ok: true };
  }

  private async findOneScoped(id: string, tenant: TenantContext) {
    const qb = this.repo
      .createQueryBuilder('staff')
      .where('staff.id = :id', { id })
      .andWhere('staff.deleted_at IS NULL');

    if (tenant.organizationId) {
      qb.andWhere(
        '(staff.organization_id = :orgId OR staff.organization_id IS NULL)',
        { orgId: tenant.organizationId },
      );
    }

    const staff = await qb.getOne();
    if (!staff) {
      throw new NotFoundException('Staff member not found');
    }
    return staff;
  }
}
