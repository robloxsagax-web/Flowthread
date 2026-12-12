import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signOut,
  reload,
  deleteUser,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  onSnapshot,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  facebookProvider,
  hashEmail,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { ADMIN_EMAIL, BLUEPRINT_LIMITS, UserProfile } from '../types/flowthread';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  isAdmin: boolean;
  needsVerification: boolean;
  needsRoleSelection: boolean;
  needsOnboarding: boolean;
  isBanned: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithFacebook: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, displayName: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshVerification: () => Promise<boolean>;
  selectRole: (role: 'client' | 'freelancer') => Promise<void>;
  updateProfileData: (updates: Partial<UserProfile>) => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const PENDING_INVITE_KEY = 'flowthread_pending_invite';

export function captureInviteFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const inviteId = params.get('invite');
    const role = params.get('role');
    if (inviteId && BLUEPRINT_LIMITS.idPattern.test(inviteId)) {
      sessionStorage.setItem(
        PENDING_INVITE_KEY,
        JSON.stringify({ inviteId, role: role === 'freelancer' ? 'freelancer' : 'client' })
      );
    }
  } catch {
    // ignore storage errors
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    captureInviteFromUrl();
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setAuthReady(true);
      }
    });
    return unsubAuth;
  }, []);

  // Sync verified user document + public profile + email directory
  useEffect(() => {
    if (!firebaseUser) return;
    if (!firebaseUser.emailVerified) {
      setAuthReady(true);
      return;
    }

    let unsubProfile: (() => void) | undefined;
    let cancelled = false;

    const bootstrapUserDocs = async () => {
      const uid = firebaseUser.uid;
      const email = (firebaseUser.email || '').trim();
      const userPath = `users/${uid}`;
      const pubPath = `publicProfiles/${uid}`;
      const emailHash = email ? await hashEmail(email) : '';

      try {
        const userRef = doc(db, 'users', uid);
        const userSnap = await getDoc(userRef);

        // Check pending invite
        let pendingInvite: { inviteId: string; role: 'client' | 'freelancer' } | null = null;
        try {
          const raw = sessionStorage.getItem(PENDING_INVITE_KEY);
          if (raw) pendingInvite = JSON.parse(raw);
        } catch {
          pendingInvite = null;
        }

        if (!userSnap.exists()) {
          const baseName = (firebaseUser.displayName || email.split('@')[0] || 'FlowThread User').slice(
            0,
            BLUEPRINT_LIMITS.displayNameMax
          );
          const initialRole = pendingInvite?.role;

          const newUserDoc: Record<string, unknown> = {
            uid,
            email,
            displayName: baseName,
            photoURL: (firebaseUser.photoURL || '').slice(0, BLUEPRINT_LIMITS.photoMaxBytes),
            location: '',
            bio: '',
            portfolioUrl: '',
            skills: [],
            onboardingComplete: initialRole === 'client',
            rating: 0,
            ratingCount: 0,
            disputeCount: 0,
            banned: false,
            notificationsEnabled: true,
            emailNotifications: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (initialRole) {
            newUserDoc.role = initialRole;
          }

          await setDoc(userRef, newUserDoc);

          const pubDoc: Record<string, unknown> = {
            uid,
            displayName: baseName,
            photoURL: (firebaseUser.photoURL || '').slice(0, BLUEPRINT_LIMITS.photoMaxBytes),
            location: '',
            bio: '',
            portfolioUrl: '',
            skills: [],
            rating: 0,
            ratingCount: 0,
            disputeCount: 0,
            banned: false,
            updatedAt: serverTimestamp(),
          };
          if (initialRole) {
            pubDoc.role = initialRole;
          }
          await setDoc(doc(db, 'publicProfiles', uid), pubDoc);

          if (emailHash) {
            await setDoc(doc(db, 'emailDirectory', emailHash), {
              uid,
              displayName: baseName,
              ...(initialRole ? { role: initialRole } : {}),
              photoURL: (firebaseUser.photoURL || '').slice(0, BLUEPRINT_LIMITS.photoMaxBytes),
              updatedAt: serverTimestamp(),
            });
          }
        } else {
          // Ensure publicProfile and emailDirectory exist
          const data = userSnap.data() as UserProfile;
          const pubRef = doc(db, 'publicProfiles', uid);
          const pubSnap = await getDoc(pubRef);
          if (!pubSnap.exists()) {
            await setDoc(pubRef, {
              uid,
              ...(data.role ? { role: data.role } : {}),
              displayName: data.displayName || 'FlowThread User',
              photoURL: data.photoURL || '',
              location: data.location || '',
              bio: data.bio || '',
              portfolioUrl: data.portfolioUrl || '',
              skills: Array.isArray(data.skills) ? data.skills.slice(0, 10) : [],
              rating: typeof data.rating === 'number' ? data.rating : 0,
              ratingCount: typeof data.ratingCount === 'number' ? data.ratingCount : 0,
              disputeCount: typeof data.disputeCount === 'number' ? data.disputeCount : 0,
              banned: Boolean(data.banned),
              updatedAt: serverTimestamp(),
            });
          }
          if (emailHash) {
            const dirRef = doc(db, 'emailDirectory', emailHash);
            const dirSnap = await getDoc(dirRef);
            if (!dirSnap.exists()) {
              await setDoc(dirRef, {
                uid,
                displayName: data.displayName || 'FlowThread User',
                ...(data.role ? { role: data.role } : {}),
                photoURL: data.photoURL || '',
                updatedAt: serverTimestamp(),
              });
            }
          }
        }

        // Mark pending invite as accepted if still pending
        if (pendingInvite?.inviteId) {
          try {
            const invRef = doc(db, 'invites', pendingInvite.inviteId);
            const invSnap = await getDoc(invRef);
            if (invSnap.exists() && invSnap.data().status === 'pending') {
              await updateDoc(invRef, {
                status: 'accepted',
                acceptedBy: uid,
                acceptedAt: serverTimestamp(),
              });
            }
          } catch {
            // invite may have been accepted or deleted
          } finally {
            sessionStorage.removeItem(PENDING_INVITE_KEY);
          }
        }

        if (cancelled) return;

        // Listen to private user doc + publicProfile banned/rating state
        unsubProfile = onSnapshot(
          userRef,
          (snap) => {
            if (snap.exists()) {
              const userData = snap.data() as UserProfile;
              // Also sync publicProfile banned/rating into local state on read
              getDoc(doc(db, 'publicProfiles', uid))
                .then((pubSnap) => {
                  if (pubSnap.exists()) {
                    const pub = pubSnap.data();
                    setProfile({
                      ...userData,
                      rating: typeof pub.rating === 'number' ? pub.rating : userData.rating || 0,
                      ratingCount: typeof pub.ratingCount === 'number' ? pub.ratingCount : userData.ratingCount || 0,
                      disputeCount: typeof pub.disputeCount === 'number' ? pub.disputeCount : userData.disputeCount || 0,
                      banned: Boolean(userData.banned || pub.banned),
                    });
                  } else {
                    setProfile(userData);
                  }
                  setAuthReady(true);
                })
                .catch(() => {
                  setProfile(userData);
                  setAuthReady(true);
                });
            } else {
              setProfile(null);
              setAuthReady(true);
            }
          },
          (err) => {
            handleFirestoreError(err, OperationType.GET, userPath);
          }
        );
      } catch (err) {
        if (!cancelled) {
          setAuthReady(true);
          handleFirestoreError(err, OperationType.WRITE, `${userPath} / ${pubPath}`);
        }
      }
    };

    bootstrapUserDocs();

    return () => {
      cancelled = true;
      if (unsubProfile) unsubProfile();
    };
  }, [firebaseUser, firebaseUser?.emailVerified]);

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signInWithFacebook = useCallback(async () => {
    await signInWithPopup(auth, facebookProvider);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const signUpWithEmail = useCallback(async (email: string, password: string, displayName: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (cred.user) {
      await sendEmailVerification(cred.user);
      sessionStorage.setItem('flowthread_signup_name', displayName.trim().slice(0, 100));
    }
  }, []);

  const resendVerification = useCallback(async () => {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  }, []);

  const refreshVerification = useCallback(async () => {
    if (!auth.currentUser) return false;
    await reload(auth.currentUser);
    const updated = auth.currentUser;
    if (updated.emailVerified) {
      setFirebaseUser({ ...updated } as User);
      return true;
    }
    return false;
  }, []);

  const selectRole = useCallback(
    async (role: 'client' | 'freelancer') => {
      if (!firebaseUser) return;
      const uid = firebaseUser.uid;
      const signupName = sessionStorage.getItem('flowthread_signup_name');
      const displayName = (signupName || profile?.displayName || firebaseUser.displayName || 'FlowThread User').slice(
        0,
        BLUEPRINT_LIMITS.displayNameMax
      );
      const onboardingComplete = role === 'client' ? true : Boolean(profile?.skills && profile.skills.length > 0);
      try {
        await updateDoc(doc(db, 'users', uid), {
          role,
          displayName,
          onboardingComplete,
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'publicProfiles', uid), {
          role,
          displayName,
          updatedAt: serverTimestamp(),
        });
        if (firebaseUser.email) {
          const emailHash = await hashEmail(firebaseUser.email);
          await setDoc(doc(db, 'emailDirectory', emailHash), {
            uid,
            displayName,
            role,
            photoURL: profile?.photoURL || '',
            updatedAt: serverTimestamp(),
          });
        }
        sessionStorage.removeItem('flowthread_signup_name');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [firebaseUser, profile]
  );

  const updateProfileData = useCallback(
    async (updates: Partial<UserProfile>) => {
      if (!firebaseUser) return;
      const uid = firebaseUser.uid;
      const cleanUserUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
      const cleanPubUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };

      if (updates.displayName !== undefined) {
        const val = updates.displayName.trim().slice(0, BLUEPRINT_LIMITS.displayNameMax);
        cleanUserUpdates.displayName = val;
        cleanPubUpdates.displayName = val;
      }
      if (updates.photoURL !== undefined) {
        const val = updates.photoURL.slice(0, BLUEPRINT_LIMITS.photoMaxBytes);
        cleanUserUpdates.photoURL = val;
        cleanPubUpdates.photoURL = val;
      }
      if (updates.location !== undefined) {
        const val = updates.location.trim().slice(0, BLUEPRINT_LIMITS.locationMax);
        cleanUserUpdates.location = val;
        cleanPubUpdates.location = val;
      }
      if (updates.bio !== undefined) {
        const val = updates.bio.trim().slice(0, BLUEPRINT_LIMITS.bioMax);
        cleanUserUpdates.bio = val;
        cleanPubUpdates.bio = val;
      }
      if (updates.portfolioUrl !== undefined) {
        const val = updates.portfolioUrl.trim().slice(0, BLUEPRINT_LIMITS.portfolioUrlMax);
        cleanUserUpdates.portfolioUrl = val;
        cleanPubUpdates.portfolioUrl = val;
      }
      if (updates.skills !== undefined) {
        const val = updates.skills.slice(0, BLUEPRINT_LIMITS.skillsMaxCount);
        cleanUserUpdates.skills = val;
        cleanPubUpdates.skills = val;
      }
      if (updates.onboardingComplete !== undefined) {
        cleanUserUpdates.onboardingComplete = Boolean(updates.onboardingComplete);
      }
      if (updates.notificationsEnabled !== undefined) {
        cleanUserUpdates.notificationsEnabled = Boolean(updates.notificationsEnabled);
      }
      if (updates.emailNotifications !== undefined) {
        cleanUserUpdates.emailNotifications = Boolean(updates.emailNotifications);
      }
      if (updates.role !== undefined && updates.role !== 'admin') {
        cleanUserUpdates.role = updates.role;
        cleanPubUpdates.role = updates.role;
      }

      try {
        await updateDoc(doc(db, 'users', uid), cleanUserUpdates);
        await updateDoc(doc(db, 'publicProfiles', uid), cleanPubUpdates);
        if (firebaseUser.email && (cleanUserUpdates.displayName || cleanUserUpdates.photoURL || cleanUserUpdates.role)) {
          const emailHash = await hashEmail(firebaseUser.email);
          await setDoc(doc(db, 'emailDirectory', emailHash), {
            uid,
            displayName: (cleanUserUpdates.displayName as string) || profile?.displayName || 'FlowThread User',
            role: (cleanUserUpdates.role as 'client' | 'freelancer') || profile?.role || 'client',
            photoURL:
              cleanUserUpdates.photoURL !== undefined
                ? (cleanUserUpdates.photoURL as string)
                : profile?.photoURL || '',
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [firebaseUser, profile]
  );

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
  }, []);

  const deleteAccount = useCallback(async () => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    try {
      if (firebaseUser.email) {
        const emailHash = await hashEmail(firebaseUser.email);
        await deleteDoc(doc(db, 'emailDirectory', emailHash)).catch(() => {});
      }
      await deleteDoc(doc(db, 'publicProfiles', uid)).catch(() => {});
      await deleteDoc(doc(db, 'users', uid));
      await deleteUser(firebaseUser);
      setProfile(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
    }
  }, [firebaseUser]);

  const isAdmin = Boolean(
    firebaseUser?.emailVerified && firebaseUser.email?.toLowerCase() === ADMIN_EMAIL
  );
  const needsVerification = Boolean(firebaseUser && !firebaseUser.emailVerified);
  const isBanned = Boolean(profile?.banned);
  const needsRoleSelection = Boolean(firebaseUser?.emailVerified && profile && !profile.role);
  const needsOnboarding = Boolean(
    firebaseUser?.emailVerified &&
      profile &&
      profile.role === 'freelancer' &&
      !profile.onboardingComplete
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        authReady,
        isAdmin,
        needsVerification,
        needsRoleSelection,
        needsOnboarding,
        isBanned,
        signInWithGoogle,
        signInWithFacebook,
        signInWithEmail,
        signUpWithEmail,
        resendVerification,
        refreshVerification,
        selectRole,
        updateProfileData,
        logout,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
