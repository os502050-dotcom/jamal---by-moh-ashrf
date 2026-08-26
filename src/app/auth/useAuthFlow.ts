import * as React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { getDocFromServer } from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  signOut,
  onAuthStateChanged,
  onSnapshot,
  doc as firestoreDoc,
  setDoc,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithPopup,
  logActivity,
  ensureFirestoreNetwork,
} from '../../firebase';
import { User, UserRole } from '../../types';
import { BRANDING } from '../../config/branding';
import { fetchUserDocument } from '../../lib/firestore/fetchUserDocument';
import { subscribeWithRecovery } from '../../lib/firestore/resilientSnapshot';
import {
  arabicMessageForFirestoreAuthError,
  classifyFirestoreAuthError,
} from '../../lib/auth/firestoreAuthErrors';
import {
  persistRegistrationOrganizationId,
  profileNeedsRepair,
  repairOrphanUserProfile,
} from '../../lib/auth/repairOrphanUserProfile';
import { requireOrganizationId } from '../../lib/security/organizationScope';
import { clearActiveOrgId } from '../../lib/tenant/orgContext';
import { normalizeUserTenantFields, resolveProvisionalOrganizationId } from '../../lib/tenant/resolveUserOrganization';
import {
  isUserApprovedForAccess,
  isUserRejected,
  normalizeUserStatus,
  resolveAccessStatus,
  resolveStatusFromFirestoreDoc,
} from '../../lib/auth/userAccess';
import { useEnterpriseStore } from '../../modules/store/useEnterpriseStore';
import { PROGRAM_LIST } from '../../modules/admin/config/programsConfig';
import { CHARITY_QUOTES } from './charityQuotes';
import type { LoginDesignVariant, LoginFormState, RegisterFormState } from './types';

type UseAuthFlowOptions = {
  user: User | null;
  setUser: (user: User | null) => void;
  location: { pathname: string };
  navigate: (path: string, options?: { replace?: boolean }) => void;
};

export function useAuthFlow({ user, setUser, location, navigate }: UseAuthFlowOptions) {
  const [loading, setLoading] = useState(true);
  const [isLoginProcessing, setIsLoginProcessing] = useState(false);
  const [loginErrorMessage, setLoginErrorMessage] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [registerForm, setRegisterForm] = useState<RegisterFormState>({
    fullName: '',
    username: '',
    email: '',
    phone: '',
    password: '',
    organizationId: BRANDING.legacyOrgId
  });
  const registrationPrograms = useMemo(
    () =>
      PROGRAM_LIST.map(program => ({
        organizationId: program.organizationId,
        organizationName: program.displayNameAr
      })),
    []
  );
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotPasswordEmail, setForgotPasswordEmail] = useState('');
  const [loginForm, setLoginForm] = useState<LoginFormState>({ username: '', password: '', rememberMe: false });
  const loginDesignVariant = 'bold' as LoginDesignVariant;
  const [showPassword, setShowPassword] = useState(false);
  const [currentQuoteIndex, setCurrentQuoteIndex] = useState(0);
  const [sessionDegraded, setSessionDegraded] = useState(false);
  const [profileRepairFailed, setProfileRepairFailed] = useState(false);
  const [profileRepairAttempting, setProfileRepairAttempting] = useState(false);
  const charityQuotes = CHARITY_QUOTES;
  const registrationInProgressRef = useRef(false);
  const duplicateEmailMessage =
    'البريد الإلكتروني مسجّل مسبقاً في النظام. إذا كان لديك حساب، سجّل الدخول باستخدام هذا البريد وكلمة المرور، أو استخدم «استعادة كلمة المرور». إذا لم تكمل التسجيل سابقاً، أعد المحاولة بنفس البريد وكلمة المرور لاستكمال الطلب.';

  const isPendingApproval = useEnterpriseStore(state => state.isPendingApproval);
  const setIsPendingApproval = useEnterpriseStore(state => state.setIsPendingApproval);
  const systemConfig = useEnterpriseStore(state => state.systemConfig);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentQuoteIndex((prev) => (prev + 1) % charityQuotes.length);
    }, 8000);
    return () => clearInterval(timer);
  }, [charityQuotes.length]);

  useEffect(() => {
    const savedUsername = localStorage.getItem('saved_username');
    if (savedUsername) {
      setLoginForm(prev => ({ ...prev, username: savedUsername, rememberMe: true }));
    }
  }, []);

  useEffect(() => {
    if (!loading && !user) {
      clearActiveOrgId();
      if (location.pathname !== '/' && location.pathname !== '') {
        navigate('/', { replace: true });
      }
    }
  }, [loading, user, location.pathname, navigate]);

  const buildProvisionalUser = (
    firebaseUser: NonNullable<typeof auth.currentUser>,
    partialRecord?: Record<string, unknown>
  ): User => {
    const provisionalOrgId = resolveProvisionalOrganizationId(firebaseUser, partialRecord);
    // Never trust JWT claims for approval — block dashboard until Firestore confirms status.
    const provisionalStatus: User['status'] = 'Pending';
    const tenantFields = normalizeUserTenantFields(
      {
        role: UserRole.DataEntry,
        organizationId: provisionalOrgId ?? undefined,
        accessibleOrganizations: provisionalOrgId ? [provisionalOrgId] : undefined,
        status: provisionalStatus,
      },
      firebaseUser.uid
    );

    return {
      uid: firebaseUser.uid,
      name: firebaseUser.displayName || firebaseUser.email || 'User',
      email: firebaseUser.email || '',
      role: UserRole.DataEntry,
      status: provisionalStatus,
      createdAt: new Date().toISOString(),
      ...tenantFields,
    };
  };

  const blockUnapprovedSession = (
    firebaseUser: NonNullable<typeof auth.currentUser>,
    message: string
  ) => {
    setLoginErrorMessage(message);
    setIsPendingApproval(true);
    setUser({
      uid: firebaseUser.uid,
      name: firebaseUser.displayName || firebaseUser.email || 'User',
      email: firebaseUser.email || '',
      role: UserRole.DataEntry,
      status: 'Pending',
      createdAt: new Date().toISOString(),
    });
    setProfileRepairFailed(false);
  };

  const applyResolvedUser = (
    userData: User,
    firebaseUser: NonNullable<typeof auth.currentUser>
  ) => {
    const resolvedStatus = resolveAccessStatus({
      ...userData,
      email: userData.email || firebaseUser.email || '',
    });
    const normalizedUser = { ...userData, status: resolvedStatus };

    if (isUserRejected(normalizedUser)) {
      setLoginErrorMessage('تم رفض طلب انضمامك للنظام. يرجى مراجعة الإدارة.');
      setIsPendingApproval(false);
      void signOut(auth);
      setUser(null);
      return;
    }

    if (!isUserApprovedForAccess(normalizedUser)) {
      setIsPendingApproval(true);
      setUser({ ...normalizedUser, status: 'Pending' });
      setProfileRepairFailed(false);
      return;
    }

    setUser(normalizedUser);
    setIsPendingApproval(false);
    setProfileRepairFailed(false);
  };

  const attemptOrphanProfileRepair = async (
    firebaseUser: NonNullable<typeof auth.currentUser>,
    options?: {
      existingData?: Record<string, unknown>;
      tokenClaims?: Record<string, unknown>;
      docExists?: boolean;
    }
  ): Promise<User | null> => {
    setProfileRepairAttempting(true);
    try {
      const docExists = Boolean(options?.existingData && Object.keys(options.existingData).length > 0);
      const repairResult = await repairOrphanUserProfile(db, firebaseUser, {
        ...options,
        docExists,
      });
      if (repairResult.user && !repairResult.writeFailed) {
        setSessionDegraded(false);
        return repairResult.user;
      }

      if (repairResult.user) {
        setSessionDegraded(true);
        if (repairResult.errorKind) {
          setLoginErrorMessage(
            arabicMessageForFirestoreAuthError(repairResult.errorKind, 'profile-write')
          );
        }
        return repairResult.user;
      }

      setProfileRepairFailed(true);
      if (repairResult.errorKind) {
        setLoginErrorMessage(
          arabicMessageForFirestoreAuthError(repairResult.errorKind, 'profile-write')
        );
      }
      return null;
    } finally {
      setProfileRepairAttempting(false);
    }
  };

  const buildUserFromAuth = async (firebaseUser: NonNullable<typeof auth.currentUser>): Promise<User | null> => {
    let tokenResult = await firebaseUser.getIdTokenResult(false).catch(() => null);
    const fetchResult = await fetchUserDocument(db, firebaseUser.uid, { preferServer: true });

    let tokenClaims: Record<string, unknown> =
      (tokenResult?.claims as Record<string, unknown> | undefined) ?? {};
    const { snapshot, offlineWarning, fetchFailed } = fetchResult;
    const rawUser = snapshot?.exists()
      ? (snapshot.data() as Record<string, unknown>)
      : undefined;
    const docExists = Boolean(snapshot?.exists());

    if (!fetchFailed && profileNeedsRepair(docExists, rawUser)) {
      const repairedUser = await attemptOrphanProfileRepair(firebaseUser, {
        existingData: rawUser,
        tokenClaims,
        docExists,
      });
      if (repairedUser) {
        if (offlineWarning) {
          setSessionDegraded(true);
        }
        return repairedUser;
      }
    }

    if (!snapshot?.exists()) {
      if (fetchFailed) {
        setSessionDegraded(true);
        if (fetchResult.errorKind) {
          setLoginErrorMessage(
            arabicMessageForFirestoreAuthError(fetchResult.errorKind, 'profile-read')
          );
        }
      }
      return null;
    }

    let tenantFields = normalizeUserTenantFields(
      { ...rawUser, ...tokenClaims },
      firebaseUser.uid
    );

    const firestoreStatus = resolveStatusFromFirestoreDoc(rawUser, firebaseUser.email);
    if (!tenantFields.organizationId && firestoreStatus === 'Approved') {
      tokenResult = await firebaseUser.getIdTokenResult(true).catch(() => tokenResult);
      tokenClaims = (tokenResult?.claims as Record<string, unknown> | undefined) ?? tokenClaims;
      tenantFields = normalizeUserTenantFields(
        { ...rawUser, ...tokenClaims },
        firebaseUser.uid
      );
    }

    const userData = {
      ...(rawUser as unknown as User),
      ...tenantFields,
      uid: firebaseUser.uid,
      email: String(rawUser.email || firebaseUser.email || ''),
      status: resolveStatusFromFirestoreDoc(rawUser, firebaseUser.email),
    } as User;

    // When server read failed, do not grant access from stale cache alone.
    if (fetchFailed && offlineWarning) {
      userData.status = 'Pending';
    }

    if (offlineWarning) {
      setSessionDegraded(true);
      if (!import.meta.env.PROD) {
        toast.warning('الاتصال ضعيف — تم تحميل بياناتك من الذاكرة المحلية.', {
          description: 'سيتم المزامنة تلقائياً عند عودة الشبكة.',
          duration: 6000,
        });
      }
    }

    return userData;
  };

  useEffect(() => {
    if (!user?.uid) return;

    const userRef = firestoreDoc(db, 'users', user.uid);
    // Recovering: this watches the account's approval status. If the stream
    // died the approval simply never arrived, and the user sat on the
    // pending screen indefinitely with nothing to retry.
    const unsubscribe = subscribeWithRecovery(userRef, (snapshot: any) => {
      if (!snapshot.exists()) return;

      const remoteStatus = normalizeUserStatus(snapshot.data().status);
      if (!remoteStatus) return;

      if (remoteStatus === 'Rejected') {
        setLoginErrorMessage('تم رفض طلب انضمامك للنظام. يرجى مراجعة الإدارة.');
        setIsPendingApproval(false);
        void signOut(auth);
        setUser(null);
        return;
      }

      if (remoteStatus === 'Approved' && isPendingApproval) {
        const updatedUser = {
          ...user,
          ...(snapshot.data() as Partial<User>),
          status: 'Approved' as const,
        };
        setUser(updatedUser);
        setIsPendingApproval(false);
        toast.success('تم اعتماد حسابك — مرحباً بك في النظام.');
        return;
      }

      if (remoteStatus === 'Pending' && !isPendingApproval) {
        setIsPendingApproval(true);
        setUser({ ...user, status: 'Pending' });
      }
    }, { label: 'user-approval-status' });

    return () => unsubscribe();
  }, [user?.uid, isPendingApproval, setUser, setIsPendingApproval]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        setSessionDegraded(false);
        setLoading(true);

        void (async () => {
          try {
            setProfileRepairFailed(false);
            const tokenResult = await firebaseUser.getIdTokenResult(false).catch(() => null);
            const tokenClaims = (tokenResult?.claims as Record<string, unknown> | undefined) ?? {};
            const provisionalUser = buildProvisionalUser(firebaseUser, tokenClaims);
            setUser(provisionalUser);
            setIsPendingApproval(true);

            const userData = await buildUserFromAuth(firebaseUser);

            if (userData) {
              applyResolvedUser(userData, firebaseUser);
            } else if (registrationInProgressRef.current) {
              // Registration handler is still writing the Firestore profile.
              setLoading(false);
            } else {
              const repairedUser = await attemptOrphanProfileRepair(firebaseUser, { tokenClaims });
              if (repairedUser) {
                applyResolvedUser(repairedUser, firebaseUser);
                if (!import.meta.env.PROD) {
                  toast.info('تم استكمال ملف المستخدم تلقائياً.', { duration: 5000 });
                }
              } else {
                blockUnapprovedSession(
                  firebaseUser,
                  'تم تسجيل دخولك، لكن ملفك في النظام غير مكتمل. حسابك بانتظار موافقة مدير النظام — تواصل مع الإدارة إذا استمرت المشكلة.'
                );
                setProfileRepairFailed(true);
              }
            }
          } catch (error: unknown) {
            console.error('Error fetching user data:', error);

            blockUnapprovedSession(
              firebaseUser,
              arabicMessageForFirestoreAuthError(
                classifyFirestoreAuthError(error),
                'profile-read'
              )
            );
          } finally {
            setLoading(false);
          }
        })();
      } else {
        setUser(null);
        setSessionDegraded(false);
        setIsPendingApproval(false);
        clearActiveOrgId();
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, [setUser, setIsPendingApproval]);

  const handleLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isLoginProcessing) return;

    setIsLoginProcessing(true);
    setLoginErrorMessage('');

    try {
      if (!loginForm.username || !loginForm.password) {
        throw new Error('يرجى إدخال اسم المستخدم وكلمة المرور');
      }
      const username = loginForm.username.trim();
      const email = username.includes('@') ? username : `${username}@charity.local`;
      await ensureFirestoreNetwork();
      await signInWithEmailAndPassword(auth, email, loginForm.password);

      if (loginForm.rememberMe) {
        localStorage.setItem('saved_username', username);
      } else {
        localStorage.removeItem('saved_username');
      }
      // Profile load, orphan repair, and approval gating run in onAuthStateChanged.
    } catch (error: any) {
      console.error("Login failed:", error);
      if (error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
        // A bare username is silently mapped to <username>@charity.local above, so say which
        // address actually failed — otherwise the user cannot tell why their email was rejected.
        const typed = loginForm.username.trim();
        setLoginErrorMessage(
          typed.includes('@')
            ? 'خطأ في اسم المستخدم أو كلمة المرور.'
            : `خطأ في اسم المستخدم أو كلمة المرور. جرت المحاولة بالبريد ${typed}@charity.local — إن لم يكن هذا حسابك فأدخل بريدك الإلكتروني كاملاً.`
        );
      } else if (error.code === 'auth/invalid-email') {
        setLoginErrorMessage('تنسيق اسم المستخدم أو البريد الإلكتروني غير صحيح.');
      } else if (error.code === 'auth/too-many-requests') {
        setLoginErrorMessage('تم حظر المحاولات مؤقتاً بسبب كثرة محاولات الدخول الفاشلة.');
      } else if (error.code === 'auth/operation-not-allowed') {
        setLoginErrorMessage('خاصية تسجيل الدخول بالبريد وكلمة المرور غير مفعلة في إعدادات Firebase. يرجى تفعيلها من لوحة تحكم Firebase.');
      } else if (error.code === 'auth/network-request-failed') {
        setLoginErrorMessage('فشل الاتصال بخوادم Firebase. تحقق من الإنترنت أو إعدادات جدار الحماية.');
      } else if (error.code === 'auth/invalid-api-key' || /api-key-not-valid|invalid-api-key/i.test(error.message || '')) {
        setLoginErrorMessage(
          'مفتاح Firebase API غير صالح في نسخة الإنتاج. أعد البناء بعد ضبط VITE_FIREBASE_API_KEY في .env.production.'
        );
      } else {
        setLoginErrorMessage(`فشل تسجيل الدخول: ${error.message}`);
      }
    } finally {
      setIsLoginProcessing(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (isLoginProcessing) return;
    setIsLoginProcessing(true);
    setLoginErrorMessage('');
    try {
      await signInWithPopup(auth, googleProvider);
      // Profile load, orphan repair, and approval gating run in onAuthStateChanged.
    } catch (error: any) {
      if (error?.code === 'auth/popup-closed-by-user') {
        setLoginErrorMessage('');
      } else {
        setLoginErrorMessage(error?.message || 'فشل تسجيل الدخول عبر جوجل.');
      }
    } finally {
      setIsLoginProcessing(false);
    }
  };

  const buildPendingRegistrationProfile = (
    firebaseUser: { uid: string },
    cleanEmail: string,
    username: string,
    phone: string,
    organizationId: string,
    fullName: string
  ): User => ({
    uid: firebaseUser.uid,
    name: fullName.trim(),
    email: cleanEmail,
    username,
    phone,
    role: UserRole.DataEntry,
    permissions: [],
    status: 'Pending',
    organizationId,
    accessibleOrganizations: [organizationId],
    createdAt: new Date().toISOString()
  });

  const completeRegistrationProfile = async (userData: User) => {
    await setDoc(firestoreDoc(db, 'users', userData.uid), userData);
    await logActivity(
      userData.uid,
      'طلب تسجيل مستخدم',
      `قام ${userData.name} بتقديم طلب للانضمام في النظام كمدخل بيانات`
    );
    toast.success('تم تقديم طلب الانضمام بنجاح! حسابك بانتظار موافقة مدير النظام.');
    setRegisterForm({ fullName: '', username: '', email: '', phone: '', password: '', organizationId: BRANDING.legacyOrgId });
    setIsRegistering(false);
    setIsPendingApproval(true);
    setUser(userData);
  };

  const recoverOrphanedRegistration = async (
    cleanEmail: string,
    password: string,
    username: string,
    phone: string,
    organizationId: string,
    fullName: string
  ): Promise<boolean> => {
    try {
      const userCredential = await signInWithEmailAndPassword(auth, cleanEmail, password);
      const fetchResult = await fetchUserDocument(db, userCredential.user.uid);
      if (fetchResult.snapshot?.exists()) {
        return false;
      }
      const userData = buildPendingRegistrationProfile(
        userCredential.user,
        cleanEmail,
        username,
        phone,
        organizationId,
        fullName
      );
      await completeRegistrationProfile(userData);
      return true;
    } catch {
      return false;
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoginProcessing) return;
    setIsLoginProcessing(true);
    setLoginErrorMessage('');
    registrationInProgressRef.current = true;
    let createdAuthEmail: string | null = null;
    try {
      if (!registerForm.fullName || !registerForm.username || !registerForm.email || !registerForm.phone || !registerForm.password) {
        throw new Error('يرجى ملء جميع الحقول المطلوبة');
      }
      const cleanEmail = registerForm.email.trim().toLowerCase();
      if (!cleanEmail.includes('@')) {
        throw new Error('يرجى كتابة بريد إلكتروني صحيح لتتمكن من استعادة كلمة المرور');
      }
      const username = registerForm.username.trim();
      const phone = registerForm.phone.trim();
      const organizationId = requireOrganizationId(registerForm.organizationId);
      persistRegistrationOrganizationId(organizationId);
      const userCredential = await createUserWithEmailAndPassword(auth, cleanEmail, registerForm.password);
      createdAuthEmail = cleanEmail;
      const userData = buildPendingRegistrationProfile(
        userCredential.user,
        cleanEmail,
        username,
        phone,
        organizationId,
        registerForm.fullName
      );
      await completeRegistrationProfile(userData);
    } catch (error: any) {
      console.error("Registration failed:", error);
      if (error.code === 'auth/email-already-in-use') {
        const cleanEmail = registerForm.email.trim().toLowerCase();
        const organizationId = requireOrganizationId(registerForm.organizationId);
        const recovered = await recoverOrphanedRegistration(
          cleanEmail,
          registerForm.password,
          registerForm.username.trim(),
          registerForm.phone.trim(),
          organizationId,
          registerForm.fullName
        );
        if (!recovered) {
          setLoginErrorMessage(duplicateEmailMessage);
        }
      } else if (error.code === 'auth/weak-password') {
        setLoginErrorMessage('يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.');
      } else {
        setLoginErrorMessage(`فشل تقديم طلب التسجيل: ${error.message}`);
      }
      if (createdAuthEmail && auth.currentUser?.email?.toLowerCase() === createdAuthEmail) {
        await signOut(auth).catch(() => undefined);
      }
    } finally {
      registrationInProgressRef.current = false;
      setIsLoginProcessing(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoginProcessing) return;

    setIsLoginProcessing(true);
    setLoginErrorMessage('');

    try {
      if (!forgotPasswordEmail) {
        throw new Error('يرجى إدخال البريد الإلكتروني');
      }

      const email = forgotPasswordEmail.includes('@') ? forgotPasswordEmail : `${forgotPasswordEmail}@charity.local`;
      await sendPasswordResetEmail(auth, email);
      toast.success('إذا كان البريد مسجلاً لدينا فستصلك رسالة إعادة التعيين من بريد التطبيق.');
      setShowForgotPassword(false);
    } catch (error: any) {
      console.error("Password reset failed:", error);
      if (/invalid email/i.test(error.message || '')) {
        setLoginErrorMessage('تنسيق البريد الإلكتروني غير صحيح.');
      } else {
        setLoginErrorMessage(`فشل طلب استعادة كلمة المرور: ${error.message}`);
      }
    } finally {
      setIsLoginProcessing(false);
    }
  };

  const handleLogout = () => signOut(auth);

  const [checkingApproval, setCheckingApproval] = useState(false);

  /**
   * Reads the account's status straight from the server.
   *
   * The live listener does pick an approval up on its own, but measured at
   * roughly a minute — long enough that someone who has just been told
   * "approved" assumes the screen is broken. This gives them a way to ask now
   * instead of watching an unchanging page.
   */
  const refreshApprovalStatus = async () => {
    const firebaseUser = auth.currentUser;
    if (!firebaseUser || checkingApproval) return;

    setCheckingApproval(true);
    try {
      // Force a token refresh too: custom claims are stamped at sign-in, so a
      // freshly approved account still carries the old ones until it renews.
      await firebaseUser.getIdToken(true);
      const snapshot = await getDocFromServer(firestoreDoc(db, 'users', firebaseUser.uid));
      if (!snapshot.exists()) {
        toast.error('لم يُعثر على ملفك في النظام. تواصل مع مدير النظام.');
        return;
      }
      const status = normalizeUserStatus(snapshot.data().status);
      if (status === 'Approved') {
        setUser({ ...(user as User), ...(snapshot.data() as Partial<User>), status: 'Approved' });
        setIsPendingApproval(false);
        toast.success('تم اعتماد حسابك — مرحباً بك في النظام.');
      } else if (status === 'Rejected') {
        toast.error('تم رفض طلب انضمامك للنظام. يرجى مراجعة الإدارة.');
      } else {
        toast.info('حسابك ما زال قيد المراجعة. سيظهر لك النظام فور اعتماده.');
      }
    } catch (error: any) {
      toast.error(`تعذر التحقق من حالة الحساب: ${error?.message || 'تحقق من الاتصال'}`);
    } finally {
      setCheckingApproval(false);
    }
  };

  const retryProfileRepair = async () => {
    const firebaseUser = auth.currentUser;
    if (!firebaseUser) return;

    setProfileRepairFailed(false);
    setLoading(true);

    try {
      const tokenResult = await firebaseUser.getIdTokenResult(true).catch(() => null);
      const tokenClaims = (tokenResult?.claims as Record<string, unknown> | undefined) ?? {};
      const fetchResult = await fetchUserDocument(db, firebaseUser.uid, { preferServer: true });
      const rawUser = fetchResult.snapshot?.exists()
        ? (fetchResult.snapshot.data() as Record<string, unknown>)
        : undefined;
      const docExists = Boolean(fetchResult.snapshot?.exists());

      const repairedUser = await attemptOrphanProfileRepair(firebaseUser, {
        existingData: rawUser,
        tokenClaims,
        docExists,
      });

      if (repairedUser) {
        applyResolvedUser(repairedUser, firebaseUser);
        toast.success('تم استكمال ملف المستخدم بنجاح.');
      } else {
        blockUnapprovedSession(
          firebaseUser,
          'تعذر استكمال ملف المستخدم تلقائياً. حسابك بانتظار موافقة مدير النظام — يرجى التواصل مع الإدارة.'
        );
        setProfileRepairFailed(true);
      }
    } catch (error) {
      console.error('Profile repair retry failed:', error);
      setProfileRepairFailed(true);
    } finally {
      setLoading(false);
    }
  };

  return {
    loading,
    isLoginProcessing,
    loginErrorMessage,
    setLoginErrorMessage,
    isRegistering,
    setIsRegistering,
    registerForm,
    setRegisterForm,
    registrationPrograms,
    showForgotPassword,
    setShowForgotPassword,
    forgotPasswordEmail,
    setForgotPasswordEmail,
    loginForm,
    setLoginForm,
    loginDesignVariant,
    showPassword,
    setShowPassword,
    currentQuoteIndex,
    setCurrentQuoteIndex,
    charityQuotes,
    isPendingApproval,
    systemConfig,
    handleLogin,
    handleGoogleLogin,
    handleRegister,
    handleForgotPassword,
    handleLogout,
    sessionDegraded,
    profileRepairFailed,
    profileRepairAttempting,
    retryProfileRepair,
    refreshApprovalStatus,
    checkingApproval,
  };
}

export type AuthFlow = ReturnType<typeof useAuthFlow>;
