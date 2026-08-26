import { describe, expect, it } from 'vitest';
import {
  buildFirestoreRepairWritePayload,
  buildRepairedUserProfile,
  stripUndefinedFields,
} from './repairOrphanUserProfile';

/**
 * A first-time sign-in has no Firestore document, so the builder leaves
 * username, phone and isSuperAdmin undefined. Writing that straight to
 * Firestore throws "Unsupported field value: undefined", which the error
 * classifier cannot place — it surfaced to users as the generic
 * "حدث خطأ غير متوقع أثناء الاتصال بقاعدة البيانات." and blocked every new
 * account from ever getting a profile.
 */
const firstTimeUser = {
  uid: 'uid-1',
  email: 'someone@example.com',
  displayName: 'Someone',
} as Parameters<typeof buildRepairedUserProfile>[0];

const undefinedValuedKeys = (value: object) =>
  Object.entries(value)
    .filter(([, item]) => item === undefined)
    .map(([key]) => key);

describe('orphan profile repair payload', () => {
  it('leaves undefined fields on a first-time profile', () => {
    const profile = buildRepairedUserProfile(firstTimeUser);
    expect(undefinedValuedKeys(profile).length).toBeGreaterThan(0);
  });

  it('writes no undefined field for a first-time sign-in', () => {
    const profile = buildRepairedUserProfile(firstTimeUser);
    const payload = buildFirestoreRepairWritePayload(profile, {
      docExists: false,
      existingData: {},
    });

    expect(undefinedValuedKeys(stripUndefinedFields(payload))).toEqual([]);
  });

  it('keeps the fields that carry a value', () => {
    const cleaned = stripUndefinedFields({
      uid: 'uid-1',
      isSuperAdmin: undefined,
      permissions: [],
      status: 'Pending',
      falsy: false,
    });

    expect(cleaned).toEqual({ uid: 'uid-1', permissions: [], status: 'Pending', falsy: false });
    expect('isSuperAdmin' in cleaned).toBe(false);
  });
});
