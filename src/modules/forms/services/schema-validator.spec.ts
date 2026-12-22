import { validateFormData, validateFormSchema } from './schema-validator';
import type { FormSchema } from '../../../shared/domain/emr.types';

describe('validateFormSchema', () => {
  it('accepts a valid flat schema', () => {
    const schema: FormSchema = {
      fields: [
        { key: 'name', label: 'Patient name', type: 'text', required: true },
        { key: 'sex', label: 'Sex', type: 'select', options: ['M', 'F'] },
      ],
    };
    expect(validateFormSchema(schema)).toEqual([]);
  });

  it('rejects a schema without a fields array', () => {
    expect(validateFormSchema({} as FormSchema)).toEqual([
      'Form schema must contain a fields array',
    ]);
  });

  it('rejects missing key/label and duplicate keys', () => {
    const schema: FormSchema = {
      fields: [
        { key: 'a', label: 'A', type: 'text' },
        { key: 'a', label: 'B', type: 'text' },
        { key: '', label: 'C', type: 'text' },
      ],
    };
    const errors = validateFormSchema(schema);
    expect(errors).toContain('Duplicate field key: a');
    expect(errors).toContain('Every field must have a key and a label');
  });

  it('rejects unsupported types', () => {
    const schema: FormSchema = {
      fields: [{ key: 'x', label: 'X', type: 'magic' } as never],
    };
    expect(validateFormSchema(schema)).toContain(
      'Field x has unsupported type magic',
    );
  });

  it('accepts the item (concept/drug) field type', () => {
    const schema: FormSchema = {
      fields: [{ key: 'drug', label: 'Drug', type: 'item' }],
    };
    expect(validateFormSchema(schema)).toEqual([]);
  });

  it('accepts the new form controls', () => {
    const schema: FormSchema = {
      fields: [
        { key: 'patient', label: 'Patient', type: 'patient' },
        { key: 'verified', label: 'Verified patient', type: 'auth-patient' },
        { key: 'dicom', label: 'DICOM', type: 'dicom-test' },
        { key: 'loinc', label: 'LOINC', type: 'loinc-test' },
        { key: 'consent', label: 'Consent', type: 'html', html: '<p>Yes</p>' },
        {
          key: 'hidden',
          label: 'Hidden',
          type: 'hidden',
          valueTemplate: '{{patient.mrn}}',
        },
        { key: 'print', label: 'Print', type: 'print' },
        { key: 'send', label: 'Send', type: 'send-form' },
        { key: 'qr', label: 'QR', type: 'qr-code' },
      ],
    };
    expect(validateFormSchema(schema)).toEqual([]);
  });

  it('requires content for html and hidden controls', () => {
    const schema: FormSchema = {
      fields: [
        { key: 'consent', label: 'Consent', type: 'html' },
        { key: 'hidden', label: 'Hidden', type: 'hidden' },
      ],
    };
    const errors = validateFormSchema(schema);
    expect(errors).toContain(
      'Field consent of type html requires html content',
    );
    expect(errors).toContain(
      'Field hidden of type hidden requires a value template',
    );
  });

  it('validates file uploads by URL', () => {
    const schema: FormSchema = {
      fields: [{ key: 'doc', label: 'Document', type: 'file' }],
    };
    expect(
      validateFormData(schema, {
        doc: { url: 'https://cdn.test/a.pdf', name: 'a.pdf' },
      }),
    ).toEqual([]);
    expect(validateFormData(schema, { doc: { name: 'a.pdf' } })).toContain(
      'Document must contain uploaded file URLs',
    );
  });

  it('validates practitioner selections', () => {
    const schema: FormSchema = {
      fields: [
        { key: 'practitioner', label: 'Practitioner', type: 'practitioner' },
      ],
    };
    expect(
      validateFormData(schema, {
        practitioner: { id: 'staff-1', staffId: 'STF-1', staffName: 'Dr Ada' },
      }),
    ).toEqual([]);
    expect(validateFormData(schema, { practitioner: {} })).toContain(
      'Practitioner must be a selected practitioner',
    );
  });

  it('accepts and validates the camera vitals control', () => {
    const schema: FormSchema = {
      fields: [
        {
          key: 'heartRate',
          label: 'Heart Rate (bpm)',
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
        },
        {
          key: 'respiratoryRate',
          label: 'Respiratory Rate (/min)',
          type: 'number',
        },
        { key: 'hrv', label: 'HRV (RMSSD ms)', type: 'number' },
        { key: 'rppgWaveform', label: 'rPPG waveform', type: 'rppg-waveform' },
      ],
    };
    expect(validateFormSchema(schema)).toEqual([]);
    expect(validateFormData(schema, {})).toContain(
      'Heart Rate (bpm) is required',
    );
    expect(validateFormData(schema, { heartRate: 'fast' })).toContain(
      'Heart Rate (bpm) must be a number',
    );
    expect(validateFormData(schema, { heartRate: 72 })).toEqual([]);
  });

  it('validates rPPG waveform payloads', () => {
    const schema: FormSchema = {
      fields: [
        { key: 'rppgWaveform', label: 'rPPG waveform', type: 'rppg-waveform' },
      ],
    };
    expect(
      validateFormData(schema, {
        rppgWaveform: {
          version: 1,
          source: 'rppg-green-filtered',
          sampleRateHz: 30,
          durationMs: 6000,
          capturedAt: new Date().toISOString(),
          samples: [0.1, -0.2, 0.3],
          rawGreen: [120, 121, 120.5],
        },
      }),
    ).toEqual([]);
    expect(
      validateFormData(schema, {
        rppgWaveform: { samples: ['x'], sampleRateHz: 30, durationMs: 1 },
      }),
    ).toContain('rPPG waveform must be valid rPPG waveform data');
  });

  it('validates department selections', () => {
    const schema: FormSchema = {
      fields: [{ key: 'department', label: 'Department', type: 'department' }],
    };
    expect(
      validateFormData(schema, {
        department: { id: 'dept-1', code: 'OPD', name: 'Outpatients' },
      }),
    ).toEqual([]);
    expect(
      validateFormData(schema, { department: { name: 'Outpatients' } }),
    ).toContain('Department must be a selected department');
  });

  it('requires options for select/radio/checkbox-group and columns for table', () => {
    const schema: FormSchema = {
      fields: [
        { key: 's', label: 'S', type: 'select', options: [] },
        { key: 't', label: 'T', type: 'table', columns: [] },
      ],
    };
    const errors = validateFormSchema(schema);
    expect(errors).toContain('Field s of type select requires options');
    expect(errors).toContain('Field t of type table requires columns');
  });

  it('enforces tab and col container rules with global key uniqueness', () => {
    const schema: FormSchema = {
      fields: [
        {
          key: 'tab1',
          label: 'Vitals',
          type: 'tab',
          fields: [
            { key: 'bp', label: 'BP', type: 'text' },
            { key: 'dup', label: 'Dup', type: 'text' },
          ],
        },
        {
          key: 'tab2',
          label: 'Empty tab',
          type: 'tab',
          fields: [],
        },
        { key: 'dup', label: 'Dup outside', type: 'text' },
        {
          key: 'col1',
          label: 'Col',
          type: 'col',
          fields: [
            { key: 'innerTab', label: 'Nested tab', type: 'tab', fields: [] },
          ],
        },
      ],
    };
    const errors = validateFormSchema(schema);
    expect(errors).toContain('Duplicate field key: dup');
    expect(errors).toContain('Tab tab2 must contain at least one field');
    expect(errors).toContain('Column col1 cannot contain a nested tab field');
  });

  it('accepts valid nested tab + col schemas', () => {
    const schema: FormSchema = {
      fields: [
        {
          key: 'tab1',
          label: 'Clinical',
          type: 'tab',
          fields: [
            {
              key: 'col1',
              label: 'Left',
              type: 'col',
              fields: [{ key: 'bp', label: 'BP', type: 'text' }],
            },
          ],
        },
      ],
    };
    expect(validateFormSchema(schema)).toEqual([]);
  });
});

describe('validateFormData', () => {
  const schema: FormSchema = {
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'age', label: 'Age', type: 'number' },
      { key: 'sex', label: 'Sex', type: 'select', options: ['M', 'F'] },
      {
        key: 'tab1',
        label: 'Clinical',
        type: 'tab',
        fields: [
          { key: 'bp', label: 'BP', type: 'text', required: true },
          { key: 'consent', label: 'Consent', type: 'checkbox' },
        ],
      },
    ],
  };

  it('accepts valid data', () => {
    expect(
      validateFormData(schema, {
        name: 'Ada',
        age: 30,
        sex: 'F',
        bp: '120/80',
        consent: true,
      }),
    ).toEqual([]);
  });

  it('flags missing required fields including those inside tabs', () => {
    const errors = validateFormData(schema, { name: 'Ada' });
    expect(errors).toContain('BP is required');
  });

  it('validates types', () => {
    const errors = validateFormData(schema, {
      name: 'Ada',
      age: 'thirty',
      sex: 'X',
      bp: '120/80',
    });
    expect(errors).toContain('Age must be a number');
    expect(errors).toContain('Sex has an invalid option');
  });

  it('flags an invalid schema root', () => {
    expect(validateFormData({} as FormSchema, {})).toEqual([
      'Form schema is invalid',
    ]);
  });
});

describe('annotate fields', () => {
  it('accepts valid body and organ annotate schemas', () => {
    const schema: FormSchema = {
      fields: [
        {
          key: 'pain',
          label: 'Pain location',
          type: 'annotate',
          annotate: { target: 'body', views: ['front', 'back'] },
        },
        {
          key: 'heartPart',
          label: 'Heart part',
          type: 'annotate',
          annotate: { target: 'organ', organ: 'heart' },
        },
      ],
    };
    expect(validateFormSchema(schema)).toEqual([]);
  });

  it('rejects an annotate field without a valid target', () => {
    const schema: FormSchema = {
      fields: [{ key: 'pain', label: 'Pain', type: 'annotate' } as never],
    };
    expect(validateFormSchema(schema)).toEqual([
      'Field pain of type annotate requires an annotate target (body, dermatome, organ)',
    ]);
  });

  it('requires an organ when the target is organ', () => {
    const schema: FormSchema = {
      fields: [
        {
          key: 'part',
          label: 'Part',
          type: 'annotate',
          annotate: { target: 'organ' },
        },
      ],
    };
    expect(validateFormSchema(schema)).toContain(
      'Field part of type annotate with target organ requires an organ',
    );
  });

  it('validates annotate values', () => {
    const schema: FormSchema = {
      fields: [
        {
          key: 'pain',
          label: 'Pain',
          type: 'annotate',
          annotate: { target: 'body' },
        },
        {
          key: 'level',
          label: 'Level',
          type: 'annotate',
          annotate: { target: 'dermatome' },
        },
      ],
    };
    expect(
      validateFormData(schema, { pain: ['right-knee'], level: 'L4' }),
    ).toEqual([]);
    const errors = validateFormData(schema, {
      pain: 'right-knee',
      level: 4,
    });
    expect(errors).toContain('Pain must be a list of selections');
    expect(errors).toContain('Level must be a single dermatome level');
  });

  it('treats an empty annotate selection as missing when required', () => {
    const schema: FormSchema = {
      fields: [
        {
          key: 'pain',
          label: 'Pain',
          type: 'annotate',
          required: true,
          annotate: { target: 'body' },
        },
      ],
    };
    expect(validateFormData(schema, { pain: [] })).toContain(
      'Pain is required',
    );
  });
});

describe('catalogue item controls', () => {
  it('accepts the item control types in a schema', () => {
    const schema: FormSchema = {
      fields: [
        { key: 'stock', label: 'Stock', type: 'inventory-item' },
        { key: 'product', label: 'Product', type: 'generic-product' },
        { key: 'drug', label: 'Drug', type: 'generic-drug' },
        { key: 'any', label: 'Any', type: 'item' },
      ],
    };
    expect(validateFormSchema(schema)).toEqual([]);
  });

  it('requires a picked catalogue entry', () => {
    const schema: FormSchema = {
      fields: [
        { key: 'drug', label: 'Drug', type: 'generic-drug', required: true },
      ],
    };
    expect(validateFormData(schema, { drug: 'Paracetamol' })).toEqual([
      'Drug must be a catalogue item',
    ]);
    expect(
      validateFormData(schema, {
        drug: { id: 'g1', label: 'Paracetamol', kind: 'GENERIC_DRUG' },
      }),
    ).toEqual([]);
  });
});
