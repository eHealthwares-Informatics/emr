import { Column, Entity, Index } from 'typeorm';
import { EmrBaseEntity } from '../../emr-base.entity';
import type {
  StaffCategory,
  StaffRoleType,
} from '../../../shared/domain/enums';

@Entity('staff')
export class StaffOrmEntity extends EmrBaseEntity {
  @Index({ unique: true })
  @Column({ name: 'staff_number', type: 'text' })
  staffNumber!: string;

  @Column({ name: 'first_name', type: 'text' })
  firstName!: string;

  @Column({ name: 'last_name', type: 'text' })
  lastName!: string;

  @Column({ name: 'other_names', type: 'text', nullable: true })
  otherNames!: string | null;

  @Column({ type: 'text', nullable: true })
  email!: string | null;

  @Column({ type: 'text', nullable: true })
  phone!: string | null;

  @Column({ name: 'hire_date', type: 'date', nullable: true })
  hireDate!: string | null;

  @Column({ name: 'role_type', type: 'text' })
  roleType!: StaffRoleType;

  @Column({ type: 'text', nullable: true })
  category!: StaffCategory | null;

  @Column({ type: 'text', nullable: true })
  department!: string | null;

  // Functional EMR department (departments table) the staff member works in.
  @Column({ name: 'department_id', type: 'text', nullable: true })
  departmentId!: string | null;

  // Location in the identity service (kept separate from the EMR base location).
  @Column({ name: 'identity_location_id', type: 'text', nullable: true })
  identityLocationId!: string | null;

  // Attached identity-service user (the staff member's login). Staff data is
  // not duplicated: this links to the identity user record instead.
  @Index()
  @Column({ name: 'user_id', type: 'text', nullable: true })
  userId!: string | null;

  // Conversation-engine participant, when the staff member joins chats/calls.
  @Index()
  @Column({ name: 'participant_id', type: 'text', nullable: true })
  participantId!: string | null;

  /**
   * Weekly online consultation windows. Slots for a given date are derived from
   * these (weekday + start/end + slot length), so a doctor's availability is
   * data, not a hardcoded list in the app.
   */
  @Column({ name: 'online_availability', type: 'simple-json', nullable: true })
  onlineAvailability!: Array<{
    weekday: number;
    startTime: string;
    endTime: string;
    slotMinutes: number;
  }> | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  // ── Clinician profile (optional fields collected during onboarding or in
  // Settings → Clinician; stored on the staff record itself). ──────────────

  @Column({ type: 'text', nullable: true })
  location!: string | null;

  @Column({ name: 'countries_worked_at', type: 'simple-json', nullable: true })
  countriesWorkedAt!: string[] | null;

  @Column({ name: 'country_of_origin', type: 'text', nullable: true })
  countryOfOrigin!: string | null;

  @Column({ name: 'country_of_residence', type: 'text', nullable: true })
  countryOfResidence!: string | null;

  @Column({ name: 'clinical_profession', type: 'text', nullable: true })
  clinicalProfession!: string | null;

  @Column({ type: 'text', nullable: true })
  speciality!: string | null;

  @Column({ name: 'year_from_qualification', type: 'int', nullable: true })
  yearFromQualification!: number | null;

  @Column({ name: 'year_from_active_experience', type: 'int', nullable: true })
  yearFromActiveExperience!: number | null;

  @Column({ type: 'simple-json', nullable: true })
  certifications!: Array<{
    name?: string;
    otherName?: string;
    type?: string;
    customType?: string;
    institution?: string;
    issuingCountry?: string;
    issuingCountryCode?: string;
    speciality?: string;
    yearsOfService?: string;
    yearOfCertification?: string;
    fileSize?: number;
    fileType?: string;
    fileName?: string;
    fileUrl?: string;
  }> | null;

  @Column({
    name: 'countries_of_practice',
    type: 'simple-json',
    nullable: true,
  })
  countriesOfPractice!: string[] | null;

  @Column({
    name: 'countries_of_residence',
    type: 'simple-json',
    nullable: true,
  })
  countriesOfResidence!: string[] | null;

  @Column({ name: 'countries_of_licence', type: 'simple-json', nullable: true })
  countriesOfLicence!: string[] | null;

  @Column({ type: 'simple-json', nullable: true })
  facilities!: Array<{
    name?: string;
    type?: string;
    country?: string;
    state?: string;
    address?: string;
    source?: string;
    externalId?: string;
  }> | null;

  @Column({ type: 'text', nullable: true })
  qualification!: string | null;

  @Column({ name: 'qualification_institution', type: 'text', nullable: true })
  qualificationInstitution!: string | null;

  /** Uploaded curriculum vitae metadata (file stored client-side / storage). */
  @Column({ type: 'simple-json', nullable: true })
  cv!: {
    fileName?: string;
    fileSize?: number;
    fileType?: string;
  } | null;

  @Column({ name: 'licence_number', type: 'text', nullable: true })
  licenceNumber!: string | null;

  @Column({ name: 'issuing_authority', type: 'text', nullable: true })
  issuingAuthority!: string | null;

  @Column({ name: 'other_authority', type: 'text', nullable: true })
  otherAuthority!: string | null;

  @Column({
    name: 'offers_free_initial_consultation',
    type: 'boolean',
    default: false,
  })
  offersFreeInitialConsultation!: boolean;

  @Column({ name: 'billing_plan', type: 'text', nullable: true })
  billingPlan!: string | null;

  @Column({ name: 'billing_cycle', type: 'text', nullable: true })
  billingCycle!: string | null;

  @Column({ name: 'consultation_fee', type: 'int', nullable: true })
  consultationFee!: number | null;

  @Column({ type: 'text', nullable: true })
  timezone!: string | null;

  @Column({ name: 'slot_duration', type: 'text', nullable: true })
  slotDuration!: string | null;

  @Column({ name: 'urgent_consults', type: 'boolean', default: false })
  urgentConsults!: boolean;

  @Column({ name: 'payout_method', type: 'text', nullable: true })
  payoutMethod!: string | null;

  @Column({ name: 'account_name', type: 'text', nullable: true })
  accountName!: string | null;

  @Column({ name: 'palm_pay_phone', type: 'text', nullable: true })
  palmPayPhone!: string | null;

  /** Whether weekly availability should be rendered on the clinician calendar. */
  @Column({ name: 'has_calendar', type: 'boolean', default: false })
  hasCalendar!: boolean;

  /** Weekly recurring schedule blocks: one row per days-of-week + from/to time. */
  @Column({ name: 'weekly_schedule', type: 'simple-json', nullable: true })
  weeklySchedule!: Array<{
    days: number[];
    from: string;
    to: string;
  }> | null;

  /** Date-specific schedule exceptions (unavailable/override windows). */
  @Column({ name: 'schedule_exceptions', type: 'simple-json', nullable: true })
  scheduleExceptions!: Array<{
    date: string;
    from?: string;
    to?: string;
    note?: string;
  }> | null;

  @Column({ name: 'payment_frequency', type: 'text', nullable: true })
  paymentFrequency!: string | null;

  @Column({ name: 'bank_country', type: 'text', nullable: true })
  bankCountry!: string | null;

  @Column({ name: 'bank_name', type: 'text', nullable: true })
  bankName!: string | null;

  @Column({ name: 'bank_account_number', type: 'text', nullable: true })
  bankAccountNumber!: string | null;

  /** Preferred engagement modes (Video Calls, Reviews, …). */
  @Column({ type: 'simple-json', nullable: true })
  engagements!: string[] | null;

  @Column({ name: 'other_details', type: 'simple-json', nullable: true })
  otherDetails!: Record<string, unknown> | null;
}
