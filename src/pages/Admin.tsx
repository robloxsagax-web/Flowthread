import React, { useEffect, useState, useMemo } from 'react';
import {
  collection,
  collectionGroup,
  query,
  limit,
  getDocs,
  updateDoc,
  addDoc,
  doc,
  orderBy,
  serverTimestamp,
} from 'firebase/firestore';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  Search,
  ShieldAlert,
  Sparkles,
  Loader2,
  X,
  Star,
  Eye,
  CheckCircle2,
  Ban,
} from 'lucide-react';
import { toast } from 'sonner';
import { db, formatTimestamp, handleFirestoreError, OperationType } from '../lib/firebase';
import { aiService, DisputeResolutionResult } from '../lib/ai';
import { AppShell } from '../components/AppShell';
import {
  ChatMessage,
  MilestoneTask,
  TASK_STATUS_LABELS,
  TaskStatus,
  Thread,
  UserProfile,
} from '../types/flowthread';

type AdminTab = 'analytics' | 'users' | 'threads' | 'tasks' | 'disputes';

export function Admin() {
  const [tab, setTab] = useState<AdminTab>('analytics');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [tasks, setTasks] = useState<MilestoneTask[]>([]);
  const [loading, setLoading] = useState(true);

  const [userSearch, setUserSearch] = useState('');
  const [taskStatusFilter, setTaskStatusFilter] = useState('all');

  // Thread details modal
  const [selectedThread, setSelectedThread] = useState<Thread | null>(null);
  const [threadMessages, setThreadMessages] = useState<ChatMessage[]>([]);
  const [threadTasks, setThreadTasks] = useState<MilestoneTask[]>([]);
  const [loadingThreadDetail, setLoadingThreadDetail] = useState(false);

  // AI Dispute Analysis
  const [aiDisputes, setAiDisputes] = useState<Record<string, DisputeResolutionResult>>({});
  const [analyzingTaskId, setAnalyzingTaskId] = useState<string | null>(null);

  const loadPlatformData = async () => {
    setLoading(true);
    try {
      const [uSnap, tSnap, taskSnap] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(150))),
        getDocs(query(collection(db, 'threads'), limit(150))),
        getDocs(query(collectionGroup(db, 'tasks'), limit(200))),
      ]);
      setUsers(uSnap.docs.map((d) => d.data() as UserProfile));
      setThreads(tSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Thread, 'id'>) })));
      setTasks(taskSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MilestoneTask, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'admin-overview');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlatformData();
  }, []);

  const completedTasksCount = useMemo(
    () => tasks.filter((t) => t.status === TaskStatus.COMPLETED).length,
    [tasks]
  );

  const disputedTasks = useMemo(
    () => tasks.filter((t) => t.status === TaskStatus.DISPUTED),
    [tasks]
  );

  const entityChartData = useMemo(
    () => [
      { name: 'Users', count: users.length },
      { name: 'Threads', count: threads.length },
      { name: 'Tasks', count: tasks.length },
      { name: 'Completed', count: completedTasksCount },
    ],
    [users.length, threads.length, tasks.length, completedTasksCount]
  );

  const taskStatusChartData = useMemo(() => {
    const counts: Record<string, number> = {};
    tasks.forEach((t) => {
      counts[t.status] = (counts[t.status] || 0) + 1;
    });
    return Object.entries(counts).map(([status, count]) => ({
      name: TASK_STATUS_LABELS[status as TaskStatus] || status,
      count,
    }));
  }, [tasks]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const filteredTasks = useMemo(() => {
    if (taskStatusFilter === 'all') return tasks;
    return tasks.filter((t) => t.status === taskStatusFilter);
  }, [tasks, taskStatusFilter]);

  const handleToggleBan = async (u: UserProfile) => {
    const nextBanned = !u.banned;
    try {
      await updateDoc(doc(db, 'users', u.uid), {
        banned: nextBanned,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'publicProfiles', u.uid), {
        banned: nextBanned,
        updatedAt: serverTimestamp(),
      });
      setUsers((prev) => prev.map((item) => (item.uid === u.uid ? { ...item, banned: nextBanned } : item)));
      toast.success(nextBanned ? `${u.displayName} banned.` : `${u.displayName} unbanned.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${u.uid}`);
    }
  };

  const openThreadDetails = async (thread: Thread) => {
    setSelectedThread(thread);
    setLoadingThreadDetail(true);
    try {
      const [mSnap, tSnap] = await Promise.all([
        getDocs(query(collection(db, 'threads', thread.id, 'messages'), orderBy('createdAt', 'asc'), limit(100))),
        getDocs(query(collection(db, 'threads', thread.id, 'tasks'), limit(50))),
      ]);
      setThreadMessages(mSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) })));
      setThreadTasks(tSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MilestoneTask, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `threads/${thread.id}`);
    } finally {
      setLoadingThreadDetail(false);
    }
  };

  const handleAnalyzeDispute = async (task: MilestoneTask) => {
    setAnalyzingTaskId(task.id);
    try {
      const mSnap = await getDocs(
        query(collection(db, 'threads', task.threadId, 'messages'), orderBy('createdAt', 'asc'), limit(30))
      );
      const msgs = mSnap.docs.map((d) => d.data() as ChatMessage);
      const res = await aiService.suggestDisputeResolution(
        {
          title: task.title,
          description: task.description,
          price: task.price,
          deadline: task.deadline,
          status: task.status,
          paymentMethod: task.paymentMethod,
          deliveryUrl: task.deliveryUrl,
          deliveryNotes: task.deliveryNotes,
        },
        msgs.map((m) => ({
          senderRole: m.senderRole,
          senderName: m.senderName,
          text: m.text,
        }))
      );
      setAiDisputes((prev) => ({ ...prev, [task.id]: res }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'AI dispute analysis failed.');
    } finally {
      setAnalyzingTaskId(null);
    }
  };

  const handleResolveDispute = async (task: MilestoneTask, resolution: 'pay' | 'refund') => {
    try {
      const nextStatus = resolution === 'pay' ? TaskStatus.COMPLETED : TaskStatus.PENDING;
      const note =
        resolution === 'pay'
          ? 'Resolved by Admin: Payout awarded to Freelancer.'
          : 'Resolved by Admin: Returned / Refunded in favor of Client.';

      await updateDoc(doc(db, 'threads', task.threadId, 'tasks', task.id), {
        status: nextStatus,
        disputeResolution: note,
        updatedAt: serverTimestamp(),
      });

      await addDoc(collection(db, 'threads', task.threadId, 'timeline'), {
        threadId: task.threadId,
        actorId: 'admin',
        actorName: 'FlowThread Admin',
        type: 'dispute_resolved',
        summary: `${note} (${task.title})`,
        createdAt: serverTimestamp(),
      });

      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus, disputeResolution: note } : t))
      );
      toast.success(note);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `threads/${task.threadId}/tasks/${task.id}`);
    }
  };

  return (
    <AppShell
      title="Admin Console"
      actions={
        <button
          type="button"
          onClick={loadPlatformData}
          className="px-3.5 py-1.5 text-xs font-semibold border border-slate-200 bg-white text-slate-700 rounded-xl hover:bg-slate-50"
        >
          Refresh Data
        </button>
      }
    >
      {/* 5 Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit mb-6">
        {(
          [
            ['analytics', 'Analytics'],
            ['users', `Users (${users.length})`],
            ['threads', `Threads (${threads.length})`],
            ['tasks', `Tasks (${tasks.length})`],
            ['disputes', `Disputes (${disputedTasks.length})`],
          ] as Array<[AdminTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              tab === key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-sm text-slate-500">
          Loading platform metrics...
        </div>
      ) : tab === 'analytics' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              ['Total Users', users.length],
              ['Total Threads', threads.length],
              ['Total Tasks', tasks.length],
              ['Completed Tasks', completedTasksCount],
            ].map(([label, val]) => (
              <div key={String(label)} className="bg-white border border-slate-200 rounded-2xl p-5">
                <p className="text-xs font-medium text-slate-500">{label}</p>
                <p className="font-mono text-3xl font-bold text-slate-900 tabular-nums mt-2">{val}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-6">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Platform Entities</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={entityChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#0f172a" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Tasks by Lifecycle Status</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={taskStatusChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#475569' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      ) : tab === 'users' ? (
        <div className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search users by name, email, or UID..."
              className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-slate-200 rounded-xl"
            />
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Rating</th>
                  <th className="py-3 px-4">Disputes</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredUsers.map((u) => (
                  <tr key={u.uid} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                          {u.photoURL ? (
                            <img
                              src={u.photoURL}
                              alt={u.displayName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="font-semibold text-slate-700">
                              {u.displayName.charAt(0).toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900">{u.displayName}</p>
                          <p className="text-slate-500">{u.email}</p>
                          <p className="font-mono text-[10px] text-slate-400">{u.uid}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 capitalize text-slate-700">{u.role || 'Unassigned'}</td>
                    <td className="py-3 px-4 font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        {u.ratingCount > 0 ? `${u.rating.toFixed(1)} (${u.ratingCount})` : '0.0'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums">{u.disputeCount || 0}</td>
                    <td className="py-3 px-4">
                      <span className={`font-semibold ${u.banned ? 'text-red-600' : 'text-emerald-700'}`}>
                        {u.banned ? 'Banned' : 'Active'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleBan(u)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                          u.banned
                            ? 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                            : 'border-red-200 text-red-700 hover:bg-red-50'
                        }`}
                      >
                        {u.banned ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                        {u.banned ? 'Unban' : 'Ban'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'threads' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {threads.map((t) => (
            <div key={t.id} className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{t.title}</h3>
                <p className="text-xs text-slate-500 mt-1">
                  {t.clientName || 'Client'} ↔ {t.freelancerName || 'Freelancer'} ·{' '}
                  {t.participantIds?.length || 2} participants
                </p>
                <p className="text-xs text-slate-600 mt-2 line-clamp-2">{t.lastMessage || 'No messages'}</p>
              </div>
              <button
                type="button"
                onClick={() => openThreadDetails(t)}
                className="mt-4 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 rounded-xl hover:bg-slate-50"
              >
                <Eye className="w-3.5 h-3.5" />
                Inspect Thread
              </button>
            </div>
          ))}
        </div>
      ) : tab === 'tasks' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <select
              value={taskStatusFilter}
              onChange={(e) => setTaskStatusFilter(e.target.value)}
              className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-200 rounded-xl"
            >
              <option value="all">All Task Statuses</option>
              {Object.values(TaskStatus).map((st) => (
                <option key={st} value={st}>
                  {TASK_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
            {filteredTasks.map((t) => (
              <div key={t.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{t.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {TASK_STATUS_LABELS[t.status]} · <span className="font-mono">${t.price}</span> · Due {t.deadline}
                  </p>
                </div>
                <span className="font-mono text-xs text-slate-400">Thread: {t.threadId}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* Disputes Tab */
        <div className="space-y-4">
          {disputedTasks.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-sm text-slate-500">
              No active milestone disputes right now.
            </div>
          ) : (
            disputedTasks.map((task) => {
              const analysis = aiDisputes[task.id];
              return (
                <div key={task.id} className="bg-white border border-red-200 rounded-2xl p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-red-700 font-semibold mb-1">
                        <ShieldAlert className="w-4 h-4" />
                        Disputed Milestone · <span className="font-mono">${task.price}</span>
                      </div>
                      <h3 className="text-base font-semibold text-slate-900">{task.title}</h3>
                      <p className="text-xs text-slate-600 mt-1">{task.description}</p>
                      {task.disputeReason && (
                        <p className="text-xs text-red-800 mt-2 font-medium">
                          Dispute Reason: {task.disputeReason}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={analyzingTaskId === task.id}
                      onClick={() => handleAnalyzeDispute(task)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-xl hover:bg-slate-800 disabled:opacity-50 shrink-0 whitespace-nowrap"
                    >
                      {analyzingTaskId === task.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      Analyze Dispute with AI
                    </button>
                  </div>

                  {analysis && (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                      <p className="font-semibold text-slate-900">
                        AI Conflict Summary: <span className="font-normal text-slate-700">{analysis.conflictSummary}</span>
                      </p>
                      <p className="font-semibold text-slate-900">
                        Reasoning: <span className="font-normal text-slate-700">{analysis.reasoning}</span>
                      </p>
                      <p className="font-semibold text-blue-800">
                        Recommendation: {analysis.recommendationLabel} ({analysis.recommendation})
                      </p>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => handleResolveDispute(task, 'pay')}
                      className="px-4 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-xl hover:bg-emerald-800"
                    >
                      Resolve for Freelancer (Pay)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolveDispute(task, 'refund')}
                      className="px-4 py-2 text-xs font-semibold border border-slate-300 text-slate-800 rounded-xl hover:bg-slate-50"
                    >
                      Resolve for Client (Refund)
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Thread Details Modal */}
      {selectedThread && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">{selectedThread.title}</h2>
                <p className="text-xs text-slate-500">
                  {selectedThread.clientName} ↔ {selectedThread.freelancerName}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedThread(null)} className="text-slate-400 hover:text-slate-900">
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingThreadDetail ? (
              <div className="py-10 text-center text-xs text-slate-500">Loading thread details...</div>
            ) : (
              <div className="mt-4 space-y-5 max-h-[65vh] overflow-y-auto">
                <div>
                  <h3 className="text-xs font-semibold text-slate-700 mb-2">
                    Tasks ({threadTasks.length})
                  </h3>
                  {threadTasks.length === 0 ? (
                    <p className="text-xs text-slate-400">No tasks in this thread.</p>
                  ) : (
                    <div className="space-y-2">
                      {threadTasks.map((t) => (
                        <div key={t.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                          <span className="font-semibold text-slate-900">{t.title}</span> ·{' '}
                          <span className="font-mono">${t.price}</span> · {TASK_STATUS_LABELS[t.status]}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-slate-700 mb-2">
                    Message History ({threadMessages.length})
                  </h3>
                  {threadMessages.length === 0 ? (
                    <p className="text-xs text-slate-400">No messages in this thread.</p>
                  ) : (
                    <div className="space-y-2">
                      {threadMessages.map((m) => (
                        <div key={m.id} className="p-3 rounded-xl border border-slate-200 text-xs">
                          <div className="flex items-center justify-between text-slate-500 mb-1">
                            <span className="font-semibold text-slate-800">{m.senderName}</span>
                            <span className="font-mono">{formatTimestamp(m.createdAt)}</span>
                          </div>
                          <p className="text-slate-700">{m.text}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
