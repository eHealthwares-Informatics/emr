import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import {
  STAFF_CATEGORIES,
  STAFF_ROLE_TYPES,
} from '../../../shared/domain/enums';
import type {
  StaffCategory,
  StaffRoleType,
} from '../../../shared/domain/enums';

/** Optional clinician profile fields shared by staff create/update and /staff/me. */
export class ClinicianProfileFieldsDto {
  @ApiPropertyOptional() @IsOptional() @IsString() location?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  countriesWorkedAt?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() countryOfOrigin?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() countryOfResidence?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() clinicalProfession?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() speciality?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2100)
  yearFromQualification?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2100)
  yearFromActiveExperience?: number;
  @ApiPropertyOptional({ type: [Object] })
  @IsOptional()
  @IsArray()
  certifications?: Array<Record<string, unknown>>;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  countriesOfPractice?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  countriesOfResidence?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  countriesOfLicence?: string[];
  @ApiPropertyOptional({ type: [Object] })
  @IsOptional()
  @IsArray()
  facilities?: Array<Record<string, unknown>>;
  @ApiPropertyOptional() @IsOptional() @IsString() qualification?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() qualificationInstitution?: string;
  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  cv?: Record<string, unknown>;
  @ApiPropertyOptional() @IsOptional() @IsString() licenceNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() issuingAuthority?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() otherAuthority?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  offersFreeInitialConsultation?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() billingPlan?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() billingCycle?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  consultationFee?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() timezone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() slotDuration?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() urgentConsults?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() payoutMethod?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() accountName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() palmPayPhone?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() hasCalendar?: boolean;
  @ApiPropertyOptional({ type: [Object] })
  @IsOptional()
  @IsArray()
  weeklySchedule?: Array<{ days: number[]; from: string; to: string }>;
  @ApiPropertyOptional({ type: [Object] })
  @IsOptional()
  @IsArray()
  scheduleExceptions?: Array<Record<string, unknown>>;
  @ApiPropertyOptional() @IsOptional() @IsString() paymentFrequency?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() bankCountry?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() bankName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() bankAccountNumber?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  engagements?: string[];
}

export class CreateStaffDto extends ClinicianProfileFieldsDto {
  @ApiPropertyOptional({ description: 'Auto-generated as STF-xxx if omitted' })
  @IsOptional()
  @IsString()
  staffNumber?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  firstName!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  lastName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  otherNames?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  hireDate?: string;

  @ApiProperty({ enum: STAFF_ROLE_TYPES })
  @IsEnum(STAFF_ROLE_TYPES)
  roleType!: StaffRoleType;

  @ApiPropertyOptional({ enum: STAFF_CATEGORIES })
  @IsOptional()
  @IsEnum(STAFF_CATEGORIES)
  category?: StaffCategory;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  department?: string;

  @ApiPropertyOptional({ description: 'EMR department id (departments table)' })
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional({ description: 'Location id in the identity service' })
  @IsOptional()
  @IsString()
  identityLocationId?: string;

  @ApiPropertyOptional({
    description: 'Linked identity-service user id (login)',
  })
  @IsOptional()
  @IsString()
  userId?: string;

  @ApiPropertyOptional({
    description: 'Linked conversation-engine participant id',
  })
  @IsOptional()
  @IsString()
  participantId?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  otherDetails?: Record<string, unknown>;
}

export class UpdateStaffDto extends ClinicianProfileFieldsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  firstName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lastName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  otherNames?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  hireDate?: string;

  @ApiPropertyOptional({ enum: STAFF_ROLE_TYPES })
  @IsOptional()
  @IsEnum(STAFF_ROLE_TYPES)
  roleType?: StaffRoleType;

  @ApiPropertyOptional({ enum: STAFF_CATEGORIES })
  @IsOptional()
  @IsEnum(STAFF_CATEGORIES)
  category?: StaffCategory;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  department?: string;

  @ApiPropertyOptional({ description: 'EMR department id (departments table)' })
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional({ description: 'Location id in the identity service' })
  @IsOptional()
  @IsString()
  identityLocationId?: string;

  @ApiPropertyOptional({
    description: 'Linked identity-service user id (login)',
  })
  @IsOptional()
  @IsString()
  userId?: string;

  @ApiPropertyOptional({
    description: 'Linked conversation-engine participant id',
  })
  @IsOptional()
  @IsString()
  participantId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  otherDetails?: Record<string, unknown>;
}
