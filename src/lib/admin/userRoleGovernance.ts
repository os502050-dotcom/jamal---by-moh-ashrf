import {
  collection,
  doc,
  getDocs,
  setDoc,
  type Firestore
} from 'firebase/firestore';
import {
  getGovernanceRoleLabel,
  isGovernanceTestAccount,
  mapUserRoleToBoardPosition,
  mapUserRoleToStaffPosition,
  normalizeGovernanceEmail,
  normalizeGovernanceRole,
  USER_GOVERNANCE_ROLE_OPTIONS
} from '../../../shared/governance/userRoleMappings';
import type { User } from '../../types';

export {
  getGovernanceRoleLabel,
  USER_GOVERNANCE_ROLE_OPTIONS
} from '../../../shared/governance/userRoleMappings';

export type GovernanceSyncAction =
  | { type: 'staff'; action: 'create' | 'update'; id: string; position: string }
  | { type: 'board'; action: 'create' | 'update'; id: string; position: string }
  | { type: 'staff-deactivate'; id: string; reason: string }
  | { type: 'board-deactivate'; id: string; reason: string }
  | { type: 'skip'; reason: string };

export type GovernanceSyncResult = {
  actions: GovernanceSyncAction[];
  skipped: boolean;
};

type GovernanceUser = Pick<
  User,
  | 'uid'
  | 'name'
  | 'email'
  | 'phone'
  | 'role'
  | 'status'
  | 'createdAt'
  | 'organizationId'
  | 'personalSignature'
  | 'signature'
  | 'signatureType'
  | 'signatureImageUrl'
  | 'signatureStoragePath'
>;

function signatureSyncPatch(user: GovernanceUser): Record<string, unknown> {
  const personalSignature = user.personalSignature || user.signature;
  if (!personalSignature && !user.signatureImageUrl && !user.signatureType) return {};
  return {
    personalSignature: personalSignature || '',
    signatureType: user.signatureType || 'typed',
    signatureImageUrl: user.signatureImageUrl || undefined,
    signatureStoragePath: user.signatureStoragePath || undefined
  };
}

function staffCollection(db: Firestore, orgId: string) {
  return collection(db, 'organizations', orgId, 'staffMembers');
}

function boardCollection(db: Firestore, orgId: string) {
  return collection(db, 'organizations', orgId, 'boardMembers');
}

function findStaffMatch(
  staffDocs: Array<{ id: string; data: () => Record<string, unknown> }>,
  user: GovernanceUser
) {
  const email = normalizeGovernanceEmail(user.email);
  for (const docSnap of staffDocs) {
    const data = docSnap.data();
    if (data.linkedUserId === user.uid) return docSnap;
    if (email && normalizeGovernanceEmail(String(data.email || '')) === email) return docSnap;
  }
  return null;
}

function findBoardMatch(
  boardDocs: Array<{ id: string; data: () => Record<string, unknown> }>,
  user: GovernanceUser
) {
  const email = normalizeGovernanceEmail(user.email);
  for (const docSnap of boardDocs) {
    const data = docSnap.data();
    if (data.linkedUserId === user.uid) return docSnap;
    if (email && normalizeGovernanceEmail(String(data.contact || '')) === email) return docSnap;
  }
  return null;
}

function isSamePerson(
  data: Record<string, unknown>,
  user: GovernanceUser,
  emailField: 'email' | 'contact'
): boolean {
  return (
    data.linkedUserId === user.uid ||
    normalizeGovernanceEmail(String(data[emailField] || '')) === normalizeGovernanceEmail(user.email)
  );
}

export async function syncUserToGovernance(
  user: GovernanceUser,
  db: Firestore
): Promise<GovernanceSyncResult> {
  const actions: GovernanceSyncAction[] = [];

  if (user.status !== 'Approved') {
    return { actions: [{ type: 'skip', reason: 'not approved' }], skipped: true };
  }
  if (isGovernanceTestAccount(user)) {
    return { actions: [{ type: 'skip', reason: 'test account' }], skipped: true };
  }

  const organizationId = user.organizationId?.trim();
  if (!organizationId) {
    return { actions: [{ type: 'skip', reason: 'missing organizationId' }], skipped: true };
  }

  const role = normalizeGovernanceRole(user.role);
  const boardSpec = mapUserRoleToBoardPosition(role);
  const staffPosition = mapUserRoleToStaffPosition(role);

  if (!boardSpec && !staffPosition) {
    return { actions: [{ type: 'skip', reason: `unsupported role: ${role}` }], skipped: true };
  }

  const [staffSnap, boardSnap] = await Promise.all([
    getDocs(staffCollection(db, organizationId)),
    getDocs(boardCollection(db, organizationId))
  ]);

  const staffDocs = staffSnap.docs;
  const boardDocs = boardSnap.docs;
  const now = new Date().toISOString();

  let boardMemberOrder = boardDocs.reduce((max, docSnap) => {
    const order = Number(docSnap.data().order || 0);
    return order >= 10 ? Math.max(max, order) : max;
  }, 9);

    if (boardSpec) {
      const existing = findBoardMatch(boardDocs, user);
      const existingData = existing?.data() || {};
      const order = role === 'BoardMember' ? ++boardMemberOrder : boardSpec.order;
    const id = existing?.id || doc(boardCollection(db, organizationId)).id;

    await setDoc(
      doc(db, 'organizations', organizationId, 'boardMembers', id),
      {
        id,
        name: user.name,
        position: boardSpec.position,
        order,
        bio: existingData.bio || '',
        joinedAt: existingData.joinedAt || user.createdAt || now.slice(0, 10),
        committees: existingData.committees || [],
        contact: user.email || existingData.contact || '',
        membershipStatus: 'active',
        linkedUserId: user.uid,
        organizationId,
        syncedFromUserRole: role,
        updatedAt: now,
        ...signatureSyncPatch(user),
        ...(existing ? {} : { createdAt: user.createdAt || now })
      },
      { merge: true }
    );

    actions.push({
      type: 'board',
      action: existing ? 'update' : 'create',
      id,
      position: boardSpec.position
    });

    if (!staffPosition) {
      for (const staffDoc of staffDocs) {
        const data = staffDoc.data();
        if (!isSamePerson(data, user, 'email')) continue;
        actions.push({
          type: 'staff-deactivate',
          id: staffDoc.id,
          reason: 'role maps to board only'
        });
        await setDoc(
          doc(db, 'organizations', organizationId, 'staffMembers', staffDoc.id),
          {
            isActive: false,
            deactivatedReason: 'synced_to_board_role',
            updatedAt: now
          },
          { merge: true }
        );
      }
    }

    // BoardChairman is assignable in admin UI but not in GOVERNANCE_ROLES server enum;
    // this branch deactivates conflicting executive staff records when the role is set.
    if (role === 'BoardChairman') {
      const wrongExecutive = staffDocs.find(docSnap => {
        const data = docSnap.data();
        return (
          isSamePerson(data, user, 'email') &&
          String(data.position || '').includes('تنفيذ')
        );
      });
      if (wrongExecutive) {
        actions.push({
          type: 'staff-deactivate',
          id: wrongExecutive.id,
          reason: 'رئيس المجلس — إزالة من منصب المدير التنفيذي'
        });
        await setDoc(
          doc(db, 'organizations', organizationId, 'staffMembers', wrongExecutive.id),
          {
            isActive: false,
            deactivatedReason: 'synced_to_board_chairman',
            updatedAt: now
          },
          { merge: true }
        );
      }
    }
  }

  if (staffPosition) {
    const existing = findStaffMatch(staffDocs, user);
    const existingData = existing?.data() || {};
    const id = existing?.id || doc(staffCollection(db, organizationId)).id;

    await setDoc(
      doc(db, 'organizations', organizationId, 'staffMembers', id),
      {
        id,
        name: user.name,
        position: staffPosition,
        nationalId: existingData.nationalId || '',
        phone: user.phone || existingData.phone || '',
        email: user.email || existingData.email || '',
        salaryPiasters: existingData.salaryPiasters ?? existingData.salary ?? 0,
        isActive: true,
        linkedUserId: user.uid,
        organizationId,
        syncedFromUserRole: role,
        status: 'active',
        updatedAt: now,
        ...signatureSyncPatch(user),
        ...(existing ? {} : { createdAt: user.createdAt || now })
      },
      { merge: true }
    );

    actions.push({
      type: 'staff',
      action: existing ? 'update' : 'create',
      id,
      position: staffPosition
    });

    if (!boardSpec) {
      for (const boardDoc of boardDocs) {
        const data = boardDoc.data();
        if (!isSamePerson(data, user, 'contact')) continue;
        if (data.membershipStatus === 'inactive') continue;
        actions.push({
          type: 'board-deactivate',
          id: boardDoc.id,
          reason: 'role maps to staff only'
        });
        await setDoc(
          doc(db, 'organizations', organizationId, 'boardMembers', boardDoc.id),
          {
            membershipStatus: 'inactive',
            deactivatedReason: 'synced_to_staff_role',
            updatedAt: now
          },
          { merge: true }
        );
      }
    }
  }

  return { actions, skipped: false };
}

export async function maybeSyncUserToGovernance(
  user: GovernanceUser,
  db: Firestore
): Promise<GovernanceSyncResult | null> {
  if (user.status !== 'Approved' || !user.organizationId) return null;
  return syncUserToGovernance(user, db);
}
