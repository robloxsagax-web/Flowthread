export interface GeneratedProjectDetails {
  title: string;
  description: string;
  suggestedBudget: number;
  suggestedDeadlineDays: number;
  category: string;
}

export interface FreelancerRecommendation {
  uid: string;
  displayName: string;
  matchScore: number;
  reason: string;
}

export interface MatchProjectResult {
  matchScore: number;
  explanation: string;
}

export interface ChatCommandResult {
  hasTaskIntent: boolean;
  needsMoreInfo: boolean;
  reply: string;
  taskDraft?: {
    title: string;
    description: string;
    price: number;
    deadline: string;
  };
}

export interface ChatSentimentResult {
  status: 'calm' | 'tense' | 'conflict';
  label: string;
  suggestion: string;
}

export interface DeliveryCheckResult {
  readinessScore: number;
  approved: boolean;
  summary: string;
  suggestions: string[];
}

export interface DisputeResolutionResult {
  conflictSummary: string;
  reasoning: string;
  recommendation: 'pay_freelancer' | 'refund_client' | 'split_or_revise';
  recommendationLabel: string;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const aiService = {
  generateProjectDetails: (brief: string, category?: string) =>
    postJson<GeneratedProjectDetails>('/api/ai/project-details', { brief, category }),

  recommendFreelancers: (
    project: { title: string; description: string; category: string; budget: number },
    freelancers: Array<{
      uid: string;
      displayName: string;
      skills?: string[];
      bio?: string;
      rating?: number;
      ratingCount?: number;
      location?: string;
    }>
  ) => postJson<{ recommendations: FreelancerRecommendation[] }>('/api/ai/recommend-freelancers', { project, freelancers }),

  matchProject: (
    project: { title: string; description: string; category: string; budget: number },
    freelancer: { skills?: string[]; bio?: string; location?: string; rating?: number }
  ) => postJson<MatchProjectResult>('/api/ai/match-project', { project, freelancer }),

  chatCommand: (
    message: string,
    recentMessages: Array<{ senderName: string; text: string }>,
    mode: 'detect' | 'command'
  ) => postJson<ChatCommandResult>('/api/ai/chat-command', { message, recentMessages, mode }),

  analyzeChatSentiment: (
    messages: Array<{ senderRole: string; senderName: string; text: string }>
  ) => postJson<ChatSentimentResult>('/api/ai/chat-sentiment', { messages }),

  generateContract: (
    task: { title: string; description: string; price: number; deadline: string; paymentMethod?: string },
    clientName: string,
    freelancerName: string
  ) => postJson<{ contractText: string }>('/api/ai/generate-contract', { task, clientName, freelancerName }),

  checkWorkDelivery: (
    task: { title: string; description: string; price: number; deadline: string },
    deliveryUrl: string,
    deliveryNotes: string
  ) => postJson<DeliveryCheckResult>('/api/ai/check-delivery', { task, deliveryUrl, deliveryNotes }),

  suggestDisputeResolution: (
    task: {
      title: string;
      description: string;
      price: number;
      deadline: string;
      status: string;
      paymentMethod?: string;
      deliveryUrl?: string;
      deliveryNotes?: string;
    },
    messages: Array<{ senderRole: string; senderName: string; text: string }>
  ) => postJson<DisputeResolutionResult>('/api/ai/dispute-resolution', { task, messages }),
};
