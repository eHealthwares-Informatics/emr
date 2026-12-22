import { starterFormAccess, starterFormDefinitions } from './forms';
import { validateFormSchema } from '../../forms/services/schema-validator';

describe('starter form definitions', () => {
  it('defines a Camera Vitals form using the camera vitals control', () => {
    const form = starterFormDefinitions.find(
      (entry) => entry.code === 'CAMERA_VITALS',
    );
    expect(form).toBeDefined();
    expect(form?.category).toBe('VITALS');
    expect(form?.isPublished).toBe(true);

    const heartRate = form?.schemaJson?.fields.find(
      (field) => field.key === 'heartRate',
    );
    expect(heartRate).toMatchObject({
      type: 'vitals-camera',
      required: true,
      vitals: {
        durationSeconds: 25,
        targets: {
          respiratoryRate: 'respiratoryRate',
          hrv: 'hrv',
          waveform: 'rppgWaveform',
        },
      },
    });
    expect(form?.schemaJson?.fields.some((field) => field.key === 'hrv')).toBe(
      true,
    );
    expect(
      form?.schemaJson?.fields.some(
        (field) =>
          field.key === 'rppgWaveform' && field.type === 'rppg-waveform',
      ),
    ).toBe(true);
    expect(validateFormSchema(form?.schemaJson as never)).toEqual([]);
  });

  it('grants clinicians and auditors access to Camera Vitals', () => {
    expect(
      starterFormAccess.some(
        (entry) =>
          entry.roleCode === 'emr_clinician' &&
          entry.formCode === 'CAMERA_VITALS',
      ),
    ).toBe(true);
    expect(
      starterFormAccess.some(
        (entry) =>
          entry.roleCode === 'auditor' && entry.formCode === 'CAMERA_VITALS',
      ),
    ).toBe(true);
  });
});
