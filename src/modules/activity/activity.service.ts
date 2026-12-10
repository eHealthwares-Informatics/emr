import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ActivityHttp } from './activity.http';

export type ActivityRunResult = {
  date: string;
  patientId?: string;
  appointments?: number;
  visits?: number;
  encounters?: number;
  prescriptions?: number;
  labs?: number;
  documents?: number;
  skipped?: boolean;
  reason?: string;
  error?: string;
};

/**
 * Daily demo-activity generator for the EMR.
 *
 * Everything is created through the EMR HTTP API (using a service account
 * token), so the normal validation, fan-out (rxsoft prescriptions, LIS lab
 * orders) and audit paths all run. One anchor patient is reused and a
 * per-day target keeps re-runs idempotent.
 */
@Injectable()
export class ActivityService {
  private readonly logger = new Logger(ActivityService.name);
  private readonly http: ActivityHttp;
  private demoLocationId: string | null | undefined;

  constructor(private readonly config: ConfigService) {
    this.http = new ActivityHttp({
      identityUrl: this.identityUrl,
      username: this.config.get<string>('ACTIVITY_SERVICE_USERNAME') ?? 'admin',
      password: this.config.get<string>('ACTIVITY_SERVICE_PASSWORD') ?? 'password',
    });
  }

  async run(): Promise<ActivityRunResult> {
    const today = todayIso();
    if (!this.enabled) {
      return { date: today, skipped: true, reason: 'ACTIVITY_ENABLED is false' };
    }

    const result: ActivityRunResult = { date: today };
    try {
      await this.http.getToken();
      const patient = await this.ensurePatient();
      const patientName = displayName(patient);

      const [forms, item, test] = await Promise.all([
        this.publishedForms(),
        this.firstRxsoftItem(),
        this.firstLisTest(),
      ]);

      result.patientId = patient.patientId;
      result.appointments = await this.ensureAppointments(today);
      const { visit, encounter } = await this.ensureVisitAndEncounter(
        patient,
        patientName,
        today,
      );
      result.visits = visit.created ? 1 : 0;
      result.encounters = encounter.created ? 1 : 0;
      result.prescriptions = await this.ensurePrescriptions(
        patient,
        patientName,
        visit.value,
        encounter.value,
        item,
      );
      result.labs = await this.ensureLabs(
        patient,
        patientName,
        visit.value,
        encounter.value,
        test,
      );
      result.documents = await this.ensureDocuments(
        patient,
        visit.value,
        encounter.value,
        forms,
      );

      this.logger.log(`demo activity complete: ${JSON.stringify(result)}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`demo activity failed: ${message}`);
      result.error = message;
    }
    return result;
  }

  // ── Config ────────────────────────────────────────────────────

  private get identityUrl(): string {
    return (
      this.config.get<string>('ACTIVITY_IDENTITY_URL') ??
      this.config.get<string>('IDENTITY_SERVICE_URL') ??
      'http://localhost:8000'
    ).replace(/\/+$/, '');
  }

  private get emrBase(): string {
    return (
      this.config.get<string>('ACTIVITY_EMR_URL') ??
      `http://localhost:${this.config.get<string>('PORT') ?? '8002'}/api`
    ).replace(/\/+$/, '');
  }

  private get rxsoftBase(): string {
    return (
      this.config.get<string>('ACTIVITY_RXSOFT_URL') ??
      this.config.get<string>('RXSOFT_API_URL') ??
      'http://localhost:8001/api'
    ).replace(/\/+$/, '');
  }

  private get lisBase(): string {
    return (
      this.config.get<string>('ACTIVITY_LIS_URL') ??
      this.config.get<string>('EMR_LIS_API_URL') ??
      'http://localhost:8003'
    ).replace(/\/+$/, '');
  }

  private get enabled(): boolean {
    const raw = this.config.get<string>('ACTIVITY_ENABLED');
    if (raw !== undefined && raw !== '') return raw === 'true';
    return (this.config.get<string>('NODE_ENV') ?? 'development') !== 'production';
  }

  private get target(): number {
    const value = Number(this.config.get<string>('ACTIVITY_TARGET') ?? 3);
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 3;
  }

  private get demoMrn(): string {
    return this.config.get<string>('ACTIVITY_DEMO_MRN') ?? 'DEMO-PATIENT';
  }

  // ── Anchors ───────────────────────────────────────────────────

  private async ensurePatient(): Promise<any> {
    const response = await this.http.get(
      `${this.emrBase}/patients?search=${encodeURIComponent(this.demoMrn)}&limit=20`,
    );
    const rows: any[] = response?.data ?? [];
    const existing = rows.find((row) => row.patientId === this.demoMrn);
    if (existing) return existing;

    this.logger.log(`creating anchor patient ${this.demoMrn}`);
    return this.http.post(`${this.emrBase}/patients`, {
      patientId: this.demoMrn,
      firstName: this.config.get<string>('ACTIVITY_DEMO_FIRST_NAME') ?? 'Demo',
      lastName: this.config.get<string>('ACTIVITY_DEMO_LAST_NAME') ?? 'Patient',
      gender: 'FEMALE',
      dateOfBirth: '1990-01-01',
      phone: this.config.get<string>('ACTIVITY_DEMO_PHONE') ?? '+2349000000001',
      email:
        this.config.get<string>('ACTIVITY_DEMO_EMAIL') ?? 'demo.patient@example.com',
    });
  }

  private async publishedForms(): Promise<Record<string, any>> {
    try {
      const response = await this.http.get(
        `${this.emrBase}/form-definitions?published=true&limit=100`,
      );
      const map: Record<string, any> = {};
      for (const form of response?.data ?? []) map[form.code] = form;
      return map;
    } catch (error) {
      this.logger.warn(`form definitions unavailable: ${error}`);
      return {};
    }
  }

  private async firstRxsoftItem(): Promise<any | null> {
    try {
      const response = await this.http.get(`${this.rxsoftBase}/items?limit=5`);
      const rows = Array.isArray(response) ? response : (response?.data ?? []);
      return rows[0] ?? null;
    } catch (error) {
      this.logger.warn(`rxsoft items unavailable: ${error}`);
      return null;
    }
  }

  private async firstLisTest(): Promise<any | null> {
    try {
      const response = await this.http.get(
        `${this.lisBase}/lis/test-definitions?limit=5`,
      );
      const rows = Array.isArray(response) ? response : (response?.data ?? []);
      return rows[0] ?? null;
    } catch (error) {
      this.logger.warn(`LIS test definitions unavailable: ${error}`);
      return null;
    }
  }

  // ── Generators ────────────────────────────────────────────────

  /**
   * Create today's demo appointments for real patients.
   *
   * The anchor patient is only a fallback: filling the whole list with
   * `DEMO-PATIENT` made the appointments board look fake. Real patients are
   * rotated deterministically by day, and only rows tagged with the demo reason
   * count towards the daily target so repeat runs stay idempotent.
   */
  private async ensureAppointments(today: string): Promise<number> {
    const response = await this.http.get(
      `${this.emrBase}/appointments?date=${today}&limit=200`,
    );
    const todays: any[] = response?.data ?? [];
    const demoReason = 'Routine follow-up (demo activity)';
    const demoToday = todays.filter((row) => row?.reason === demoReason);
    const needed = this.target - demoToday.length;
    if (needed <= 0) return 0;

    const booked = new Set(todays.map((row) => row?.patientId));
    const pool = await this.realPatients();
    const locationId = await this.resolveDemoLocation();
    const slots = ['09:00', '10:00', '11:00', '14:00', '15:00'];

    const dayIndex = Math.floor(Date.parse(`${today}T00:00:00Z`) / 86_400_000);
    const rotated =
      pool.length > 0
        ? pool.map((_, index) => pool[(dayIndex + index) % pool.length])
        : [];
    const selected = rotated
      .filter((row) => row?.patientId && !booked.has(row.patientId))
      .slice(0, needed);

    // No real patients yet: keep the anchor so the demo still has appointments.
    if (selected.length === 0) {
      const anchor = await this.ensurePatient();
      selected.push(anchor);
    }

    let created = 0;
    for (const [index, patient] of selected.entries()) {
      await this.http.post(`${this.emrBase}/appointments`, {
        patientId: patient.patientId,
        patientName: displayName(patient),
        appointmentType: 'CONSULTATION',
        modality: index % 2 === 0 ? 'IN_PERSON' : 'VIDEO',
        date: today,
        startTime: slots[index % slots.length],
        priority: 'ROUTINE',
        reason: demoReason,
        // The service account has no location of its own. Without an explicit
        // site the row gets `location_id = NULL` and disappears from every
        // location-scoped appointment list.
        locationId: locationId ?? undefined,
        scheduleLocation: locationId ?? undefined,
      });
      created += 1;
    }
    return created;
  }

  /**
   * Existing patients in the caller's organisation (anchor excluded).
   *
   * `ACTIVITY_DEMO_MRNS` (comma-separated) pins the rotation to a specific
   * demo cohort; otherwise every real patient is eligible.
   */
  private async realPatients(): Promise<any[]> {
    try {
      const response = await this.http.get(`${this.emrBase}/patients?limit=200`);
      const rows: any[] = (response?.data ?? []).filter(
        (row: any) => row?.patientId && row.patientId !== this.demoMrn,
      );
      const configured = this.demoMrns;
      if (configured.length === 0) return rows;

      const byId = new Map(rows.map((row: any) => [row.patientId, row]));
      return configured
        .map((mrn) => byId.get(mrn))
        .filter((row): row is any => Boolean(row));
    } catch (error) {
      this.logger.warn(`patient list unavailable: ${String(error)}`);
      return [];
    }
  }

  /** MRNs that should receive the daily demo appointments, in rotation order. */
  private get demoMrns(): string[] {
    return (this.config.get<string>('ACTIVITY_DEMO_MRNS') ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
  }

  /** A real clinical site for demo rows (env override, else the first one). */
  private async resolveDemoLocation(): Promise<string | null> {
    if (this.demoLocationId !== undefined) return this.demoLocationId;

    const configured =
      this.config.get<string>('ACTIVITY_LOCATION_ID') ?? null;
    if (configured) {
      this.demoLocationId = configured;
      return configured;
    }

    try {
      const response = await this.http.get(`${this.emrBase}/locations?limit=20`);
      const rows: any[] = response?.data ?? [];
      this.demoLocationId =
        rows.find((row) => row?.isActive !== false)?.id ?? rows[0]?.id ?? null;
    } catch (error) {
      this.logger.warn(`demo location lookup failed: ${String(error)}`);
      this.demoLocationId = null;
    }
    return this.demoLocationId ?? null;
  }

  private async ensureVisitAndEncounter(
    patient: any,
    patientName: string,
    today: string,
  ): Promise<{ visit: { value: any; created: boolean }; encounter: { value: any; created: boolean } }> {
    const visits = await this.http.get(
      `${this.emrBase}/visits?patientId=${encodeURIComponent(
        patient.patientId,
      )}&limit=100`,
    );
    let visit = (visits?.data ?? []).find(
      (row: any) =>
        isToday(row.createdAt) || String(row.startDatetime ?? '').startsWith(today),
    );
    let visitCreated = false;
    if (!visit) {
      visit = await this.http.post(`${this.emrBase}/visits`, {
        patientId: patient.patientId,
        patientName,
        visitType: 'OUTPATIENT',
      });
      visitCreated = true;
    }

    const encounters = await this.http.get(
      `${this.emrBase}/encounters?patientId=${encodeURIComponent(
        patient.patientId,
      )}&limit=100`,
    );
    let encounter = (encounters?.data ?? []).find((row: any) =>
      isToday(row.createdAt),
    );
    let encounterCreated = false;
    if (!encounter) {
      encounter = await this.http.post(`${this.emrBase}/encounters`, {
        patientId: patient.patientId,
        visitId: visit.id,
        encounterType: 'CONSULTATION',
        reason: 'Routine follow-up (demo activity)',
      });
      encounterCreated = true;
    }

    return {
      visit: { value: visit, created: visitCreated },
      encounter: { value: encounter, created: encounterCreated },
    };
  }

  private async ensurePrescriptions(
    patient: any,
    patientName: string,
    visit: any,
    encounter: any,
    item: any | null,
  ): Promise<number> {
    const response = await this.http.get(
      `${this.emrBase}/requests?patientId=${encodeURIComponent(
        patient.patientId,
      )}&requestType=PRESCRIPTION&limit=200`,
    );
    const existing = (response?.data ?? []).filter((row: any) =>
      isToday(row.createdAt),
    ).length;

    let created = 0;
    for (let index = existing; index < this.target; index += 1) {
      const line: Record<string, unknown> = {
        name: item?.name ?? 'Paracetamol 500mg',
        quantity: 10,
        dose: '500',
        doseUnit: 'mg',
        frequency: '2x daily',
        route: 'oral',
        instructions: 'Take after meals (demo activity)',
      };
      if (item?.id) {
        line.itemKind = 'STOCK_ITEM';
        line.code = item.id;
      } else {
        line.itemKind = 'GENERIC_DRUG';
        line.code = 'DEMO-DRUG';
      }
      await this.http.post(`${this.emrBase}/requests`, {
        patientId: patient.patientId,
        patientName,
        visitId: visit?.id,
        encounterId: encounter?.id,
        requestType: 'PRESCRIPTION',
        priority: 'ROUTINE',
        diagnosis: 'General malaise (demo)',
        clinicalNotes: 'Generated by daily demo activity',
        items: [line],
      });
      created += 1;
    }
    return created;
  }

  private async ensureLabs(
    patient: any,
    patientName: string,
    visit: any,
    encounter: any,
    test: any | null,
  ): Promise<number> {
    if (!test?.id) {
      this.logger.warn('no LIS test definition found; skipping lab orders');
      return 0;
    }
    const response = await this.http.get(
      `${this.emrBase}/requests?patientId=${encodeURIComponent(
        patient.patientId,
      )}&requestType=LAB&limit=200`,
    );
    const existing = (response?.data ?? []).filter((row: any) =>
      isToday(row.createdAt),
    ).length;

    let created = 0;
    for (let index = existing; index < this.target; index += 1) {
      await this.http.post(`${this.emrBase}/requests`, {
        patientId: patient.patientId,
        patientName,
        visitId: visit?.id,
        encounterId: encounter?.id,
        requestType: 'LAB',
        priority: 'ROUTINE',
        diagnosis: 'Routine screening (demo)',
        clinicalNotes: 'Generated by daily demo activity',
        items: [
          {
            name: test.name ?? 'Complete Blood Count',
            itemKind: 'LOINC_TEST',
            testDefinitionId: test.id,
            code: test.code ?? test.id,
            sampleType: 'blood',
          },
        ],
      });
      created += 1;
    }
    return created;
  }

  private async ensureDocuments(
    patient: any,
    visit: any,
    encounter: any,
    forms: Record<string, any>,
  ): Promise<number> {
    const response = await this.http.get(
      `${this.emrBase}/form-submissions?patientId=${encodeURIComponent(
        patient.patientId,
      )}&limit=200`,
    );
    const existing = (response?.data ?? []).filter((row: any) =>
      isToday(row.createdAt),
    ).length;

    const cycle = ['CLINICAL_NOTE', 'VITALS'];
    let created = 0;
    for (let index = existing; index < this.target; index += 1) {
      const code = cycle[index % cycle.length];
      const form = forms[code];
      if (!form?.id) {
        this.logger.warn(`form definition ${code} is not published`);
        continue;
      }
      await this.http.post(`${this.emrBase}/form-submissions`, {
        formDefinitionId: form.id,
        patientId: patient.patientId,
        visitId: visit?.id,
        encounterId: encounter?.id,
        status: 'SUBMITTED',
        dataJson:
          code === 'VITALS' ? demoVitals(index) : demoClinicalNote(index),
      });
      created += 1;
    }
    return created;
  }
}

function displayName(patient: any): string {
  return (
    [patient?.firstName, patient?.lastName].filter(Boolean).join(' ') ||
    patient?.patientId ||
    'Demo Patient'
  );
}

/** `YYYY-MM-DD` in server-local terms (matches the appointment date column). */
function todayIso(date = new Date()): string {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

function isToday(value: unknown): boolean {
  return typeof value === 'string' && value.slice(0, 10) === todayIso();
}

function demoVitals(seed: number): Record<string, unknown> {
  return {
    temperature: 36.5 + (seed % 5) * 0.1,
    heartRate: 68 + (seed % 7) * 2,
    respiratoryRate: 16 + (seed % 3),
    bloodPressureSystolic: 118 + (seed % 6),
    bloodPressureDiastolic: 76 + (seed % 5),
    oxygenSaturation: 97 + (seed % 2),
    weight: 64 + (seed % 4),
    height: 167,
    bloodGlucose: 92 + (seed % 8),
    painScore: seed % 3,
    notes: 'Recorded by daily demo activity',
  };
}

function demoClinicalNote(seed: number): Record<string, unknown> {
  return {
    chiefComplaint: 'General malaise and mild headache',
    historyOfPresentingIllness:
      'Symptoms started a few days ago, no fever, no vomiting. Demo record.',
    pastMedicalHistory: 'No known chronic illness',
    medications: 'None currently',
    allergies: 'No known drug allergies',
    reviewOfSystems: 'Other systems unremarkable',
    physicalExam: 'Alert, well hydrated, no acute distress',
    assessment: 'Viral upper respiratory tract infection (demo)',
    plan: 'Rest, hydration, review in one week',
    followUp: `Follow up in ${5 + (seed % 2)} days`,
  };
}
