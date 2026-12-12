import React, { useEffect, useState, useRef, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  doc,
  collection,
  query,
  orderBy,
  limit,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  arrayUnion,
  serverTimestamp,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Send,
  Sparkles,
  Plus,
  FileText,
  Copy,
  Download,
  Check,
  CheckCheck,
  Pencil,
  Trash2,
  AlertTriangle,
  ExternalLink,
  Star,
  Clock,
  ShieldAlert,
  Loader2,
  X,
  User as UserIcon,
  MessageSquare,
} from 'lucide-react';
import { toast } from 'sonner';
import { db, formatTimestamp, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { createUserNotification } from '../contexts/NotificationContext';
import { aiService, ChatSentimentResult, DeliveryCheckResult } from '../lib/ai';
import { AppShell } from '../components/AppShell';
import {
  BLUEPRINT_LIMITS,
  ChatMessage,
  MilestoneTask,
  PAYMENT_METHODS,
  PublicProfile,
  TASK_STATUS_LABELS,
  TaskStatus,
  Thread,
  TimelineEvent,
} from '../types/flowthread';

const STATUS_FILTER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'All' },
  { value: TaskStatus.PENDING, label: 'Pending' },
  { value: TaskStatus.WAITING_PAYMENT_DETAILS, label: 'Payout Info' },
  { value: TaskStatus.WAITING_CLIENT_CONFIRMATION, label: 'Client Pay' },
  { value: TaskStatus.WAITING_FREELANCER_CONFIRMATION, label: 'Confirm' },
  { value: TaskStatus.IN_PROGRESS, label: 'In Progress' },
  { value: TaskStatus.DELIVERED, label: 'Delivered' },
  { value: TaskStatus.COMPLETED, label: 'Completed' },
  { value: TaskStatus.DISPUTED, label: 'Disputed' },
];

export function ChatRoom() {
  const { threadId = '' } = useParams<{ threadId: string }>();
  const { firebaseUser, profile } = useAuth();
  const uid = firebaseUser?.uid || '';

  const [thread, setThread] = useState<Thread | null>(null);
  const [counterpartProfile, setCounterpartProfile] = useState<PublicProfile | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<'chat' | 'timeline'>('chat');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [tasks, setTasks] = useState<MilestoneTask[]>([]);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);

  // Message composer + editing
  const [msgText, setMsgText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // AI Sentiment
  const [sentiment, setSentiment] = useState<ChatSentimentResult>({
    status: 'calm',
    label: 'Calm tone',
    suggestion: 'Communication is constructive.',
  });
  const [sentimentTooltipOpen, setSentimentTooltipOpen] = useState(false);
  const lastSentimentCountRef = useRef(0);

  // AI Chat-to-Task suggestion
  const [aiSuggestion, setAiSuggestion] = useState<{
    title: string;
    description: string;
    price: number;
    deadline: string;
  } | null>(null);

  // Tasks Filter & Create Modal
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDescription, setTaskDescription] = useState('');
  const [taskPrice, setTaskPrice] = useState('');
  const [taskDeadline, setTaskDeadline] = useState('');
  const [creatingTask, setCreatingTask] = useState(false);

  // Payment details input state per task
  const [paymentInputs, setPaymentInputs] = useState<Record<string, string>>({});
  const [voteSelection, setVoteSelection] = useState<Record<string, string>>({});

  // AI Contract Modal
  const [contractModal, setContractModal] = useState<{ taskTitle: string; text: string } | null>(null);
  const [generatingContractFor, setGeneratingContractFor] = useState<string | null>(null);

  // Delivery Modal + AI Readiness Checker
  const [deliveryTask, setDeliveryTask] = useState<MilestoneTask | null>(null);
  const [deliveryUrl, setDeliveryUrl] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [aiDeliveryResult, setAiDeliveryResult] = useState<DeliveryCheckResult | null>(null);
  const [checkingDelivery, setCheckingDelivery] = useState(false);
  const [submittingDelivery, setSubmittingDelivery] = useState(false);

  // Dispute Modal
  const [disputeTask, setDisputeTask] = useState<{ task: MilestoneTask; targetUid: string } | null>(null);
  const [disputeReason, setDisputeReason] = useState('');

  // Rating state per task
  const [ratingStars, setRatingStars] = useState<Record<string, number>>({});
  const [ratingComments, setRatingComments] = useState<Record<string, string>>({});

  // Manual progress update in Timeline tab
  const [progressNote, setProgressNote] = useState('');
  const [postingProgress, setPostingProgress] = useState(false);

  // Load thread
  useEffect(() => {
    if (!threadId || !uid) return;
    const unsub = onSnapshot(
      doc(db, 'threads', threadId),
      (snap) => {
        if (snap.exists()) {
          const data = { id: snap.id, ...(snap.data() as Omit<Thread, 'id'>) };
          setThread(data);
          const otherId = data.clientId === uid ? data.freelancerId : data.clientId;
          getDoc(doc(db, 'publicProfiles', otherId))
            .then((pSnap) => {
              if (pSnap.exists()) setCounterpartProfile(pSnap.data() as PublicProfile);
            })
            .catch(() => {});
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, `threads/${threadId}`)
    );
    return unsub;
  }, [threadId, uid]);

  // Load messages
  useEffect(() => {
    if (!threadId || !uid) return;
    const q = query(
      collection(db, 'threads', threadId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(120)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessage, 'id'>),
        }));
        setMessages(list);
        setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `threads/${threadId}/messages`)
    );
    return unsub;
  }, [threadId, uid]);

  // Mark unseen messages as read
  useEffect(() => {
    if (!threadId || !uid || messages.length === 0) return;
    const unseen = messages.filter(
      (m) => m.senderId !== uid && Array.isArray(m.seenBy) && !m.seenBy.includes(uid)
    );
    unseen.slice(0, 10).forEach((m) => {
      updateDoc(doc(db, 'threads', threadId, 'messages', m.id), {
        seenBy: arrayUnion(uid),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    });
  }, [messages, threadId, uid]);

  // Analyze chat sentiment when message count grows
  useEffect(() => {
    if (messages.length < 2) return;
    if (messages.length === lastSentimentCountRef.current) return;
    lastSentimentCountRef.current = messages.length;

    const timer = setTimeout(() => {
      const recent = messages.slice(-10).map((m) => ({
        senderRole: m.senderRole,
        senderName: m.senderName,
        text: m.text,
      }));
      aiService
        .analyzeChatSentiment(recent)
        .then((res) => setSentiment(res))
        .catch(() => {});
    }, 800);

    return () => clearTimeout(timer);
  }, [messages]);

  // Load tasks
  useEffect(() => {
    if (!threadId || !uid) return;
    const q = query(
      collection(db, 'threads', threadId, 'tasks'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setTasks(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MilestoneTask, 'id'>) })));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `threads/${threadId}/tasks`)
    );
    return unsub;
  }, [threadId, uid]);

  // Load timeline
  useEffect(() => {
    if (!threadId || !uid) return;
    const q = query(
      collection(db, 'threads', threadId, 'timeline'),
      orderBy('createdAt', 'desc'),
      limit(80)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setTimeline(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TimelineEvent, 'id'>) })));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `threads/${threadId}/timeline`)
    );
    return unsub;
  }, [threadId, uid]);

  const isClient = thread?.clientId === uid;
  const counterpartId = thread ? (isClient ? thread.freelancerId : thread.clientId) : '';
  const counterpartName = thread
    ? isClient
      ? thread.freelancerName || 'Freelancer'
      : thread.clientName || 'Client'
    : 'Collaborator';

  const filteredTasks = useMemo(() => {
    if (statusFilter === 'all') return tasks;
    return tasks.filter((t) => t.status === statusFilter);
  }, [tasks, statusFilter]);

  const logTimeline = async (type: TimelineEvent['type'], summary: string) => {
    if (!threadId || !profile) return;
    await addDoc(collection(db, 'threads', threadId, 'timeline'), {
      threadId,
      actorId: uid,
      actorName: profile.displayName,
      type,
      summary: summary.slice(0, 600),
      createdAt: serverTimestamp(),
    });
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = msgText.trim();
    if (!text || !thread || !profile) return;

    setSendingMsg(true);
    setMsgText('');
    try {
      const senderRole = isClient ? 'client' : 'freelancer';
      await addDoc(collection(db, 'threads', threadId, 'messages'), {
        senderId: uid,
        senderName: profile.displayName.slice(0, 100),
        senderRole,
        text: text.slice(0, BLUEPRINT_LIMITS.messageMax),
        seenBy: [uid],
        edited: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'threads', threadId), {
        lastMessage: text.slice(0, 400),
        updatedAt: serverTimestamp(),
      });

      await createUserNotification({
        recipientId: counterpartId,
        senderId: uid,
        type: 'message',
        title: `New message from ${profile.displayName}`,
        body: text.slice(0, 200),
        threadId,
      });

      const recentCtx = messages.slice(-6).map((m) => ({
        senderName: m.senderName,
        text: m.text,
      }));

      // Check @flow ai / hi flow ai command
      if (/(@flow\s*ai|hi\s+flow\s*ai)/i.test(text)) {
        try {
          const aiRes = await aiService.chatCommand(text, recentCtx, 'command');
          if (aiRes.reply) {
            await addDoc(collection(db, 'threads', threadId, 'messages'), {
              senderId: 'flow-ai',
              senderName: 'Flow AI',
              senderRole: 'ai',
              text: aiRes.reply.slice(0, BLUEPRINT_LIMITS.messageMax),
              seenBy: [uid],
              edited: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          if (aiRes.hasTaskIntent && !aiRes.needsMoreInfo && aiRes.taskDraft) {
            setAiSuggestion(aiRes.taskDraft);
          }
        } catch (aiErr) {
          toast.error(aiErr instanceof Error ? aiErr.message : 'Flow AI command failed.');
        }
      } else if (
        senderRole === 'client' &&
        /(\$\d+|\busd\b|\bdeadline\b|\bmilestone\b|\btask\b|\bdeliver\b|\bby\s+[a-z]+)/i.test(text)
      ) {
        // Passive Chat-to-Task detection
        aiService
          .chatCommand(text, recentCtx, 'detect')
          .then((res) => {
            if (res.hasTaskIntent && res.taskDraft) {
              setAiSuggestion(res.taskDraft);
            }
          })
          .catch(() => {});
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `threads/${threadId}/messages`);
    } finally {
      setSendingMsg(false);
    }
  };

  const handleSaveEditMessage = async (msgId: string) => {
    if (!editingText.trim()) return;
    try {
      await updateDoc(doc(db, 'threads', threadId, 'messages', msgId), {
        text: editingText.trim().slice(0, BLUEPRINT_LIMITS.messageMax),
        edited: true,
        updatedAt: serverTimestamp(),
      });
      setEditingMsgId(null);
      setEditingText('');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `threads/${threadId}/messages/${msgId}`);
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    try {
      await deleteDoc(doc(db, 'threads', threadId, 'messages', msgId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `threads/${threadId}/messages/${msgId}`);
    }
  };

  const openTaskModalFromDraft = (draft?: { title: string; description: string; price: number; deadline: string }) => {
    if (draft) {
      setTaskTitle(draft.title);
      setTaskDescription(draft.description);
      setTaskPrice(draft.price > 0 ? String(draft.price) : '');
      setTaskDeadline(draft.deadline || '');
    } else {
      setTaskTitle('');
      setTaskDescription('');
      setTaskPrice('');
      setTaskDeadline('');
    }
    setTaskModalOpen(true);
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!thread || !profile) return;
    const priceNum = Number(taskPrice);
    if (!taskTitle.trim() || !taskDescription.trim() || !taskDeadline.trim() || isNaN(priceNum) || priceNum < 0) {
      toast.error('Enter a valid milestone title, description, price, and deadline.');
      return;
    }

    setCreatingTask(true);
    try {
      await addDoc(collection(db, 'threads', threadId, 'tasks'), {
        threadId,
        clientId: thread.clientId,
        freelancerId: thread.freelancerId,
        createdBy: uid,
        title: taskTitle.trim().slice(0, BLUEPRINT_LIMITS.taskTitleMax),
        description: taskDescription.trim().slice(0, BLUEPRINT_LIMITS.taskDescriptionMax),
        price: Math.min(1000000, Number(priceNum.toFixed(2))),
        deadline: taskDeadline.trim().slice(0, 60),
        status: TaskStatus.PENDING,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await logTimeline('task_created', `Created milestone "${taskTitle.trim()}" ($${priceNum}) due ${taskDeadline.trim()}.`);
      await createUserNotification({
        recipientId: counterpartId,
        senderId: uid,
        type: 'task',
        title: 'New milestone created',
        body: `${profile.displayName} added "${taskTitle.trim()}" ($${priceNum}).`,
        threadId,
      });

      setAiSuggestion(null);
      setTaskModalOpen(false);
      toast.success('Milestone created.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `threads/${threadId}/tasks`);
    } finally {
      setCreatingTask(false);
    }
  };

  // Status 1: Vote Payment Method
  const handleVotePaymentMethod = async (task: MilestoneTask) => {
    const selected = voteSelection[task.id] || PAYMENT_METHODS[0];
    const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };

    if (isClient) {
      updates.clientVote = selected;
      if (task.freelancerVote === selected) {
        updates.paymentMethod = selected;
        updates.status = TaskStatus.WAITING_PAYMENT_DETAILS;
      } else {
        updates.status = TaskStatus.PENDING;
      }
    } else {
      updates.freelancerVote = selected;
      if (task.clientVote === selected) {
        updates.paymentMethod = selected;
        updates.status = TaskStatus.WAITING_PAYMENT_DETAILS;
      } else {
        updates.status = TaskStatus.PENDING;
      }
    }

    try {
      await updateDoc(doc(db, 'threads', threadId, 'tasks', task.id), updates);
      if (updates.status === TaskStatus.WAITING_PAYMENT_DETAILS) {
        await logTimeline('payment_agreed', `Agreed on ${selected} for "${task.title}".`);
        toast.success(`Payment method locked: ${selected}`);
      } else {
        toast.success(`Voted for ${selected}. Waiting for counterpart vote to match.`);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `threads/${threadId}/tasks/${task.id}`);
    }
  };

  // Generate AI Contract
  const handleGenerateContract = async (task: MilestoneTask) => {
    if (!thread) return;
    setGeneratingContractFor(task.id);
    try {
      const res = await aiService.generateContract(
        {
          title: task.title,
          description: task.description,
          price: task.price,
          deadline: task.deadline,
          paymentMethod: task.paymentMethod || task.clientVote || task.freelancerVote,
        },
        thread.clientName || 'Client',
        thread.freelancerName || 'Freelancer'
      );
      setContractModal({ taskTitle: task.title, text: res.contractText });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Contract generation failed.');
    } finally {
      setGeneratingContractFor(null);
    }
  };

  // Status 2: Freelancer submits payment details
  const handleSubmitPaymentDetails = async (task: MilestoneTask) => {
    const details = (paymentInputs[task.id] || '').trim();
    if (!details) {
      toast.error('Enter your payout account details first.');
      return;
    }
    try {
      await updateDoc(doc(db, 'threads', threadId, 'tasks', task.id), {
        paymentDetails: details.slice(0, BLUEPRINT_LIMITS.paymentDetailsMax),
        status: TaskStatus.WAITING_CLIENT_CONFIRMATION,
        updatedAt: serverTimestamp(),
      });
      await logTimeline('payment_details_submitted', `Submitted ${task.paymentMethod} payout details for "${task.title}".`);
      await createUserNotification({
        recipientId: task.clientId,
        senderId: uid,
        type: 'payment',
        title: 'Payout details ready',
        body: `Send $${task.price} via ${task.paymentMethod} for "${task.title}".`,
        threadId,
      });
      toast.success('Payout details shared with client.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `threads/${threadId}/tasks/${task.id}`);
    }
  };

  // Status 3: Client confirms payment sent
  const handleClientConfirmSent = async (task: MilestoneTask) => {
    try {
      await updateDoc(doc(db, 'threads', threadId, 'tasks', task.id), {
        status: TaskStatus.WAITING_FREELANCER_CONFIRMATION,
        updatedAt: serverTimestamp(),
      });
      await logTimeline('payment_sent', `Client marked $${task.price} payment sent via ${task.paymentMethod} for "${task.title}".`);
      await createUserNotification({
        recipientId: task.freelancerId,
        senderId: uid,
        type: 'payment',
        title: 'Payment marked as sent',
        body: `Please verify you received $${task.price} via ${task.paymentMethod}.`,
        threadId,
      });
      toast.success('Payment marked as sent. Waiting for freelancer confirmation.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `threads/${threadId}/tasks/${task.id}`);
    }
  };

  // Status 4: Freelancer confirms receipt -> transaction + in_progress
  const handleFreelancerConfirmReceived = async (task: MilestoneTask) => {
    if (!thread) return;
    try {
      await updateDoc(doc(db, 'threads', threadId, 'tasks', task.id), {
        status: TaskStatus.IN_PROGRESS,
        updatedAt: serverTimestamp(),
      });

      await addDoc(collection(db, 'transactions'), {
        threadId,
        taskId: task.id,
        taskTitle: task.title,
        fromId: task.clientId,
        fromName: thread.clientName || 'Client',
        toId: task.freelancerId,
        toName: thread.freelancerName || 'Freelancer',
        amount: task.price,
        platformFee: 0,
        paymentMethod: task.paymentMethod || 'Manual',
        status: 'completed',
        createdAt: serverTimestamp(),
      });

      await logTimeline('payment_confirmed', `Freelancer confirmed receipt of $${task.price} ($0 fee). Work is now in progress.`);
      await createUserNotification({
        recipientId: task.clientId,
        senderId: uid,
        type: 'payment',
        title: 'Payment verified',
        body: `Freelancer confirmed receipt for "${task.title}". Work is in progress.`,
        threadId,
      });
      toast.success('Payment verified and recorded in Wallet.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `threads/${threadId}/tasks/${task.id}`);
    }
  };

  // Status 5: AI Check Delivery + Submit Delivery
  const handleCheckDeliveryWithAi = async () => {
    if (!deliveryTask || !/^https?:\/\/.+/i.test(deliveryUrl.trim())) {
      toast.error('Enter a valid delivery URL starting with http:// or https://');
      return;
    }
    setCheckingDelivery(true);
    try {
      const res = await aiService.checkWorkDelivery(
        {
          title: deliveryTask.title,
          description: deliveryTask.description,
          price: deliveryTask.price,
          deadline: deliveryTask.deadline,
        },
        deliveryUrl.trim(),
        deliveryNotes.trim()
      );
      setAiDeliveryResult(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delivery readiness check failed.');
    } finally {
      setCheckingDelivery(false);
    }
  };

  const handleSubmitDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliveryTask) return;
    if (!/^https?:\/\/.+/i.test(deliveryUrl.trim())) {
      toast.error('Delivery URL must start with http:// or https://');
      return;
    }
    setSubmittingDelivery(true);
    try {
      await updateDoc(doc(db, 'threads', threadId, 'tasks', deliveryTask.id), {
        deliveryUrl: deliveryUrl.trim().slice(0, 500),
        deliveryNotes: deliveryNotes.trim().slice(0, BLUEPRINT_LIMITS.deliveryNotesMax),
        status: TaskStatus.DELIVERED,
        updatedAt: serverTimestamp(),
      });
      await logTimeline('work_delivered', `Delivered work for "${deliveryTask.title}": ${deliveryUrl.trim()}`);
      await createUserNotification({
        recipientId: deliveryTask.clientId,
        senderId: uid,
        type: 'delivery',
        title: 'Work delivered for review',
        body: `${profile?.displayName} submitted delivery for "${deliveryTask.title}".`,
        threadId,
      });
      setDeliveryTask(null);
      setDeliveryUrl('');
      setDeliveryNotes('');
      setAiDeliveryResult(null);
      toast.success('Delivery submitted for client review.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `threads/${threadId}/tasks/${deliveryTask.id}`);
    } finally {
      setSubmittingDelivery(false);
    }
  };

  // Status 6: Client approves delivery -> completed
  const handleClientApproveDelivery = async (task: MilestoneTask) => {
    try {
      await updateDoc(doc(db, 'threads', threadId, 'tasks', task.id), {
        status: TaskStatus.COMPLETED,
        updatedAt: serverTimestamp(),
      });
      await logTimeline('task_completed', `Client approved delivery and completed "${task.title}".`);
      await createUserNotification({
        recipientId: task.freelancerId,
        senderId: uid,
        type: 'task',
        title: 'Milestone completed',
        body: `Client approved your delivery for "${task.title}".`,
        threadId,
      });
      toast.success('Milestone marked completed. You can now leave a star rating.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `threads/${threadId}/tasks/${task.id}`);
    }
  };

  // Open Dispute (auto-ban at 3 disputes)
  const handleConfirmDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeTask || !disputeReason.trim()) return;
    const { task, targetUid } = disputeTask;
    try {
      await updateDoc(doc(db, 'threads', threadId, 'tasks', task.id), {
        status: TaskStatus.DISPUTED,
        disputeReason: disputeReason.trim().slice(0, 1000),
        disputedBy: uid,
        updatedAt: serverTimestamp(),
      });

      const targetPubRef = doc(db, 'publicProfiles', targetUid);
      const targetPubSnap = await getDoc(targetPubRef);
      if (targetPubSnap.exists()) {
        const currentDisputes = Number(targetPubSnap.data().disputeCount || 0);
        const nextDisputes = currentDisputes + 1;
        await updateDoc(targetPubRef, {
          disputeCount: nextDisputes,
          banned: nextDisputes >= 3,
          updatedAt: serverTimestamp(),
        });
      }

      await logTimeline('disputed', `Opened dispute on "${task.title}": ${disputeReason.trim()}`);
      await createUserNotification({
        recipientId: targetUid,
        senderId: uid,
        type: 'system',
        title: 'Milestone disputed',
        body: `A dispute was opened on "${task.title}" and flagged for admin review.`,
        threadId,
      });

      setDisputeTask(null);
      setDisputeReason('');
      toast.warning('Milestone flagged for Admin dispute mediation.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `threads/${threadId}/tasks/${task.id}`);
    }
  };

  // Status 7: Mutual 1-5 Star Rating
  const handleSubmitRating = async (task: MilestoneTask) => {
    const stars = ratingStars[task.id] || 5;
    const comment = (ratingComments[task.id] || '').trim();
    const targetUid = isClient ? task.freelancerId : task.clientId;

    try {
      await addDoc(collection(db, 'ratings'), {
        threadId,
        taskId: task.id,
        fromId: uid,
        toId: targetUid,
        stars,
        comment: comment.slice(0, 500),
        createdAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'threads', threadId, 'tasks', task.id), {
        ...(isClient ? { clientRated: true } : { freelancerRated: true }),
        updatedAt: serverTimestamp(),
      });

      const pubRef = doc(db, 'publicProfiles', targetUid);
      const pubSnap = await getDoc(pubRef);
      if (pubSnap.exists()) {
        const oldRating = Number(pubSnap.data().rating || 0);
        const oldCount = Number(pubSnap.data().ratingCount || 0);
        const newCount = oldCount + 1;
        const newAvg = Number(((oldRating * oldCount + stars) / newCount).toFixed(2));
        await updateDoc(pubRef, {
          rating: newAvg,
          ratingCount: newCount,
          updatedAt: serverTimestamp(),
        });
      }

      await createUserNotification({
        recipientId: targetUid,
        senderId: uid,
        type: 'rating',
        title: `New ${stars}-star rating`,
        body: `${profile?.displayName} rated you ${stars}/5 on "${task.title}".`,
        threadId,
      });
      toast.success('Rating submitted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `ratings`);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      await deleteDoc(doc(db, 'threads', threadId, 'tasks', taskId));
      toast.success('Milestone deleted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `threads/${threadId}/tasks/${taskId}`);
    }
  };

  const handlePostProgressUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!progressNote.trim()) return;
    setPostingProgress(true);
    try {
      await logTimeline('progress_update', progressNote.trim());
      setProgressNote('');
      toast.success('Progress update logged to Proof-of-Work timeline.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `threads/${threadId}/timeline`);
    } finally {
      setPostingProgress(false);
    }
  };

  const sentimentDotClass =
    sentiment.status === 'conflict'
      ? 'bg-red-600'
      : sentiment.status === 'tense'
      ? 'bg-amber-500'
      : 'bg-emerald-600';

  if (!thread) {
    return (
      <AppShell title="Workspace">
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-sm text-slate-500">
          Loading workspace thread...
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title={thread.title}
      actions={
        <div className="flex items-center gap-2">
          {/* AI Sentiment Indicator */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setSentimentTooltipOpen((v) => !v)}
              onMouseEnter={() => setSentimentTooltipOpen(true)}
              onMouseLeave={() => setSentimentTooltipOpen(false)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <span className={`w-2 h-2 rounded-full ${sentimentDotClass}`} />
              <span>{sentiment.label}</span>
            </button>
            {sentimentTooltipOpen && (
              <div className="absolute right-0 mt-2 w-72 p-3.5 bg-slate-900 text-white rounded-xl text-xs shadow-lg z-40">
                <p className="font-semibold mb-1">AI Tone & De-escalation Monitor</p>
                <p className="text-slate-300 leading-relaxed">{sentiment.suggestion}</p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setProfileModalOpen(true)}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <UserIcon className="w-3.5 h-3.5" />
            {counterpartName}
          </button>
        </div>
      }
    >
      {/* Top Sub-bar: Back + Chat/Timeline Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-3">
          <Link
            to="/threads"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" />
            All Chats
          </Link>
          <span className="text-slate-300">/</span>
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                activeTab === 'chat' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Chat & Milestones
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('timeline')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                activeTab === 'timeline' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              Proof-of-Work Timeline ({timeline.length})
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => openTaskModalFromDraft()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-xl hover:bg-blue-800 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          New Milestone
        </button>
      </div>

      {activeTab === 'chat' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Real-Time Chat */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl flex flex-col h-[70vh] min-h-[520px]">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                className="flex items-center gap-2.5 text-left hover:opacity-80"
              >
                <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                  {counterpartProfile?.photoURL ? (
                    <img
                      src={counterpartProfile.photoURL}
                      alt={counterpartName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-xs font-semibold text-slate-700">
                      {counterpartName.charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{counterpartName}</p>
                  <p className="text-[11px] text-slate-500 capitalize">
                    {isClient ? 'Freelancer' : 'Client'} · Click to inspect profile
                  </p>
                </div>
              </button>
              <span className="text-[11px] text-slate-500">
                Type <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">@flow ai</code> to draft tasks
              </span>
            </div>

            {/* AI Task Suggestion Banner */}
            {aiSuggestion && (
              <div className="mx-4 mt-3 p-3.5 rounded-xl bg-blue-50 border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-900">
                    <Sparkles className="w-3.5 h-3.5 text-blue-700" />
                    AI Task Suggestion Detected
                  </div>
                  <p className="text-xs text-blue-800 mt-0.5 truncate">
                    {aiSuggestion.title} · <span className="font-mono">${aiSuggestion.price || 0}</span> · Due{' '}
                    {aiSuggestion.deadline || 'TBD'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openTaskModalFromDraft(aiSuggestion)}
                    className="px-3 py-1.5 text-xs font-semibold bg-blue-700 text-white rounded-lg hover:bg-blue-800 whitespace-nowrap"
                  >
                    Create Milestone
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiSuggestion(null)}
                    className="p-1 text-blue-700 hover:text-blue-900"
                    aria-label="Dismiss suggestion"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Messages Feed */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {messages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-center text-xs text-slate-500">
                  No messages yet. Say hello or type <span className="font-mono mx-1">@flow ai</span> to create a milestone from chat.
                </div>
              ) : (
                messages.map((m) => {
                  const isMine = m.senderId === uid;
                  const isAi = m.senderRole === 'ai';
                  const seenByOther = isMine && Array.isArray(m.seenBy) && m.seenBy.includes(counterpartId);

                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 mb-1">
                        <span className="font-medium text-slate-700">
                          {isAi ? 'Flow AI Assistant' : m.senderName}
                        </span>
                        <span className="font-mono">{formatTimestamp(m.createdAt)}</span>
                        {m.edited && <span className="italic text-slate-400">(edited)</span>}
                      </div>

                      {editingMsgId === m.id ? (
                        <div className="flex items-center gap-2 max-w-md w-full">
                          <input
                            type="text"
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            className="flex-1 px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveEditMessage(m.id)}
                            className="px-2.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingMsgId(null)}
                            className="px-2 py-1.5 text-xs text-slate-500"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="group flex items-end gap-2 max-w-[85%]">
                          {isMine && (
                            <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-opacity">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsgId(m.id);
                                  setEditingText(m.text);
                                }}
                                className="p-1 text-slate-400 hover:text-slate-700"
                                title="Edit message"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteMessage(m.id)}
                                className="p-1 text-slate-400 hover:text-red-600"
                                title="Delete message"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}

                          <div
                            className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap break-words ${
                              isAi
                                ? 'bg-blue-50 border border-blue-200 text-slate-900'
                                : isMine
                                ? 'bg-slate-900 text-white'
                                : 'bg-slate-100 text-slate-900'
                            }`}
                          >
                            {m.text}
                          </div>
                        </div>
                      )}

                      {isMine && (
                        <span className="mt-1 inline-flex items-center gap-1 text-[10px] text-slate-400">
                          {seenByOther ? (
                            <>
                              <CheckCheck className="w-3 h-3 text-blue-600" /> Seen
                            </>
                          ) : (
                            <>
                              <Check className="w-3 h-3" /> Sent
                            </>
                          )}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Composer */}
            <form onSubmit={handleSendMessage} className="p-3.5 border-t border-slate-200 flex gap-2">
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.messageMax}
                value={msgText}
                onChange={(e) => setMsgText(e.target.value)}
                placeholder="Write a message or @flow ai create milestone..."
                className="flex-1 px-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
              />
              <button
                type="submit"
                disabled={sendingMsg || !msgText.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold bg-blue-700 text-white rounded-xl hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                Send
              </button>
            </form>
          </div>

          {/* Right: Milestones & 8-Stage State Machine */}
          <div className="lg:col-span-5 space-y-4">
            {/* Status Filter Bar */}
            <div className="bg-white border border-slate-200 rounded-2xl p-3">
              <div className="flex items-center justify-between mb-2 px-1">
                <h2 className="text-xs font-semibold text-slate-900">
                  Milestones ({filteredTasks.length})
                </h2>
              </div>
              <div className="flex flex-wrap gap-1">
                {STATUS_FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStatusFilter(opt.value)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-lg transition-colors whitespace-nowrap ${
                      statusFilter === opt.value
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredTasks.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
                No milestones match this filter. Create a milestone to lock payment terms, AI contracts, and delivery checks.
              </div>
            ) : (
              filteredTasks.map((task) => {
                const isTaskClient = task.clientId === uid;
                const isTaskFreelancer = task.freelancerId === uid;
                const myVote = isTaskClient ? task.clientVote : task.freelancerVote;
                const otherVote = isTaskClient ? task.freelancerVote : task.clientVote;
                const alreadyRated = isTaskClient ? task.clientRated : task.freelancerRated;

                return (
                  <div
                    key={task.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                          <span className="font-semibold text-blue-700">
                            {TASK_STATUS_LABELS[task.status]}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums font-semibold text-slate-900">
                            ${task.price.toLocaleString()}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">Due {task.deadline}</span>
                        </div>
                        <h3 className="text-base font-semibold text-slate-900">{task.title}</h3>
                      </div>

                      {task.status === TaskStatus.PENDING && task.createdBy === uid && (
                        <button
                          type="button"
                          onClick={() => handleDeleteTask(task.id)}
                          className="p-1 text-slate-400 hover:text-red-600"
                          title="Delete pending milestone"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">{task.description}</p>

                    {/* Status 1: Pending Payment Method Vote + AI Contract */}
                    {task.status === TaskStatus.PENDING && (
                      <div className="pt-3 border-t border-slate-100 space-y-3">
                        <div className="text-xs text-slate-600 space-y-1">
                          <p className="font-medium text-slate-800">1. Agree on Payment Method ($0 Fee)</p>
                          <p>
                            Your vote: <span className="font-semibold text-slate-900">{myVote || 'Not voted'}</span> ·
                            Counterpart: <span className="font-semibold text-slate-900">{otherVote || 'Pending'}</span>
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <select
                            value={voteSelection[task.id] || myVote || PAYMENT_METHODS[0]}
                            onChange={(e) =>
                              setVoteSelection((prev) => ({ ...prev, [task.id]: e.target.value }))
                            }
                            className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                          >
                            {PAYMENT_METHODS.map((pm) => (
                              <option key={pm} value={pm}>
                                {pm}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => handleVotePaymentMethod(task)}
                            className="px-3.5 py-2 text-xs font-semibold bg-slate-900 text-white rounded-xl hover:bg-slate-800 whitespace-nowrap"
                          >
                            Submit Vote
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={generatingContractFor === task.id}
                          onClick={() => handleGenerateContract(task)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 text-slate-800 rounded-xl hover:bg-slate-50"
                        >
                          {generatingContractFor === task.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <FileText className="w-3.5 h-3.5 text-blue-700" />
                          )}
                          Generate AI Contract
                        </button>
                      </div>
                    )}

                    {/* Status 2: Waiting Payment Details */}
                    {task.status === TaskStatus.WAITING_PAYMENT_DETAILS && (
                      <div className="pt-3 border-t border-slate-100 space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-600">
                            Agreed Method: <strong className="text-slate-900">{task.paymentMethod}</strong>
                          </span>
                          <button
                            type="button"
                            disabled={generatingContractFor === task.id}
                            onClick={() => handleGenerateContract(task)}
                            className="inline-flex items-center gap-1 text-blue-700 font-medium hover:underline"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            AI Contract
                          </button>
                        </div>

                        {isTaskFreelancer ? (
                          <div className="space-y-2">
                            <input
                              type="text"
                              value={paymentInputs[task.id] || ''}
                              onChange={(e) =>
                                setPaymentInputs((prev) => ({ ...prev, [task.id]: e.target.value }))
                              }
                              placeholder={`Enter your ${task.paymentMethod} account / phone / email / IBAN`}
                              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                            />
                            <button
                              type="button"
                              onClick={() => handleSubmitPaymentDetails(task)}
                              className="w-full px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-xl hover:bg-blue-800"
                            >
                              Submit Payout Details
                            </button>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-500">
                            Waiting for freelancer to provide their {task.paymentMethod} account details.
                          </p>
                        )}
                      </div>
                    )}

                    {/* Status 3: Waiting Client Confirmation */}
                    {task.status === TaskStatus.WAITING_CLIENT_CONFIRMATION && (
                      <div className="pt-3 border-t border-slate-100 space-y-3">
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                          <p className="text-slate-500">Send ${task.price} via {task.paymentMethod} to:</p>
                          <p className="font-mono font-semibold text-slate-900 mt-1 break-all">
                            {task.paymentDetails}
                          </p>
                        </div>
                        {isTaskClient ? (
                          <button
                            type="button"
                            onClick={() => handleClientConfirmSent(task)}
                            className="w-full px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-xl hover:bg-blue-800"
                          >
                            Confirm Payment Sent
                          </button>
                        ) : (
                          <p className="text-xs text-slate-500">
                            Waiting for client to send payment externally and confirm.
                          </p>
                        )}
                      </div>
                    )}

                    {/* Status 4: Waiting Freelancer Confirmation */}
                    {task.status === TaskStatus.WAITING_FREELANCER_CONFIRMATION && (
                      <div className="pt-3 border-t border-slate-100 space-y-2">
                        {isTaskFreelancer ? (
                          <>
                            <p className="text-xs text-slate-600">
                              Client marked ${task.price} sent via {task.paymentMethod}. Verify funds arrived before starting work.
                            </p>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => handleFreelancerConfirmReceived(task)}
                                className="flex-1 px-3 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-xl hover:bg-emerald-800"
                              >
                                Confirm Receipt
                              </button>
                              <button
                                type="button"
                                onClick={() => setDisputeTask({ task, targetUid: task.clientId })}
                                className="px-3 py-2 text-xs font-semibold border border-red-200 text-red-700 rounded-xl hover:bg-red-50"
                              >
                                Not Received
                              </button>
                            </div>
                          </>
                        ) : (
                          <p className="text-xs text-slate-500">
                            Waiting for freelancer to confirm receipt of your ${task.price} transfer.
                          </p>
                        )}
                      </div>
                    )}

                    {/* Status 5: In Progress */}
                    {task.status === TaskStatus.IN_PROGRESS && (
                      <div className="pt-3 border-t border-slate-100 space-y-2">
                        {isTaskFreelancer ? (
                          <button
                            type="button"
                            onClick={() => {
                              setDeliveryTask(task);
                              setDeliveryUrl('');
                              setDeliveryNotes('');
                              setAiDeliveryResult(null);
                            }}
                            className="w-full px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-xl hover:bg-blue-800"
                          >
                            Deliver Work
                          </button>
                        ) : (
                          <p className="text-xs text-slate-500">
                            Payment verified. Freelancer is actively working on this milestone.
                          </p>
                        )}
                      </div>
                    )}

                    {/* Status 6: Delivered */}
                    {task.status === TaskStatus.DELIVERED && (
                      <div className="pt-3 border-t border-slate-100 space-y-3">
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                          <a
                            href={task.deliveryUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 font-semibold text-blue-700 hover:underline break-all"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            {task.deliveryUrl}
                          </a>
                          {task.deliveryNotes && (
                            <p className="text-slate-600 leading-relaxed">{task.deliveryNotes}</p>
                          )}
                        </div>

                        {isTaskClient ? (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleClientApproveDelivery(task)}
                              className="flex-1 px-3 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-xl hover:bg-emerald-800"
                            >
                              Approve & Complete
                            </button>
                            <button
                              type="button"
                              onClick={() => setDisputeTask({ task, targetUid: task.freelancerId })}
                              className="px-3 py-2 text-xs font-semibold border border-red-200 text-red-700 rounded-xl hover:bg-red-50"
                            >
                              Report Issue
                            </button>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-500">
                            Delivery submitted. Waiting for client approval.
                          </p>
                        )}
                      </div>
                    )}

                    {/* Status 7: Completed + Mutual Star Rating */}
                    {task.status === TaskStatus.COMPLETED && (
                      <div className="pt-3 border-t border-slate-100 space-y-3">
                        {task.deliveryUrl && (
                          <a
                            href={task.deliveryUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline break-all"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            Delivered artifact
                          </a>
                        )}

                        {alreadyRated ? (
                          <p className="text-xs font-medium text-emerald-700">
                            You rated this milestone. Thank you!
                          </p>
                        ) : (
                          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                            <p className="text-xs font-semibold text-slate-800">
                              Rate {counterpartName} (1–5 stars)
                            </p>
                            <div className="flex items-center gap-1">
                              {[1, 2, 3, 4, 5].map((s) => {
                                const active = (ratingStars[task.id] || 5) >= s;
                                return (
                                  <button
                                    key={s}
                                    type="button"
                                    onClick={() =>
                                      setRatingStars((prev) => ({ ...prev, [task.id]: s }))
                                    }
                                    className="p-0.5"
                                  >
                                    <Star
                                      className={`w-5 h-5 ${
                                        active ? 'text-amber-500 fill-amber-500' : 'text-slate-300'
                                      }`}
                                    />
                                  </button>
                                );
                              })}
                            </div>
                            <input
                              type="text"
                              value={ratingComments[task.id] || ''}
                              onChange={(e) =>
                                setRatingComments((prev) => ({ ...prev, [task.id]: e.target.value }))
                              }
                              placeholder="Optional short review..."
                              className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                            />
                            <button
                              type="button"
                              onClick={() => handleSubmitRating(task)}
                              className="px-3.5 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800"
                            >
                              Submit Rating
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Status 8: Disputed */}
                    {task.status === TaskStatus.DISPUTED && (
                      <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 space-y-1">
                        <div className="flex items-center gap-1.5 font-semibold">
                          <ShieldAlert className="w-4 h-4 text-red-600" />
                          Dispute Flagged for Admin Review
                        </div>
                        {task.disputeReason && <p>{task.disputeReason}</p>}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        /* Proof-of-Work Timeline Tab */
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
          <form onSubmit={handlePostProgressUpdate} className="flex flex-col sm:flex-row gap-2 pb-5 border-b border-slate-200">
            <input
              type="text"
              value={progressNote}
              onChange={(e) => setProgressNote(e.target.value)}
              placeholder="Log a Proof-of-Work progress update for the project ledger..."
              className="flex-1 px-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              disabled={postingProgress || !progressNote.trim()}
              className="px-4 py-2.5 text-xs font-semibold bg-slate-900 text-white rounded-xl hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
            >
              {postingProgress ? 'Logging...' : 'Log Progress Update'}
            </button>
          </form>

          {timeline.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">No timeline events recorded yet.</p>
          ) : (
            <div className="space-y-4">
              {timeline.map((ev) => (
                <div key={ev.id} className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100 last:border-0">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{ev.summary}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {ev.actorName} · {ev.type.replace(/_/g, ' ')}
                    </p>
                  </div>
                  <span className="font-mono text-xs text-slate-400 shrink-0">
                    {formatTimestamp(ev.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create Milestone Modal */}
      {taskModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h2 className="font-display text-lg font-semibold text-slate-900">New Milestone</h2>
              <button type="button" onClick={() => setTaskModalOpen(false)} className="text-slate-400 hover:text-slate-900">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateTask} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="e.g., Landing page Figma & React build"
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Price (USD) *</label>
                  <input
                    type="number"
                    min={0}
                    max={1000000}
                    required
                    value={taskPrice}
                    onChange={(e) => setTaskPrice(e.target.value)}
                    placeholder="500"
                    className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Deadline *</label>
                  <input
                    type="date"
                    required
                    value={taskDeadline}
                    onChange={(e) => setTaskDeadline(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Deliverables & Acceptance Criteria *</label>
                <textarea
                  rows={3}
                  required
                  value={taskDescription}
                  onChange={(e) => setTaskDescription(e.target.value)}
                  placeholder="Define clear deliverables..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setTaskModalOpen(false)} className="px-4 py-2 text-xs font-medium text-slate-600">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingTask}
                  className="px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-xl hover:bg-blue-800 disabled:opacity-50"
                >
                  {creatingTask ? 'Saving...' : 'Create Milestone'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AI Contract Modal */}
      {contractModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <p className="text-xs text-slate-500">AI Freelance Agreement</p>
                <h2 className="font-display text-lg font-semibold text-slate-900">{contractModal.taskTitle}</h2>
              </div>
              <button type="button" onClick={() => setContractModal(null)} className="text-slate-400 hover:text-slate-900">
                <X className="w-5 h-5" />
              </button>
            </div>
            <pre className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 whitespace-pre-wrap font-sans max-h-96 overflow-y-auto leading-relaxed">
              {contractModal.text}
            </pre>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(contractModal.text);
                  toast.success('Agreement copied to clipboard.');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-slate-200 text-slate-800 rounded-xl hover:bg-slate-50"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy to Clipboard
              </button>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([contractModal.text], { type: 'text/plain;charset=utf-8' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${contractModal.taskTitle.toLowerCase().replace(/\s+/g, '-')}-agreement.txt`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-xl hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                Download .txt
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Deliver Work + AI Readiness Modal */}
      {deliveryTask && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <p className="text-xs text-slate-500">Deliver Milestone</p>
                <h2 className="font-display text-lg font-semibold text-slate-900">{deliveryTask.title}</h2>
              </div>
              <button type="button" onClick={() => setDeliveryTask(null)} className="text-slate-400 hover:text-slate-900">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitDelivery} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Delivery URL (http:// or https://) *
                </label>
                <input
                  type="url"
                  required
                  value={deliveryUrl}
                  onChange={(e) => setDeliveryUrl(e.target.value)}
                  placeholder="https://github.com/org/repo or https://figma.com/file/..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Delivery Notes
                </label>
                <textarea
                  rows={3}
                  value={deliveryNotes}
                  onChange={(e) => setDeliveryNotes(e.target.value)}
                  placeholder="Summarize completed deliverables, test credentials, or walkthrough notes..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>

              <button
                type="button"
                disabled={checkingDelivery}
                onClick={handleCheckDeliveryWithAi}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold border border-slate-200 bg-slate-50 text-slate-900 rounded-xl hover:bg-slate-100"
              >
                {checkingDelivery ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-blue-700" />}
                Check with AI (Readiness Score)
              </button>

              {aiDeliveryResult && (
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className={aiDeliveryResult.approved ? 'text-emerald-700' : 'text-amber-700'}>
                      {aiDeliveryResult.approved ? 'Ready for Submission' : 'Needs Improvement (< 70)'}
                    </span>
                    <span className="font-mono tabular-nums text-slate-900">
                      {aiDeliveryResult.readinessScore} / 100
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${aiDeliveryResult.approved ? 'bg-emerald-600' : 'bg-amber-500'}`}
                      style={{ width: `${aiDeliveryResult.readinessScore}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-700">{aiDeliveryResult.summary}</p>
                  {aiDeliveryResult.suggestions.length > 0 && (
                    <ul className="list-disc pl-4 text-xs text-slate-600 space-y-1">
                      {aiDeliveryResult.suggestions.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(
                        `${aiDeliveryResult.summary}\n${aiDeliveryResult.suggestions.join('\n')}`
                      );
                      toast.success('AI feedback copied.');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                  >
                    <Copy className="w-3 h-3" /> Copy Feedback
                  </button>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setDeliveryTask(null)} className="px-4 py-2 text-xs font-medium text-slate-600">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingDelivery}
                  className="px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-xl hover:bg-blue-800 disabled:opacity-50"
                >
                  {submittingDelivery ? 'Submitting...' : 'Submit Delivery'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dispute Modal */}
      {disputeTask && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6">
            <div className="flex items-center gap-2 text-red-600 mb-2">
              <AlertTriangle className="w-5 h-5" />
              <h2 className="font-display text-lg font-semibold text-slate-900">Open Milestone Dispute</h2>
            </div>
            <p className="text-xs text-slate-600 mb-4">
              Disputed milestones are sent directly to the FlowThread Admin mediation queue. Accounts reaching 3 disputes are automatically suspended.
            </p>
            <form onSubmit={handleConfirmDispute} className="space-y-3">
              <textarea
                rows={3}
                required
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder="Explain the missing payment or deliverable issue clearly..."
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setDisputeTask(null)} className="px-4 py-2 text-xs font-medium text-slate-600">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 text-xs font-semibold bg-red-600 text-white rounded-xl hover:bg-red-700">
                  Submit Dispute
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Participant Profile Modal */}
      {profileModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h2 className="font-display text-lg font-semibold text-slate-900">Participant Profile</h2>
              <button type="button" onClick={() => setProfileModalOpen(false)} className="text-slate-400 hover:text-slate-900">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center">
                  {counterpartProfile?.photoURL ? (
                    <img
                      src={counterpartProfile.photoURL}
                      alt={counterpartName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-base font-semibold text-slate-700">
                      {counterpartName.charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <div>
                  <p className="text-base font-semibold text-slate-900">
                    {counterpartProfile?.displayName || counterpartName}
                  </p>
                  <p className="text-xs text-slate-500 capitalize">
                    {counterpartProfile?.role || (isClient ? 'Freelancer' : 'Client')}
                    {counterpartProfile?.location ? ` · ${counterpartProfile.location}` : ''}
                  </p>
                </div>
              </div>

              {counterpartProfile && (
                <>
                  <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-700">
                    <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                    <span>
                      {counterpartProfile.ratingCount > 0
                        ? `${counterpartProfile.rating.toFixed(1)} (${counterpartProfile.ratingCount} reviews)`
                        : 'No ratings yet'}
                    </span>
                  </div>
                  {counterpartProfile.bio && (
                    <p className="text-xs text-slate-600 leading-relaxed">{counterpartProfile.bio}</p>
                  )}
                  {counterpartProfile.skills && counterpartProfile.skills.length > 0 && (
                    <p className="text-xs text-slate-700">
                      <span className="font-semibold">Skills:</span> {counterpartProfile.skills.join(' · ')}
                    </p>
                  )}
                  {counterpartProfile.portfolioUrl && (
                    <a
                      href={counterpartProfile.portfolioUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      View Portfolio
                    </a>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
