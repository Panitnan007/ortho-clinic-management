import { ALL_ROLES, roleAllowed } from './roles.js';

describe('roleAllowed', () => {
  it('routes without @Roles are for clinic staff only', () => {
    for (const role of ['ADMIN', 'DENTIST', 'STAFF'] as const) expect(roleAllowed(undefined, role)).toBe(true);
    expect(roleAllowed(undefined, 'PATIENT')).toBe(false);
    expect(roleAllowed([], 'PATIENT')).toBe(false);
  });

  it('a patient reaches only routes that name PATIENT', () => {
    expect(roleAllowed(['PATIENT'], 'PATIENT')).toBe(true);
    expect(roleAllowed(ALL_ROLES, 'PATIENT')).toBe(true);
    expect(roleAllowed(['ADMIN', 'STAFF'], 'PATIENT')).toBe(false);
  });

  it('staff are held to the listed roles', () => {
    expect(roleAllowed(['ADMIN'], 'STAFF')).toBe(false);
    expect(roleAllowed(['PATIENT'], 'ADMIN')).toBe(false);
    expect(roleAllowed(['ADMIN', 'STAFF'], 'STAFF')).toBe(true);
  });
});
