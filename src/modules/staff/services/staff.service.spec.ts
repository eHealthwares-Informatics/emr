import { NotFoundException } from '@nestjs/common';
import { StaffService } from './staff.service';
import { repoMock, listQuery, tenant } from '../../../test-helpers/repo-mock';

describe('StaffService', () => {
  let service: StaffService;
  let repo: ReturnType<typeof repoMock>;

  const staff = {
    id: 'staff-1',
    staffNumber: 'STF-1',
    firstName: 'Ada',
    lastName: 'Obi',
    roleType: 'Doctor',
    department: 'Cardiology',
    isActive: true,
    organizationId: 'org-1',
  };

  beforeEach(() => {
    repo = repoMock();
    service = new StaffService(
      repo as never,
      { claim: jest.fn().mockResolvedValue('user-1') } as never,
    );
  });

  describe('list', () => {
    it('returns paginated data', async () => {
      repo.qbState.list = [staff];
      repo.qbState.total = 1;
      await expect(service.list(listQuery(), tenant)).resolves.toEqual({
        data: [staff],
        total: 1,
      });
    });

    it('applies role/category/department/active filters', async () => {
      repo.qbState.list = [];
      repo.qbState.total = 0;
      await service.list(
        listQuery({
          roleType: 'Doctor',
          category: 'Medical',
          department: 'Card',
          isActive: 'true',
        }),
        tenant,
      );
      const qb = repo.createQueryBuilder.mock.results[0].value;
      expect(qb.andWhere).toHaveBeenCalledWith('staff.role_type = :roleType', {
        roleType: 'Doctor',
      });
      expect(qb.andWhere).toHaveBeenCalledWith('staff.category = :category', {
        category: 'Medical',
      });
      expect(qb.andWhere).toHaveBeenCalledWith('staff.is_active = :isActive', {
        isActive: true,
      });
    });

    it('filters by identity userId for self-scoping', async () => {
      repo.qbState.list = [];
      repo.qbState.total = 0;
      await service.list(listQuery({ userId: 'user-42' }), tenant);
      const qb = repo.createQueryBuilder.mock.results[0].value;
      expect(qb.andWhere).toHaveBeenCalledWith('staff.user_id = :userId', {
        userId: 'user-42',
      });
    });
  });

  describe('get / create / update / remove', () => {
    it('returns a scoped staff member', async () => {
      repo.qbState.getOne = staff;
      await expect(service.get('staff-1', tenant)).resolves.toEqual(staff);
    });

    it('throws NotFound for a missing member', async () => {
      repo.qbState.getOne = null;
      await expect(service.get('missing', tenant)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('auto-generates staffNumber and defaults isActive when creating', async () => {
      const dto = { firstName: 'Ada', lastName: 'Obi', roleType: 'Doctor' };
      const saved = await service.create(dto as never, tenant);
      expect(saved.staffNumber).toMatch(/^STF-/);
      expect(saved.isActive).toBe(true);
      expect(saved.organizationId).toBe('org-1');
    });

    it('preserves a supplied staffNumber', async () => {
      const saved = await service.create(
        { firstName: 'Ada', staffNumber: 'STF-100' } as never,
        tenant,
      );
      expect(saved.staffNumber).toBe('STF-100');
    });

    it('updates fields', async () => {
      repo.qbState.getOne = { ...staff };
      const saved = await service.update(
        'staff-1',
        { department: 'Neurology' },
        tenant,
      );
      expect(saved.department).toBe('Neurology');
    });

    it('soft-removes a staff member', async () => {
      repo.qbState.getOne = staff;
      await expect(service.remove('staff-1', tenant)).resolves.toEqual({
        ok: true,
      });
      expect(repo.softRemove).toHaveBeenCalledWith(staff);
    });
  });

  describe('upsertMe', () => {
    const user = {
      sub: 'user-1',
      organizationId: 'org-1',
      locationId: 'loc-1',
      username: 'amaka@example.com',
      roles: ['website_user'],
      permissions: [],
    };

    it('creates a clinician profile with the sign-up payload fields', async () => {
      repo.qbState.getOne = null;
      const saved = await service.upsertMe(
        user,
        {
          firstName: 'Amaka',
          lastName: 'Okafor',
          email: 'amaka@example.com',
          phone: '08031234567',
          qualification: 'MBBS, FMCP',
          licenceNumber: 'MDCN-123456',
          issuingAuthority: 'mdcn',
          countriesOfPractice: ['Nigeria'],
          countriesOfResidence: ['Nigeria'],
          countriesOfLicence: ['Nigeria'],
          countriesWorkedAt: ['Nigeria'],
          countryOfResidence: 'Nigeria',
          facilities: [
            {
              name: 'Grace Medical Centre',
              type: 'hospital',
              country: 'Nigeria',
              state: 'Lagos',
              source: 'manual',
            },
          ],
          certifications: [
            {
              name: 'MBBS',
              type: 'mbbs',
              speciality: 'Cardiology',
              yearsOfService: '4',
              yearOfCertification: '2018',
            },
          ],
          offersFreeInitialConsultation: true,
          billingPlan: 'professional',
          billingCycle: 'monthly',
          consultationFee: 5000,
          timezone: 'Africa/Lagos',
          slotDuration: '30',
          urgentConsults: true,
          payoutMethod: 'bank',
          accountName: 'Amaka Okafor',
          bankName: 'GTBank',
          bankAccountNumber: '0123456789',
          paymentFrequency: 'weekly',
          engagements: ['chat', 'video'],
        },
        tenant,
      );

      expect(saved.firstName).toBe('Amaka');
      expect(saved.lastName).toBe('Okafor');
      expect(saved.userId).toBe('user-1');
      expect(saved.roleType).toBe('Doctor');
      expect(saved.countriesOfLicence).toEqual(['Nigeria']);
      expect(saved.facilities?.[0]?.name).toBe('Grace Medical Centre');
      expect(saved.certifications?.[0]?.speciality).toBe('Cardiology');
      expect(saved.offersFreeInitialConsultation).toBe(true);
      expect(saved.consultationFee).toBe(5000);
    });

    it('updates an existing profile with new sign-up fields', async () => {
      repo.qbState.getOne = {
        ...staff,
        userId: 'user-1',
        offersFreeInitialConsultation: false,
      };
      const saved = await service.upsertMe(
        user,
        {
          countriesOfLicence: ['Nigeria', 'United Kingdom'],
          facilities: [
            { name: 'Lagos Clinic', type: 'clinic', country: 'Nigeria' },
          ],
          offersFreeInitialConsultation: true,
          speciality: 'Cardiology',
        },
        tenant,
      );

      expect(saved.countriesOfLicence).toEqual(['Nigeria', 'United Kingdom']);
      expect(saved.facilities).toHaveLength(1);
      expect(saved.offersFreeInitialConsultation).toBe(true);
      expect(saved.speciality).toBe('Cardiology');
    });
  });
});
