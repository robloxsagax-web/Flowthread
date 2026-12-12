import React, { useEffect, useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  addDoc,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { Plus, Search, Trash2, ShieldCheck, MessageSquare, X, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { db, formatTimestamp, hashEmail, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { AppShell } from '../components/AppShell';
import { Thread } from '../types/flowthread';

export function Threads() {
  const { firebaseUser, profile } = useAuth();
  const navigate = useNavigate();

  const [threads, setThreads] = useState<Thread[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Create New Chat modal
  const [modalOpen, setModalOpen] = useState(false);
  const [chatTitle, setChatTitle] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [freelancerEmail, setFreelancerEmail] = useState('');
  const [creating, setCreating] = useState(false);

  const uid = firebaseUser?.uid || '';

  useEffect(() => {
    if (!uid) return;
    setLoading(true);
    const q = query(
      collection(db, 'threads'),
      where('participantIds', 'array-contains', uid),
      orderBy('updatedAt', 'desc'),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setThreads(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Thread, 'id'>) })));
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'threads');
      }
    );
    return unsub;
  }, [uid]);

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        (t.clientName || '').toLowerCase().includes(q) ||
        (t.freelancerName || '').toLowerCase().includes(q)
    );
  }, [threads, search]);

  const handleCreateThread = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !uid) return;
    if (!chatTitle.trim() || !clientEmail.trim() || !freelancerEmail.trim()) {
      toast.error('Please enter a title and both participant emails.');
      return;
    }
    if (clientEmail.trim().toLowerCase() === freelancerEmail.trim().toLowerCase()) {
      toast.error('Client email and Freelancer email must belong to two different accounts.');
      return;
    }

    setCreating(true);
    try {
      const [cHash, fHash] = await Promise.all([
        hashEmail(clientEmail),
        hashEmail(freelancerEmail),
      ]);
      const [cSnap, fSnap] = await Promise.all([
        getDoc(doc(db, 'emailDirectory', cHash)),
        getDoc(doc(db, 'emailDirectory', fHash)),
      ]);

      if (!cSnap.exists()) {
        toast.error(`No verified account found for ${clientEmail}.`);
        setCreating(false);
        return;
      }
      if (!fSnap.exists()) {
        toast.error(`No verified account found for ${freelancerEmail}.`);
        setCreating(false);
        return;
      }

      const clientData = cSnap.data();
      const freelancerData = fSnap.data();

      if (clientData.uid !== uid && freelancerData.uid !== uid) {
        toast.error('You must be either the client or freelancer in the chat you create.');
        setCreating(false);
        return;
      }

      const threadRef = await addDoc(collection(db, 'threads'), {
        title: chatTitle.trim().slice(0, 160),
        clientId: clientData.uid,
        clientName: clientData.displayName || 'Client',
        clientPhoto: clientData.photoURL || '',
        freelancerId: freelancerData.uid,
        freelancerName: freelancerData.displayName || 'Freelancer',
        freelancerPhoto: freelancerData.photoURL || '',
        participantIds: [clientData.uid, freelancerData.uid],
        lastMessage: 'Workspace thread initialized.',
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await addDoc(collection(db, 'threads', threadRef.id, 'timeline'), {
        threadId: threadRef.id,
        actorId: uid,
        actorName: profile.displayName,
        type: 'thread_created',
        summary: `Created workspace thread "${chatTitle.trim()}"`,
        createdAt: serverTimestamp(),
      });

      toast.success('Workspace thread created.');
      setModalOpen(false);
      setChatTitle('');
      setClientEmail('');
      setFreelancerEmail('');
      navigate(`/threads/${threadRef.id}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'threads');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteThread = async (threadId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await deleteDoc(doc(db, 'threads', threadId));
      toast.success('Workspace thread deleted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `threads/${threadId}`);
    }
  };

  return (
    <AppShell
      title="Workspace Chats"
      actions={
        <button
          type="button"
          onClick={() => {
            if (profile?.role === 'client') setClientEmail(profile.email);
            if (profile?.role === 'freelancer') setFreelancerEmail(profile.email);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-xl hover:bg-blue-800 transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          New Chat
        </button>
      }
    >
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <p className="text-sm text-slate-600">
          Real-time project threads linking client requirements, milestones, and Proof-of-Work timelines.
        </p>
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search chats by title or participant..."
            className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : filteredThreads.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
          <MessageSquare className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900">No active workspace threads</h3>
          <p className="text-sm text-slate-500 mt-1">
            Accept a project from the feed or create a new chat using participant emails.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredThreads.map((thread) => {
            const isClient = thread.clientId === uid;
            const counterpartName = isClient ? thread.freelancerName : thread.clientName;
            const counterpartPhoto = isClient ? thread.freelancerPhoto : thread.clientPhoto;
            const counterpartRole = isClient ? 'Freelancer' : 'Client';

            return (
              <Link
                key={thread.id}
                to={`/threads/${thread.id}`}
                className="block bg-white border border-slate-200 rounded-2xl p-5 hover:border-slate-400 transition-colors"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                      {counterpartPhoto ? (
                        <img
                          src={counterpartPhoto}
                          alt={counterpartName || 'Participant'}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-sm font-semibold text-slate-600">
                          {(counterpartName || 'U').charAt(0).toUpperCase()}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-0.5">
                        <span className="font-medium text-slate-700">{counterpartName || 'Collaborator'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{counterpartRole}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Verified Participant
                        </span>
                      </div>
                      <h2 className="text-base font-semibold text-slate-900 truncate">{thread.title}</h2>
                      <p className="text-xs text-slate-600 mt-1 truncate">
                        {thread.lastMessage || 'Open workspace to start messaging'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[11px] font-mono text-slate-400 hidden sm:inline">
                      {formatTimestamp(thread.updatedAt)}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteThread(thread.id, e)}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors"
                      title="Delete chat"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h2 className="font-display text-lg font-semibold text-slate-900">Create New Chat</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-900 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateThread} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Chat Title *</label>
                <input
                  type="text"
                  required
                  value={chatTitle}
                  onChange={(e) => setChatTitle(e.target.value)}
                  placeholder="e.g., Mobile App Checkout Sprint"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Client Email *</label>
                <input
                  type="email"
                  required
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  placeholder="client@company.com"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Freelancer Email *</label>
                <input
                  type="email"
                  required
                  value={freelancerEmail}
                  onChange={(e) => setFreelancerEmail(e.target.value)}
                  placeholder="freelancer@studio.com"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-blue-700 text-white rounded-xl hover:bg-blue-800 disabled:opacity-50"
                >
                  {creating && <Loader2 className="w-4 h-4 animate-spin" />}
                  Create Thread
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
