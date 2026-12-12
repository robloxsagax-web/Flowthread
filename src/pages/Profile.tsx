import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  collection,
  addDoc,
  query,
  where,
  getDocs,
  writeBatch,
  collectionGroup,
  serverTimestamp,
} from 'firebase/firestore';
import {
  Star,
  Copy,
  Upload,
  Check,
  ShieldCheck,
  HelpCircle,
  MessageSquarePlus,
  Trash2,
  LogOut,
  Loader2,
  UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { AppShell } from '../components/AppShell';
import { BLUEPRINT_LIMITS, CURATED_SKILLS } from '../types/flowthread';

export function Profile() {
  const { firebaseUser, profile, isAdmin, updateProfileData, logout, deleteAccount } = useAuth();
  const uid = firebaseUser?.uid || '';

  const [displayName, setDisplayName] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [location, setLocation] = useState('');
  const [bio, setBio] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [saving, setSaving] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName || '');
    setPhotoURL(profile.photoURL || '');
    setLocation(profile.location || '');
    setBio(profile.bio || '');
    setPortfolioUrl(profile.portfolioUrl || '');
    setSkills(profile.skills || []);
    setNotificationsEnabled(profile.notificationsEnabled ?? true);
    setEmailNotifications(profile.emailNotifications ?? true);
  }, [profile]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > BLUEPRINT_LIMITS.photoMaxBytes) {
      toast.error('Profile photo must be 1MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoURL(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const toggleSkill = (skill: string) => {
    setSkills((prev) => {
      if (prev.includes(skill)) return prev.filter((s) => s !== skill);
      if (prev.length >= BLUEPRINT_LIMITS.skillsMaxCount) {
        toast.error(`Select up to ${BLUEPRINT_LIMITS.skillsMaxCount} skills.`);
        return prev;
      }
      return [...prev, skill];
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      toast.error('Display name is required.');
      return;
    }
    setSaving(true);
    try {
      await updateProfileData({
        displayName,
        photoURL,
        location,
        bio,
        portfolioUrl,
        skills,
        notificationsEnabled,
        emailNotifications,
      });
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleInviteClient = async () => {
    if (!uid || !profile) return;
    setInviting(true);
    try {
      const ref = await addDoc(collection(db, 'invites'), {
        inviterId: uid,
        inviterName: profile.displayName,
        role: 'client',
        status: 'pending',
        createdAt: serverTimestamp(),
      });
      const url = `${window.location.origin}/?invite=${ref.id}&role=client`;
      await navigator.clipboard.writeText(url);
      toast.success('Client invite link copied to clipboard.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'invites');
    } finally {
      setInviting(false);
    }
  };

  const handleClearActivity = async () => {
    if (!uid) return;
    setClearing(true);
    try {
      const batch = writeBatch(db);
      const [postsSnap, notifsSnap, timelineSnap] = await Promise.all([
        getDocs(query(collection(db, 'workPosts'), where('clientId', '==', uid))),
        getDocs(query(collection(db, 'users', uid, 'notifications'), where('recipientId', '==', uid))),
        getDocs(query(collectionGroup(db, 'timeline'), where('actorId', '==', uid))),
      ]);

      postsSnap.docs.forEach((d) => batch.delete(d.ref));
      notifsSnap.docs.forEach((d) => batch.delete(d.ref));
      timelineSnap.docs.forEach((d) => batch.delete(d.ref));

      await batch.commit();
      toast.success('Cleared your work posts, notifications, and timeline events.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'user-activity');
    } finally {
      setClearing(false);
    }
  };

  if (!profile) return null;

  return (
    <AppShell title="Profile & Settings">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Edit Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                {photoURL ? (
                  <img
                    src={photoURL}
                    alt={profile.displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-xl font-bold text-slate-600">
                    {profile.displayName.charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
              <div>
                <h2 className="font-display text-xl font-semibold text-slate-900">{profile.displayName}</h2>
                <p className="text-xs text-slate-500 capitalize">
                  {profile.role || 'Member'} · {profile.email}
                </p>
                <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums text-slate-700 mt-1">
                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                  {profile.ratingCount > 0
                    ? `${profile.rating.toFixed(1)} (${profile.ratingCount} ratings)`
                    : 'No ratings yet'}
                </div>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-slate-100 text-slate-800 rounded-xl hover:bg-slate-200 cursor-pointer w-fit">
              <Upload className="w-3.5 h-3.5" />
              Upload Photo
              <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Display Name *</label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Location</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="City, Country"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Photo URL</label>
              <input
                type="text"
                value={photoURL}
                onChange={(e) => setPhotoURL(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Portfolio URL</label>
              <input
                type="url"
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Bio</label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-medium text-slate-700">Skills (up to 10)</label>
              <span className="text-xs font-mono text-slate-500">{skills.length} / 10</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
              {CURATED_SKILLS.map((skill) => {
                const active = skills.includes(skill);
                return (
                  <button
                    key={skill}
                    type="button"
                    onClick={() => toggleSkill(skill)}
                    className={`flex items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium rounded-lg border transition-colors ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span className="truncate">{skill}</span>
                    {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 space-y-3">
            <label className="flex items-center justify-between text-sm text-slate-700 cursor-pointer">
              <span>In-app push notifications</span>
              <input
                type="checkbox"
                checked={notificationsEnabled}
                onChange={(e) => setNotificationsEnabled(e.target.checked)}
                className="w-4 h-4 accent-blue-700"
              />
            </label>
            <label className="flex items-center justify-between text-sm text-slate-700 cursor-pointer">
              <span>Email summary notifications</span>
              <input
                type="checkbox"
                checked={emailNotifications}
                onChange={(e) => setEmailNotifications(e.target.checked)}
                className="w-4 h-4 accent-blue-700"
              />
            </label>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold bg-blue-700 text-white rounded-xl hover:bg-blue-800 disabled:opacity-50"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Changes
            </button>
          </div>
        </form>

        {/* Right: Invites, Support & Account Actions */}
        <div className="lg:col-span-4 space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Invite a Client</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Generate a tracked referral link that pre-assigns the Client role when your collaborator signs up.
            </p>
            <button
              type="button"
              disabled={inviting}
              onClick={handleInviteClient}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-slate-900 text-white rounded-xl hover:bg-slate-800"
            >
              {inviting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
              Generate & Copy Invite Link
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>

          {isAdmin && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Administration</h3>
              <p className="text-xs text-slate-600">Access platform analytics, moderation, and AI dispute mediation.</p>
              <Link
                to="/admin"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-blue-700 text-white rounded-xl hover:bg-blue-800"
              >
                <ShieldCheck className="w-4 h-4" />
                Open Admin Panel
              </Link>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-900 mb-1">Support & Workspace</h3>
            <Link
              to="/help-center"
              className="flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-xl hover:bg-slate-50"
            >
              <HelpCircle className="w-4 h-4 text-slate-500" />
              Help Center & FAQs
            </Link>
            <Link
              to="/feedback"
              className="flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-xl hover:bg-slate-50"
            >
              <MessageSquarePlus className="w-4 h-4 text-slate-500" />
              Send Platform Feedback
            </Link>
            <button
              type="button"
              disabled={clearing}
              onClick={handleClearActivity}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-xl hover:bg-slate-50"
            >
              <Trash2 className="w-4 h-4 text-slate-500" />
              {clearing ? 'Clearing activity...' : 'Clear My Activity'}
            </button>
            <button
              type="button"
              onClick={logout}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-xl hover:bg-slate-50"
            >
              <LogOut className="w-4 h-4 text-slate-500" />
              Sign Out
            </button>
          </div>

          <div className="bg-white border border-red-200 rounded-2xl p-6 space-y-3">
            <h3 className="text-sm font-semibold text-red-700">Delete Account</h3>
            <p className="text-xs text-slate-600">
              Permanently remove your profile and authentication credentials from FlowThread.
            </p>
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="w-full px-4 py-2 text-xs font-semibold border border-red-200 text-red-700 rounded-xl hover:bg-red-50"
              >
                Delete Account
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="flex-1 px-3 py-2 text-xs font-medium border border-slate-200 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await deleteAccount();
                      toast.success('Account deleted.');
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : 'Please re-authenticate before deleting your account.');
                    }
                  }}
                  className="flex-1 px-3 py-2 text-xs font-semibold bg-red-600 text-white rounded-xl hover:bg-red-700"
                >
                  Confirm Delete
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
