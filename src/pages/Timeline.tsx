import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  addDoc,
  doc,
  updateDoc,
  deleteDoc,
  getDocs,
  serverTimestamp,
  collectionGroup,
} from 'firebase/firestore';
import {
  Plus,
  Search,
  Sparkles,
  Users,
  Trash2,
  ArrowRight,
  X,
  Loader2,
  Activity,
  Briefcase,
  CheckCircle2,
  Star,
} from 'lucide-react';
import { toast } from 'sonner';
import { db, formatTimestamp, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { createUserNotification } from '../contexts/NotificationContext';
import { aiService, FreelancerRecommendation, MatchProjectResult } from '../lib/ai';
import { AppShell } from '../components/AppShell';
import {
  BLUEPRINT_LIMITS,
  PROJECT_CATEGORIES,
  PublicProfile,
  TimelineEvent,
  WorkPost,
} from '../types/flowthread';

export function Timeline() {
  const { firebaseUser, profile, isAdmin } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'feed' | 'activity'>('feed');
  const [posts, setPosts] = useState<WorkPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activityEvents, setActivityEvents] = useState<TimelineEvent[]>([]);

  // Create Project Modal (Client)
  const [createOpen, setCreateOpen] = useState(false);
  const [aiBrief, setAiBrief] = useState('');
  const [generatingBrief, setGeneratingBrief] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(PROJECT_CATEGORIES[0]);
  const [budget, setBudget] = useState('');
  const [deadline, setDeadline] = useState('');
  const [description, setDescription] = useState('');
  const [creatingPost, setCreatingPost] = useState(false);

  // AI Match Score (Freelancer)
  const [matchScores, setMatchScores] = useState<Record<string, MatchProjectResult>>({});
  const [matchingPostId, setMatchingPostId] = useState<string | null>(null);
  const [acceptingPostId, setAcceptingPostId] = useState<string | null>(null);

  // AI Recommended Freelancers Modal (Client)
  const [recModalPost, setRecModalPost] = useState<WorkPost | null>(null);
  const [recommendations, setRecommendations] = useState<FreelancerRecommendation[]>([]);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [freelancerMap, setFreelancerMap] = useState<Record<string, PublicProfile>>({});

  const uid = firebaseUser?.uid || '';
  const canPostProjects = profile?.role === 'client' || isAdmin;

  useEffect(() => {
    if (!uid) return;
    setLoadingPosts(true);
    const q = query(
      collection(db, 'workPosts'),
      where('status', '==', 'open'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items: WorkPost[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WorkPost, 'id'>),
        }));
        setPosts(items);
        setLoadingPosts(false);
      },
      (error) => {
        setLoadingPosts(false);
        handleFirestoreError(error, OperationType.LIST, 'workPosts');
      }
    );
    return unsub;
  }, [uid]);

  useEffect(() => {
    if (!uid || activeTab !== 'activity') return;
    const q = query(
      collectionGroup(db, 'timeline'),
      where('actorId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setActivityEvents(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TimelineEvent, 'id'>) }))
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'timeline');
      }
    );
    return unsub;
  }, [uid, activeTab]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return posts;
    return posts.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [posts, searchQuery]);

  const handleAiGenerateBrief = async () => {
    if (aiBrief.trim().length < 4) {
      toast.error('Enter a brief description of your project first.');
      return;
    }
    setGeneratingBrief(true);
    try {
      const res = await aiService.generateProjectDetails(aiBrief, category);
      setTitle(res.title.slice(0, BLUEPRINT_LIMITS.postTitleMax));
      setDescription(res.description.slice(0, BLUEPRINT_LIMITS.postDescriptionMax));
      setBudget(String(res.suggestedBudget || 500));
      if (PROJECT_CATEGORIES.includes(res.category as (typeof PROJECT_CATEGORIES)[number])) {
        setCategory(res.category);
      }
      const targetDate = new Date();
      targetDate.setDate(targetDate.getDate() + (res.suggestedDeadlineDays || 14));
      setDeadline(targetDate.toISOString().split('T')[0]);
      toast.success('Project brief drafted with AI.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'AI generation failed.');
    } finally {
      setGeneratingBrief(false);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !uid) return;
    const parsedBudget = Number(budget);
    if (!title.trim() || !description.trim() || !deadline.trim() || isNaN(parsedBudget) || parsedBudget < 1) {
      toast.error('Please fill in all fields with a valid budget.');
      return;
    }

    setCreatingPost(true);
    try {
      await addDoc(collection(db, 'workPosts'), {
        clientId: uid,
        clientName: profile.displayName.slice(0, 100),
        clientPhoto: (profile.photoURL || '').slice(0, BLUEPRINT_LIMITS.photoMaxBytes),
        title: title.trim().slice(0, BLUEPRINT_LIMITS.postTitleMax),
        category,
        budget: Math.min(1000000, Math.round(parsedBudget)),
        deadline: deadline.trim().slice(0, 40),
        description: description.trim().slice(0, BLUEPRINT_LIMITS.postDescriptionMax),
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      toast.success('Project posted to the Work Feed.');
      setCreateOpen(false);
      setAiBrief('');
      setTitle('');
      setBudget('');
      setDeadline('');
      setDescription('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'workPosts');
    } finally {
      setCreatingPost(false);
    }
  };

  const handleCheckMatch = async (post: WorkPost) => {
    if (!profile) return;
    setMatchingPostId(post.id);
    try {
      const result = await aiService.matchProject(
        {
          title: post.title,
          description: post.description,
          category: post.category,
          budget: post.budget,
        },
        {
          skills: profile.skills || [],
          bio: profile.bio || '',
          location: profile.location || '',
          rating: profile.rating || 0,
        }
      );
      setMatchScores((prev) => ({ ...prev, [post.id]: result }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Match calculation failed.');
    } finally {
      setMatchingPostId(null);
    }
  };

  const handleAcceptProject = async (post: WorkPost) => {
    if (!profile || !uid) return;
    if (post.clientId === uid) {
      toast.error('You cannot accept your own project post.');
      return;
    }
    setAcceptingPostId(post.id);
    try {
      const threadRef = await addDoc(collection(db, 'threads'), {
        title: post.title.slice(0, 160),
        clientId: post.clientId,
        clientName: post.clientName,
        clientPhoto: post.clientPhoto || '',
        freelancerId: uid,
        freelancerName: profile.displayName,
        freelancerPhoto: profile.photoURL || '',
        participantIds: [post.clientId, uid],
        workPostId: post.id,
        lastMessage: `${profile.displayName} accepted the project brief.`,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'workPosts', post.id), {
        status: 'linked',
        linkedThreadId: threadRef.id,
        acceptedByUid: uid,
        updatedAt: serverTimestamp(),
      });

      await addDoc(collection(db, 'threads', threadRef.id, 'timeline'), {
        threadId: threadRef.id,
        actorId: uid,
        actorName: profile.displayName,
        type: 'thread_created',
        summary: `Accepted project "${post.title}" ($${post.budget}) and opened workspace thread.`,
        createdAt: serverTimestamp(),
      });

      await createUserNotification({
        recipientId: post.clientId,
        senderId: uid,
        type: 'task',
        title: 'Project accepted',
        body: `${profile.displayName} accepted "${post.title}" and started a workspace thread.`,
        threadId: threadRef.id,
      });

      toast.success('Project accepted. Opening workspace thread...');
      navigate(`/threads/${threadRef.id}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workPosts/${post.id}`);
    } finally {
      setAcceptingPostId(null);
    }
  };

  const handleRecommendFreelancers = async (post: WorkPost) => {
    setRecModalPost(post);
    setLoadingRecs(true);
    setRecommendations([]);
    try {
      const snap = await getDocs(
        query(collection(db, 'publicProfiles'), where('role', '==', 'freelancer'), limit(25))
      );
      const freelancers = snap.docs
        .map((d) => d.data() as PublicProfile)
        .filter((f) => f.uid !== uid && !f.banned);

      const map: Record<string, PublicProfile> = {};
      freelancers.forEach((f) => {
        map[f.uid] = f;
      });
      setFreelancerMap(map);

      if (freelancers.length === 0) {
        setLoadingRecs(false);
        return;
      }

      const res = await aiService.recommendFreelancers(
        {
          title: post.title,
          description: post.description,
          category: post.category,
          budget: post.budget,
        },
        freelancers
      );
      setRecommendations(res.recommendations || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load AI recommendations.');
    } finally {
      setLoadingRecs(false);
    }
  };

  const handleStartThreadWithFreelancer = async (post: WorkPost, freelancer: PublicProfile) => {
    if (!profile || !uid) return;
    try {
      const threadRef = await addDoc(collection(db, 'threads'), {
        title: post.title.slice(0, 160),
        clientId: uid,
        clientName: profile.displayName,
        clientPhoto: profile.photoURL || '',
        freelancerId: freelancer.uid,
        freelancerName: freelancer.displayName,
        freelancerPhoto: freelancer.photoURL || '',
        participantIds: [uid, freelancer.uid],
        workPostId: post.id,
        lastMessage: `${profile.displayName} invited ${freelancer.displayName} to discuss "${post.title}".`,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await addDoc(collection(db, 'threads', threadRef.id, 'timeline'), {
        threadId: threadRef.id,
        actorId: uid,
        actorName: profile.displayName,
        type: 'thread_created',
        summary: `Started workspace thread with ${freelancer.displayName} for "${post.title}".`,
        createdAt: serverTimestamp(),
      });

      await createUserNotification({
        recipientId: freelancer.uid,
        senderId: uid,
        type: 'task',
        title: 'New project invitation',
        body: `${profile.displayName} invited you to collaborate on "${post.title}".`,
        threadId: threadRef.id,
      });

      setRecModalPost(null);
      navigate(`/threads/${threadRef.id}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'threads');
    }
  };

  const handleDeletePost = async (postId: string) => {
    try {
      await deleteDoc(doc(db, 'workPosts', postId));
      toast.success('Project removed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workPosts/${postId}`);
    }
  };

  return (
    <AppShell
      title="Project Feed & Activity"
      actions={
        canPostProjects ? (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-xl hover:bg-blue-800 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Post Project
          </button>
        ) : undefined
      }
    >
      {/* Tabs & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('feed')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'feed' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Briefcase className="w-3.5 h-3.5" />
            Work Feed
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('activity')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'activity' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            Activity Stream
          </button>
        </div>

        {activeTab === 'feed' && (
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, category, scope..."
              className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {activeTab === 'feed' ? (
        loadingPosts ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-52 bg-white border border-slate-200 rounded-2xl p-6 animate-pulse" />
            ))}
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
            <h3 className="text-base font-semibold text-slate-900">No open projects found</h3>
            <p className="text-sm text-slate-500 mt-1">
              {searchQuery
                ? 'Try clearing your search filter.'
                : canPostProjects
                ? 'Post your first project brief to start matching with freelancers.'
                : 'Check back soon for new client project briefs.'}
            </p>
            {canPostProjects && !searchQuery && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-xl hover:bg-blue-800"
              >
                <Plus className="w-4 h-4" />
                Post Project
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredPosts.map((post) => {
              const isOwner = post.clientId === uid;
              const match = matchScores[post.id];

              return (
                <article
                  key={post.id}
                  className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-2">
                      <div className="flex items-center gap-2 min-w-0 truncate">
                        <span className="font-medium text-slate-700">{post.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900">
                          ${post.budget.toLocaleString()}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">Due {post.deadline}</span>
                      </div>
                      {(isOwner || isAdmin) && (
                        <button
                          type="button"
                          onClick={() => handleDeletePost(post.id)}
                          className="p-1 text-slate-400 hover:text-red-600 transition-colors"
                          title="Remove project"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <h2 className="text-lg font-semibold text-slate-900 leading-snug">{post.title}</h2>
                    <p className="text-sm text-slate-600 mt-2 line-clamp-3 leading-relaxed">
                      {post.description}
                    </p>

                    {match && (
                      <div className="mt-4 p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs">
                        <div className="flex items-center justify-between font-semibold text-blue-900">
                          <span>AI Match Score</span>
                          <span className="font-mono tabular-nums">{match.matchScore}%</span>
                        </div>
                        <p className="text-blue-800 mt-1">{match.explanation}</p>
                      </div>
                    )}
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                        {post.clientPhoto ? (
                          <img
                            src={post.clientPhoto}
                            alt={post.clientName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-xs font-semibold text-slate-600">
                            {post.clientName.charAt(0).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-medium text-slate-700 truncate">{post.clientName}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      {isOwner ? (
                        <button
                          type="button"
                          onClick={() => handleRecommendFreelancers(post)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 text-slate-800 rounded-xl hover:bg-slate-50 whitespace-nowrap"
                        >
                          <Users className="w-3.5 h-3.5 text-blue-700" />
                          AI Recommend Freelancers
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={matchingPostId === post.id}
                            onClick={() => handleCheckMatch(post)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                          >
                            {matchingPostId === post.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5 text-blue-700" />
                            )}
                            Match Score
                          </button>
                          <button
                            type="button"
                            disabled={acceptingPostId === post.id}
                            onClick={() => handleAcceptProject(post)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-xl hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                          >
                            {acceptingPostId === post.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                            Accept
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
          {activityEvents.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              No Proof-of-Work activity recorded yet. Start a project thread or create a milestone to see live activity here.
            </div>
          ) : (
            activityEvents.map((ev) => (
              <div key={ev.id} className="px-6 py-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">{ev.summary}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {ev.actorName} · {ev.type.replace(/_/g, ' ')} ·{' '}
                    <span className="font-mono">{formatTimestamp(ev.createdAt)}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/threads/${ev.threadId}`)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline shrink-0"
                >
                  Open thread
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Create Project Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full p-6 sm:p-8 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h2 className="font-display text-xl font-semibold text-slate-900">Post a Project Brief</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-900 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* AI Brief Generator */}
            <div className="mt-5 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                AI Project Details Assistant
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={aiBrief}
                  onChange={(e) => setAiBrief(e.target.value)}
                  placeholder="Describe your project briefly (e.g., Redesign SaaS landing page in Figma)"
                  className="flex-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="button"
                  disabled={generatingBrief}
                  onClick={handleAiGenerateBrief}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                >
                  {generatingBrief ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  Generate
                </button>
              </div>
            </div>

            <form onSubmit={handleCreatePost} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Project Title *</label>
                <input
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.postTitleMax}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Build Stripe & SadaPay checkout UI"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {PROJECT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Budget (USD) *</label>
                  <input
                    type="number"
                    min={1}
                    max={1000000}
                    required
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    placeholder="750"
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Deadline *</label>
                  <input
                    type="date"
                    required
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm font-mono border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Scope & Deliverables *</label>
                <textarea
                  rows={4}
                  required
                  maxLength={BLUEPRINT_LIMITS.postDescriptionMax}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Outline the exact deliverables, tech stack, or design files expected..."
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingPost}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-blue-700 text-white rounded-xl hover:bg-blue-800 disabled:opacity-50"
                >
                  {creatingPost && <Loader2 className="w-4 h-4 animate-spin" />}
                  Publish Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AI Recommended Freelancers Modal */}
      {recModalPost && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 sm:p-8 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <div>
                <p className="text-xs text-slate-500">AI Freelancer Recommendations</p>
                <h2 className="font-display text-xl font-semibold text-slate-900 mt-0.5">
                  {recModalPost.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setRecModalPost(null)}
                className="p-1.5 text-slate-400 hover:text-slate-900 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5">
              {loadingRecs ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-sm text-slate-600">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-700" />
                  Scoring active freelancer profiles...
                </div>
              ) : recommendations.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  No matching freelancer profiles are registered yet. Invite freelancers or wait for applicants in the Work Feed.
                </div>
              ) : (
                <div className="space-y-4">
                  {recommendations.map((rec) => {
                    const f = freelancerMap[rec.uid];
                    return (
                      <div
                        key={rec.uid}
                        className="p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2.5">
                            <span className="font-semibold text-sm text-slate-900">
                              {rec.displayName}
                            </span>
                            <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
                              {rec.matchScore}% match
                            </span>
                            {f && f.ratingCount > 0 && (
                              <span className="inline-flex items-center gap-1 text-xs text-slate-600 font-mono tabular-nums">
                                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                                {f.rating.toFixed(1)}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 mt-1 leading-relaxed">{rec.reason}</p>
                          {f?.skills && f.skills.length > 0 && (
                            <p className="text-[11px] text-slate-500 mt-1.5">
                              Skills: {f.skills.slice(0, 5).join(' · ')}
                            </p>
                          )}
                        </div>
                        {f && (
                          <button
                            type="button"
                            onClick={() => handleStartThreadWithFreelancer(recModalPost, f)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-xl hover:bg-slate-800 shrink-0 whitespace-nowrap"
                          >
                            Start Thread
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
