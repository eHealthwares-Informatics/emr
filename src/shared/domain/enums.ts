export const APPOINTMENT_TYPES = [
  'CHECKUP',
  'FOLLOW_UP',
  'CONSULTATION',
  'PROCEDURE',
  'EMERGENCY',
  'SURGERY',
  'OTHER',
] as const;
export type AppointmentType = (typeof APPOINTMENT_TYPES)[number];

/**
 * How the consultation happens. `VIDEO`/`AUDIO` are teleconsultations booked
 * from the patient app; `IN_PERSON` is the clinic default.
 */
export const APPOINTMENT_MODALITIES = ['IN_PERSON', 'VIDEO', 'AUDIO'] as const;
export type AppointmentModality = (typeof APPOINTMENT_MODALITIES)[number];

export const APPOINTMENT_STATUSES = [
  'SCHEDULED',
  'CHECKED_IN',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
  'MISSED',
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const PRIORITIES = ['ROUTINE', 'URGENT', 'EMERGENCY'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const VISIT_TYPES = [
  'OUTPATIENT',
  'INPATIENT',
  'EMERGENCY',
  'HOME_VISIT',
] as const;
export type VisitType = (typeof VISIT_TYPES)[number];

export const VISIT_STATUSES = ['ONGOING', 'COMPLETED', 'CANCELLED'] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];

export const ENCOUNTER_TYPES = [
  'CONSULTATION',
  'VITALS',
  'HISTORY_AND_PHYSICAL',
  'CLINICAL_NOTE',
  'LAB_RESULTS',
  'DISCHARGE',
  'PROCEDURE',
  'ADMISSION',
  'ANTENATAL',
  'ADMINISTRATIVE',
  'FINANCE',
  'PHARMACY',
  'OTHER',
] as const;
export type EncounterType = (typeof ENCOUNTER_TYPES)[number];

export const ENCOUNTER_STATUSES = ['ACTIVE', 'COMPLETED', 'CANCELLED'] as const;
export type EncounterStatus = (typeof ENCOUNTER_STATUSES)[number];

export const FORM_CATEGORIES = [
  'CLINICAL_NOTE',
  'VITALS',
  'ASSESSMENT',
  'SCREENING',
  'PROCEDURE',
  'REQUEST',
  'OTHER',
] as const;
export type FormCategory = (typeof FORM_CATEGORIES)[number];

export const FORM_FIELD_TYPES = [
  'text',
  'textarea',
  'number',
  'date',
  'datetime',
  'select',
  'radio',
  'checkbox',
  'checkbox-group',
  'table',
  'section',
  'tab',
  'col',
  'item',
  'inventory-item',
  'generic-product',
  'generic-drug',
  'loinc-test',
  'dicom-test',
  'patient',
  'auth-patient',
  'html',
  'hidden',
  'print',
  'send-form',
  'qr-code',
  'file',
  'practitioner',
  'department',
  'annotate',
  'vitals-camera',
] as const;
export type FormFieldType = (typeof FORM_FIELD_TYPES)[number];

export const STAFF_ROLE_TYPES = [
  'Doctor',
  'Nurse',
  'Technician',
  'Therapist',
  'Admin',
  'Support',
  'Specialist',
  'Finance',
] as const;
export type StaffRoleType = (typeof STAFF_ROLE_TYPES)[number];

export const DEPARTMENT_TYPES = [
  'OPD',
  'INPATIENT',
  'EMERGENCY',
  'LABORATORY',
  'PHARMACY',
  'RADIOLOGY',
  'MATERNITY',
  'SUPPORT',
  'OTHER',
] as const;
export type DepartmentType = (typeof DEPARTMENT_TYPES)[number];

export const STAFF_CATEGORIES = [
  'Medical',
  'Nursing',
  'Allied Health',
  'Pharmacy',
  'Laboratory',
  'Administrative',
  'Support',
  'Other',
] as const;
export type StaffCategory = (typeof STAFF_CATEGORIES)[number];

/** Clinical professions a clinician staff profile can declare. */
export const CLINICAL_PROFESSIONS = [
  'Doctor',
  'Nurse',
  'Pharmacist',
  'Laboratory Technician',
  'Dietician',
  'Other',
] as const;
export type ClinicalProfession = (typeof CLINICAL_PROFESSIONS)[number];

export const PAYMENT_FREQUENCIES = ['Hourly', 'Monthly', 'Per Encounter'] as const;
export type PaymentFrequency = (typeof PAYMENT_FREQUENCIES)[number];

export const CLINICIAN_ENGAGEMENTS = [
  'Video Calls',
  'Audio Calls',
  'Reviews',
  'Specialist consultation',
  'AI Medical Inquiry Evaluations',
  'Physical Patient Visits',
] as const;
export type ClinicianEngagement = (typeof CLINICIAN_ENGAGEMENTS)[number];

export const DAYS_OF_WEEK = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const REQUEST_TYPES = [
  'PRESCRIPTION',
  'LAB',
  'RADIOLOGY',
  'OTHER_TEST',
] as const;
export type RequestType = (typeof REQUEST_TYPES)[number];

export const REQUEST_STATUSES = [
  'REQUESTED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
  'REJECTED',
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const SYNC_STATUSES = ['NONE', 'PENDING', 'SYNCED', 'FAILED'] as const;
export type SyncStatus = (typeof SYNC_STATUSES)[number];

/**
 * Where a PRESCRIPTION request is sent in rxsoft:
 *  - `prescription`: the prescriptions queue (pharmacist transcribes/verifies
 *    before dispensing — carries dosing detail).
 *  - `order`: the legacy storefront order route (dispense queue).
 */
export const PHARMACY_SYNC_TARGETS = ['prescription', 'order'] as const;
export type PharmacySyncTarget = (typeof PHARMACY_SYNC_TARGETS)[number];

export const PAYMENT_PROVIDER_TYPES = [
  'CASH',
  'HMO',
  'COMPANY',
  'PROGRAM',
  'OTHER',
] as const;
export type PaymentProviderType = (typeof PAYMENT_PROVIDER_TYPES)[number];

export const WARD_TYPES = [
  'GENERAL',
  'PRIVATE',
  'ICU',
  'PEDIATRIC',
  'MATERNITY',
  'ISOLATION',
  'EMERGENCY',
  'OTHER',
] as const;
export type WardType = (typeof WARD_TYPES)[number];

export const BED_TYPES = [
  'STANDARD',
  'ICU',
  'MATERNITY',
  'ISOLATION',
  'PEDIATRIC',
  'RECOVERY',
] as const;
export type BedType = (typeof BED_TYPES)[number];

export const BED_STATUSES = [
  'AVAILABLE',
  'OCCUPIED',
  'MAINTENANCE',
  'OUT_OF_SERVICE',
] as const;
export type BedStatus = (typeof BED_STATUSES)[number];

export const ADMISSION_STATUSES = [
  'ADMITTED',
  'DISCHARGED',
  'TRANSFERRED',
] as const;
export type AdmissionStatus = (typeof ADMISSION_STATUSES)[number];

export const ADMISSION_TYPES = [
  'EMERGENCY',
  'URGENT',
  'ELECTIVE',
  'MATERNITY',
  'SURGICAL',
  'MEDICAL',
] as const;
export type AdmissionType = (typeof ADMISSION_TYPES)[number];

export const MESSAGE_CONTENT_TYPES = [
  'free_text',
  'html',
  'prompt',
  'limited_text',
  'webpage',
] as const;
export type MessageContentType = (typeof MESSAGE_CONTENT_TYPES)[number];

export const MESSAGE_DESTINATIONS = [
  'whatsapp',
  'sms',
  'inapp',
  'email',
  'webpage',
  'mobile_app',
] as const;
export type MessageDestination = (typeof MESSAGE_DESTINATIONS)[number];

export const MESSAGE_TEMPLATE_STATUSES = [
  'draft',
  'active',
  'inactive',
] as const;
export type MessageTemplateStatus = (typeof MESSAGE_TEMPLATE_STATUSES)[number];

export const NOTIFICATION_TYPES = [
  'info',
  'warning',
  'error',
  'success',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const DISCHARGE_TYPES = [
  'DISCHARGED_HOME',
  'DIED',
  'REFERRED',
  'TRANSFERRED',
  'SELF_DISCHARGE',
  'AMA',
] as const;
export type DischargeType = (typeof DISCHARGE_TYPES)[number];
