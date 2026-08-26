import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import {
  authorizationRequestIdParamSchema,
  beneficiariesListQuerySchema,
  createUserBodySchema,
  emailTemplatesPatchSchema,
  sendWelcomeEmailBodySchema,
  type BeneficiariesListQuery,
  type CreateUserBody,
  type EmailTemplatesPatch,
  type SendWelcomeEmailBody,
  type UpdateUserAuthorizationBody,
  updateUserAuthorizationBodySchema,
  userUidParamSchema
} from '../../shared/api-types';
import { computePendingSensitiveGrants } from '../../shared/rbac';
import { staffIdParamSchema } from '../../shared/api-types/finance';
import { BRANDING } from '../config/branding';
import { PRIMARY_ORGANIZATION_ID, SMTP_NOT_CONFIGURED_AR } from '../config/constants';
import { getErrorMessage } from '../config/env';
import { requireApiAuth, type AuthenticatedRequest } from '../middleware/auth';
import { ROLE_PERMISSIONS, requirePermission, requireOrganizationAccess, mergeEffectivePermissions } from '../middleware/permissions';
import { validateBody, validateParams, validateQuery, type ValidatedRequest } from '../middleware/validateRequest';
import { getAdminAuth, getAdminDb } from '../services/firebaseAdmin';
import {
  approvePendingAuthorizationRequest,
  createPendingAuthorizationRequest,
  isSelfAuthorizationEdit,
  rejectPendingAuthorizationRequest,
  writeGovernanceAuditLog
} from '../services/authorizationRequests';
import { paginateOrderedQuery } from '../utils/pagination';
import { serializeFirestoreTimestamp } from '../utils/firestore';
import {
  buildBoardNoticeEmailContent,
  buildWelcomeEmailContent,
  createSmtpTransporter,
  getEmailTemplatesForApi,
  isSmtpConfigured,
  resolveEmailTemplatesConfig,
  resolveMailSender,
  saveEmailTemplatesPatch,
  sendBrandedMail
} from '../services/email';

export const adminRouter = Router();

adminRouter.get(
  '/beneficiaries',
  requireApiAuth,
  requirePermission('view_beneficiaries'),
  validateQuery(beneficiariesListQuerySchema),
  async (req, res) => {
    try {
      const user = (req as AuthenticatedRequest).user!;
      const { organizationId, limit, startAfter } = (
        req as ValidatedRequest<unknown, unknown, BeneficiariesListQuery>
      ).validatedQuery!;

      requireOrganizationAccess(req, organizationId);

      const beneficiariesCollection = getAdminDb()
        .collection('organizations')
        .doc(organizationId)
        .collection('beneficiaries');

      const beneficiariesQuery = beneficiariesCollection.orderBy('createdAt', 'desc');
      const page = await paginateOrderedQuery(beneficiariesQuery, beneficiariesCollection, {
        limit,
        startAfter,
        mapDocument: docSnap => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            fullName: String(data.fullName || ''),
            nationalId: data.nationalId ? String(data.nationalId) : null,
            phone: data.phone ? String(data.phone) : null,
            status: data.status ? String(data.status) : null,
            createdAt: serializeFirestoreTimestamp(data.createdAt)
          };
        }
      });

      return res.status(200).json(page);
    } catch (error: unknown) {
      const status = Number((error as { status?: number })?.status) || 500;
      return res.status(status).json({ error: getErrorMessage(error, 'Failed to load beneficiaries.') });
    }
  }
);

adminRouter.post('/users', requireApiAuth, requirePermission('manage_users'), validateBody(createUserBodySchema), async (req, res) => {
  try {
    const body = (req as ValidatedRequest<CreateUserBody>).validatedBody!;
    const {
      name,
      username,
      email,
      role,
      permissions,
      organizationId,
      branchId,
      imageurl
    } = body;

    const requestUser = requireOrganizationAccess(req, organizationId);
    if (!Object.hasOwn(ROLE_PERMISSIONS, role)) {
      return res.status(400).json({ error: 'Unsupported role.' });
    }

    const normalizedEmail = email;
    const displayName = name;
    const normalizedPermissions = permissions;

    // A brand-new account has no prior effective permissions, so any
    // sensitive permission in the request that isn't already implied by the
    // chosen role is a fresh grant and must wait for a second admin's
    // approval — see shared/rbac/sensitivePermissions.ts.
    const pendingSensitivePermissions = computePendingSensitiveGrants(role, normalizedPermissions, []);
    const immediateCustomPermissions = normalizedPermissions.filter(
      permission => !pendingSensitivePermissions.includes(permission)
    );

    const createdUser = await getAdminAuth().createUser({
      email: normalizedEmail,
      displayName,
      emailVerified: false,
      disabled: false
    });
    const uid = createdUser.uid;
    const mergedPermissions = mergeEffectivePermissions(role, immediateCustomPermissions);
    const accessibleOrganizations = [organizationId];
    await getAdminAuth().setCustomUserClaims(uid, {
      role,
      organizationId,
      accessibleOrganizations,
      permissions: mergedPermissions,
      isSuperAdmin: false,
      status: 'Approved'
    });

    const userData = {
      uid,
      name: displayName,
      username: username || normalizedEmail.split('@')[0],
      email: normalizedEmail,
      role,
      permissions: immediateCustomPermissions,
      status: 'Approved',
      createdAt: new Date().toISOString(),
      organizationId,
      accessibleOrganizations,
      branchId,
      imageurl: imageurl || ''
    };

    await getAdminDb().collection('users').doc(uid).set({
      ...userData,
      createdBy: requestUser.uid,
      createdAt: FieldValue.serverTimestamp()
    });

    let pendingApprovalRequestId: string | null = null;
    if (pendingSensitivePermissions.length > 0) {
      pendingApprovalRequestId = await createPendingAuthorizationRequest({
        organizationId,
        targetUid: uid,
        requestedBy: requestUser.uid,
        role,
        accountStatus: 'Approved',
        accessibleOrganizations,
        finalPermissions: mergeEffectivePermissions(role, normalizedPermissions),
        immediatePermissions: mergedPermissions,
        pendingSensitivePermissions
      });
    } else {
      await writeGovernanceAuditLog({
        organizationId,
        action: 'CREATE_USER',
        actorId: requestUser.uid,
        targetUid: uid,
        details: { role, permissions: immediateCustomPermissions }
      });
    }

    return res.status(201).json({
      uid,
      email: normalizedEmail,
      userData,
      ...(pendingApprovalRequestId
        ? { pendingApproval: true, requestId: pendingApprovalRequestId, pendingSensitivePermissions }
        : {})
    });
  } catch (error: unknown) {
    console.error('Admin create user error:', error);
    res.status(500).json({ error: getErrorMessage(error, 'Failed to create user.') });
  }
});

adminRouter.patch(
  '/users/:uid/authorization',
  requireApiAuth,
  requirePermission('manage_users'),
  validateParams(userUidParamSchema),
  validateBody(updateUserAuthorizationBodySchema),
  async (req, res) => {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const { uid } = (req as ValidatedRequest<UpdateUserAuthorizationBody, { uid: string }>).validatedParams!;
    const { role, permissions, organizationId: requestedOrganizationId, status, name, username, email } = (
      req as ValidatedRequest<UpdateUserAuthorizationBody>
    ).validatedBody!;

    // No one edits their own role, permissions or status through this route —
    // not even an Admin. A second manage_users holder must make the change,
    // and any sensitive permission it grants still needs a third party's
    // approval below. This closes the self-escalation path where an Admin
    // could otherwise hand themselves e.g. approve_finance.
    if (isSelfAuthorizationEdit(uid, user.uid)) {
      return res.status(403).json({
        error: 'لا يمكنك تعديل صلاحياتك أو دورك الخاص. يلزم أن يقوم مسؤول آخر بهذا التعديل.'
      });
    }

    const organizationId =
      requestedOrganizationId?.trim() ||
      user.organizationId ||
      PRIMARY_ORGANIZATION_ID;

    if (!Object.hasOwn(ROLE_PERMISSIONS, role)) return res.status(400).json({ error: 'Invalid user or role.' });
    requireOrganizationAccess(req, organizationId);

    const existingSnap = await getAdminDb().collection('users').doc(uid).get();
    if (!existingSnap.exists) return res.status(404).json({ error: 'User not found.' });
    const existingRole = String(existingSnap.get('role') || '');
    const existingPermissions = Array.isArray(existingSnap.get('permissions'))
      ? (existingSnap.get('permissions') as unknown[]).map(String)
      : [];
    const previousEffectivePermissions = mergeEffectivePermissions(existingRole, existingPermissions);

    const normalizedPermissions = permissions;
    const normalizedEmail = email;
    const accessibleOrganizations = [organizationId];

    // Sensitive permissions (manage_finance, approve_finance, manage_budget,
    // manage_payroll) that aren't already implied by the new role, and that
    // the user didn't already have, are staged for a second approver instead
    // of being applied here — see server/services/authorizationRequests.ts.
    const pendingSensitivePermissions = computePendingSensitiveGrants(
      role,
      normalizedPermissions,
      previousEffectivePermissions
    );
    const immediateCustomPermissions = normalizedPermissions.filter(
      permission => !pendingSensitivePermissions.includes(permission)
    );

    await getAdminAuth().updateUser(uid, {
      disabled: status === 'Rejected',
      displayName: typeof name === 'string' && name.trim() ? name.trim() : undefined,
      email: normalizedEmail
    });
    const mergedPermissions = mergeEffectivePermissions(role, immediateCustomPermissions);
    await getAdminAuth().setCustomUserClaims(uid, {
      role,
      organizationId,
      accessibleOrganizations,
      permissions: mergedPermissions,
      isSuperAdmin: false,
      status
    });
    if (status === 'Rejected') await getAdminAuth().revokeRefreshTokens(uid);
    await getAdminDb().collection('users').doc(uid).set({
      role,
      permissions: immediateCustomPermissions,
      organizationId,
      accessibleOrganizations,
      status,
      ...(name ? { name } : {}),
      ...(username !== undefined ? { username: username.trim() } : {}),
      ...(normalizedEmail ? { email: normalizedEmail } : {}),
      updatedBy: user.uid,
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });

    let pendingApprovalRequestId: string | null = null;
    if (pendingSensitivePermissions.length > 0) {
      pendingApprovalRequestId = await createPendingAuthorizationRequest({
        organizationId,
        targetUid: uid,
        requestedBy: user.uid,
        role,
        accountStatus: status,
        accessibleOrganizations,
        finalPermissions: mergeEffectivePermissions(role, normalizedPermissions),
        immediatePermissions: mergedPermissions,
        pendingSensitivePermissions
      });
    } else {
      await writeGovernanceAuditLog({
        organizationId,
        action: 'UPDATE_USER_AUTHORIZATION',
        actorId: user.uid,
        targetUid: uid,
        details: {
          previousRole: existingRole,
          role,
          permissions: immediateCustomPermissions,
          status
        }
      });
    }

    return res.status(200).json({
      success: true,
      ...(pendingApprovalRequestId
        ? { pendingApproval: true, requestId: pendingApprovalRequestId, pendingSensitivePermissions }
        : {})
    });
  } catch (error: unknown) {
    const status = Number((error as { status?: number })?.status) || 500;
    return res.status(status).json({ error: getErrorMessage(error, 'Failed to update user authorization.') });
  }
});

adminRouter.post(
  '/authorization-requests/:requestId/approve',
  requireApiAuth,
  requirePermission('manage_users'),
  validateParams(authorizationRequestIdParamSchema),
  async (req, res) => {
    try {
      const user = (req as AuthenticatedRequest).user!;
      const { requestId } = (req as ValidatedRequest<unknown, { requestId: string }>).validatedParams!;
      const result = await approvePendingAuthorizationRequest({
        organizationId: user.organizationId,
        requestId,
        approverUid: user.uid
      });
      return res.status(200).json({ success: true, ...result });
    } catch (error: unknown) {
      const status = Number((error as { status?: number })?.status) || 500;
      return res.status(status).json({ error: getErrorMessage(error, 'Failed to approve authorization request.') });
    }
  }
);

adminRouter.post(
  '/authorization-requests/:requestId/reject',
  requireApiAuth,
  requirePermission('manage_users'),
  validateParams(authorizationRequestIdParamSchema),
  async (req, res) => {
    try {
      const user = (req as AuthenticatedRequest).user!;
      const { requestId } = (req as ValidatedRequest<unknown, { requestId: string }>).validatedParams!;
      await rejectPendingAuthorizationRequest({
        organizationId: user.organizationId,
        requestId,
        approverUid: user.uid
      });
      return res.status(200).json({ success: true });
    } catch (error: unknown) {
      const status = Number((error as { status?: number })?.status) || 500;
      return res.status(status).json({ error: getErrorMessage(error, 'Failed to reject authorization request.') });
    }
  }
);

adminRouter.delete('/users/:uid', requireApiAuth, requirePermission('manage_users'), async (req, res) => {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const uid = String(req.params.uid || '');
    if (!uid || uid === user.uid) return res.status(400).json({ error: 'Invalid target user.' });
    const userDocument = await getAdminDb().collection('users').doc(uid).get();
    if (!userDocument.exists) return res.status(404).json({ error: 'User not found.' });
    requireOrganizationAccess(req, String(userDocument.get('organizationId') || ''));
    await getAdminAuth().deleteUser(uid);
    await userDocument.ref.delete();
    return res.status(200).json({ success: true });
  } catch (error: unknown) {
    const status = Number((error as { status?: number })?.status) || 500;
    return res.status(status).json({ error: getErrorMessage(error, 'Failed to delete user.') });
  }
});

adminRouter.post(
  '/send-welcome-email',
  requireApiAuth,
  requirePermission('manage_users'),
  validateBody(sendWelcomeEmailBodySchema),
  async (req, res) => {
  try {
    const requestUser = (req as AuthenticatedRequest).user!;
    const body = (req as ValidatedRequest<SendWelcomeEmailBody>).validatedBody!;
    const {
      email,
      personName,
      jobTitle,
      role,
      accountType,
      permissions = [],
      entitlementAmount = 0,
      passwordResetLink = '',
      linkedExistingUser = false,
      existingUserActivation = false,
      programName = BRANDING.organizationNameAr,
      fromName: fromNameOverride,
      fromEmail: fromEmailOverride,
      subject: subjectOverride,
      bodyHtml: bodyHtmlOverride,
      bodyText: bodyTextOverride
    } = body;

    if (!isSmtpConfigured()) {
      return res.status(200).json({ sent: false, preview: true, message: SMTP_NOT_CONFIGURED_AR });
    }

    const storedTemplates = await resolveEmailTemplatesConfig();
    const templates = await getEmailTemplatesForApi(requestUser.organizationId);
    const sender = await resolveMailSender({
      organizationId: requestUser.organizationId,
      fromName: fromNameOverride?.trim() || storedTemplates.fromName || templates.fromName,
      fromEmail: fromEmailOverride?.trim()
    });
    const welcomeTemplate = {
      subject: subjectOverride?.trim() || storedTemplates.welcome?.subject || templates.welcome.subject,
      bodyHtml: bodyHtmlOverride?.trim() || templates.welcome.bodyHtml,
      bodyText:
        bodyTextOverride?.trim() ||
        storedTemplates.welcome?.bodyText ||
        templates.welcome.bodyText
    };

    const content = buildWelcomeEmailContent(
      {
        personName,
        jobTitle,
        role,
        accountType,
        permissions,
        entitlementAmount,
        passwordResetLink,
        linkedExistingUser,
        existingUserActivation,
        programName
      },
      { welcome: welcomeTemplate }
    );

    await sendBrandedMail(createSmtpTransporter(), {
      from: sender.from,
      ...(sender.replyTo ? { replyTo: sender.replyTo } : {}),
      to: email.toLowerCase().trim(),
      subject: content.subject,
      text: content.text,
      html: content.html
    });

    res.status(200).json({ sent: true });
  } catch (error: unknown) {
    console.error('Welcome email send failed:', error);
    res.status(500).json({ error: 'Failed to send welcome email.' });
  }
});

adminRouter.get('/email-templates', requireApiAuth, requirePermission('manage_users'), async (req, res) => {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const templates = await getEmailTemplatesForApi(user.organizationId);
    return res.status(200).json(templates);
  } catch (error: unknown) {
    console.error('Failed to load email templates:', error);
    return res.status(500).json({ error: 'Failed to load email templates.' });
  }
});

adminRouter.patch(
  '/email-templates',
  requireApiAuth,
  requirePermission('manage_users'),
  validateBody(emailTemplatesPatchSchema),
  async (req, res) => {
    try {
      const user = (req as AuthenticatedRequest).user!;
      const patch = (req as ValidatedRequest<EmailTemplatesPatch>).validatedBody!;
      const templates = await saveEmailTemplatesPatch(patch, user.uid, user.organizationId);
      return res.status(200).json(templates);
    } catch (error: unknown) {
      console.error('Failed to save email templates:', error);
      return res.status(500).json({ error: 'Failed to save email templates.' });
    }
  }
);

adminRouter.post('/check-national-id', requireApiAuth, requirePermission('view_beneficiaries'), async (req, res) => {
  try {
    const nationalId = String(req.body?.nationalId || '').replace(/\D/g, '');
    if (!/^[0-9]{14}$/.test(nationalId)) {
      return res.status(400).json({ error: 'Invalid national ID.' });
    }
    const user = (req as AuthenticatedRequest).user!;
    const snapshot = await getAdminDb()
      .collection('organizations')
      .doc(user.organizationId)
      .collection('beneficiaries')
      .where('nationalId', '==', nationalId)
      .limit(1)
      .get();
    return res.status(200).json({ exists: !snapshot.empty });
  } catch (error: unknown) {
    console.error('Cross-program national ID check failed:', error);
    res.status(500).json({ error: 'Failed to check national ID.' });
  }
});

adminRouter.post('/send-board-notice-email', requireApiAuth, requirePermission('send_messages'), async (req, res) => {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const { to, subject, title, body, programName = BRANDING.organizationNameAr, actionUrl = '' } = req.body || {};
    if (!to || typeof to !== 'string') return res.status(400).json({ error: 'Recipient email is required.' });
    if (!subject || !title || !body) return res.status(400).json({ error: 'Subject, title and body are required.' });
    if (!isSmtpConfigured()) {
      return res.status(200).json({ sent: false, preview: true, message: SMTP_NOT_CONFIGURED_AR });
    }
    const sender = await resolveMailSender({ organizationId: user.organizationId });
    const content = buildBoardNoticeEmailContent({ subject, title, body, programName, actionUrl });
    await sendBrandedMail(createSmtpTransporter(), {
      from: sender.from,
      ...(sender.replyTo ? { replyTo: sender.replyTo } : {}),
      to: String(to).toLowerCase().trim(),
      subject: content.subject,
      text: content.text,
      html: content.html
    });
    res.status(200).json({ sent: true });
  } catch (error: unknown) {
    console.error('Board notice email send failed:', error);
    res.status(500).json({ error: 'Failed to send board notice email.' });
  }
});

adminRouter.post(
  '/staff/:staffId/terminate',
  requireApiAuth,
  requirePermission('manage_users'),
  validateParams(staffIdParamSchema),
  async (req, res) => {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const { staffId } = (req as ValidatedRequest<unknown, { staffId: string }>).validatedParams!;

    const orgId = user.organizationId;
    requireOrganizationAccess(req, orgId);
    const orgRef = getAdminDb().collection('organizations').doc(orgId);
    const staffRef = orgRef.collection('staffMembers').doc(staffId);

    const paymentsSnapshot = await orgRef.collection('staffPayments').where('staffId', '==', staffId).get();
    const linkedByStaffIdSnapshot = await orgRef
      .collection('budgets')
      .where('linkedStaffId', '==', staffId)
      .get();
    const staffSnapshot = await staffRef.get();
    if (!staffSnapshot.exists) {
      return res.status(404).json({ error: 'Staff member not found.' });
    }

    const staffName = String(staffSnapshot.get('name') || '');
    const linkedBudgetMap = new Map(linkedByStaffIdSnapshot.docs.map(doc => [doc.id, doc]));

    if (staffName) {
      const payrollBudgetsSnapshot = await orgRef
        .collection('budgets')
        .where('type', '==', 'أجور ورواتب')
        .get();
      payrollBudgetsSnapshot.docs.forEach(budgetDoc => {
        if (linkedBudgetMap.has(budgetDoc.id)) return;
        const description = String(budgetDoc.data().description || '');
        if (description.includes(staffName)) {
          linkedBudgetMap.set(budgetDoc.id, budgetDoc);
        }
      });
    }

    const linkedBudgetDocs = Array.from(linkedBudgetMap.values());

    const auditRef = orgRef.collection('financial_audit_logs').doc();
    await getAdminDb().runTransaction(async firestoreTransaction => {
      const staffCheck = await firestoreTransaction.get(staffRef);
      if (!staffCheck.exists) {
        throw Object.assign(new Error('Staff member not found.'), { status: 404 });
      }
      paymentsSnapshot.docs.forEach(paymentDoc => firestoreTransaction.delete(paymentDoc.ref));
      linkedBudgetDocs.forEach(budgetDoc => firestoreTransaction.delete(budgetDoc.ref));
      firestoreTransaction.delete(staffRef);
      firestoreTransaction.create(auditRef, {
        organizationId: orgId,
        action: 'TERMINATE_STAFF',
        staffId,
        removedPayments: paymentsSnapshot.size,
        removedBudgetEntries: linkedBudgetDocs.length,
        actorId: user.uid,
        createdAt: FieldValue.serverTimestamp()
      });
    });

    return res.status(200).json({
      success: true,
      removedPayments: paymentsSnapshot.size,
      removedBudgetEntries: linkedBudgetDocs.length,
      photoStoragePath: staffSnapshot.get('photoStoragePath') || null
    });
  } catch (error: unknown) {
    const status = Number((error as { status?: number })?.status) || 500;
    return res.status(status).json({ error: getErrorMessage(error, 'Staff termination failed.') });
  }
});
