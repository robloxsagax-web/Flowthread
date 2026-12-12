export const ADMIN_EMAIL = 'mahjabeenismail5@gmail.com';

export enum UserRole {
  CLIENT = 'client',
  FREELANCER = 'freelancer',
  ADMIN = 'admin',
}

export enum TaskStatus {
  PENDING = 'pending',
  WAITING_PAYMENT_DETAILS = 'waiting_payment_details',
  WAITING_CLIENT_CONFIRMATION = 'waiting_client_confirmation',
  WAITING_FREELANCER_CONFIRMATION = 'waiting_freelancer_confirmation',
  IN_PROGRESS = 'in_progress',
  DELIVERED = 'delivered',
  COMPLETED = 'completed',
  DISPUTED = 'disputed',
}

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  [TaskStatus.PENDING]: 'Pending Payment Vote',
  [TaskStatus.WAITING_PAYMENT_DETAILS]: 'Awaiting Payout Details',
  [TaskStatus.WAITING_CLIENT_CONFIRMATION]: 'Awaiting Client Payment',
  [TaskStatus.WAITING_FREELANCER_CONFIRMATION]: 'Confirming Receipt',
  [TaskStatus.IN_PROGRESS]: 'In Progress',
  [TaskStatus.DELIVERED]: 'Delivered for Review',
  [TaskStatus.COMPLETED]: 'Completed',
  [TaskStatus.DISPUTED]: 'Disputed',
};

export const PAYMENT_METHODS = [
  'Google Pay',
  'Apple Pay',
  'Stripe',
  'PayPal',
  'Cash App',
  'Venmo',
  'JazzCash',
  'Easypaisa',
  'NayaPay',
  'SadaPay',
  'Credit Card',
  'Other',
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PROJECT_CATEGORIES = [
  'Web Development',
  'Mobile Apps',
  'UI/UX Design',
  'Graphic Design',
  'Content Writing',
  'SEO & Marketing',
  'Video Editing',
  'AI & Automation',
  'Data Analytics',
  'Other',
] as const;

export const CURATED_SKILLS = [
  'Web Development',
  'React & TypeScript',
  'Next.js',
  'Node.js & Express',
  'Python & FastAPI',
  'Mobile App Development',
  'Flutter & Dart',
  'UI/UX Design',
  'Figma Prototyping',
  'Design Systems',
  'Graphic Design',
  'Brand Identity',
  'Motion Graphics',
  'Video Editing',
  '3D Modeling',
  'Copywriting',
  'Technical Writing',
  'Content Strategy',
  'SEO Optimization',
  'Performance Marketing',
  'Social Media Management',
  'AI & Prompt Engineering',
  'LLM Integration',
  'Workflow Automation',
  'Data Analytics',
  'SQL & Databases',
  'Cloud Architecture',
  'DevOps & CI/CD',
  'QA & Test Automation',
  'E-Commerce (Shopify)',
  'WordPress & Webflow',
  'Product Management',
] as const;

export const BLUEPRINT_LIMITS = {
  displayNameMax: 100,
  locationMax: 120,
  bioMax: 1000,
  portfolioUrlMax: 500,
  skillsMaxCount: 10,
  photoMaxBytes: 1048576,
  postTitleMax: 160,
  postDescriptionMax: 3000,
  messageMax: 4000,
  taskTitleMax: 160,
  taskDescriptionMax: 2000,
  paymentDetailsMax: 500,
  deliveryNotesMax: 2000,
  feedbackTitleMax: 140,
  feedbackDescriptionMax: 2000,
  idPattern: /^[a-zA-Z0-9_\-]+$/,
} as const;

export interface UserProfile {
  uid: string;
  email: string;
  role?: 'client' | 'freelancer' | 'admin';
  displayName: string;
  photoURL?: string;
  location?: string;
  bio?: string;
  portfolioUrl?: string;
  skills?: string[];
  onboardingComplete?: boolean;
  rating: number;
  ratingCount: number;
  disputeCount: number;
  banned: boolean;
  notificationsEnabled: boolean;
  emailNotifications: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublicProfile {
  uid: string;
  role?: 'client' | 'freelancer' | 'admin';
  displayName: string;
  photoURL?: string;
  location?: string;
  bio?: string;
  portfolioUrl?: string;
  skills?: string[];
  rating: number;
  ratingCount: number;
  disputeCount: number;
  banned: boolean;
  updatedAt?: unknown;
}

export interface WorkPost {
  id: string;
  clientId: string;
  clientName: string;
  clientPhoto?: string;
  title: string;
  category: string;
  budget: number;
  deadline: string;
  description: string;
  status: 'open' | 'linked' | 'closed';
  linkedThreadId?: string;
  acceptedByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Thread {
  id: string;
  title: string;
  clientId: string;
  clientName?: string;
  clientPhoto?: string;
  freelancerId: string;
  freelancerName?: string;
  freelancerPhoto?: string;
  participantIds: string[];
  workPostId?: string;
  lastMessage?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'client' | 'freelancer' | 'ai' | 'system';
  text: string;
  seenBy: string[];
  edited?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MilestoneTask {
  id: string;
  threadId: string;
  clientId: string;
  freelancerId: string;
  createdBy: string;
  title: string;
  description: string;
  price: number;
  deadline: string;
  status: TaskStatus;
  clientVote?: string;
  freelancerVote?: string;
  paymentMethod?: string;
  paymentDetails?: string;
  deliveryUrl?: string;
  deliveryNotes?: string;
  clientRated?: boolean;
  freelancerRated?: boolean;
  disputeReason?: string;
  disputedBy?: string;
  disputeResolution?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TimelineEvent {
  id: string;
  threadId: string;
  actorId: string;
  actorName: string;
  type:
    | 'thread_created'
    | 'message'
    | 'task_created'
    | 'payment_agreed'
    | 'payment_details_submitted'
    | 'payment_sent'
    | 'payment_confirmed'
    | 'work_delivered'
    | 'task_completed'
    | 'progress_update'
    | 'disputed'
    | 'dispute_resolved';
  summary: string;
  createdAt?: unknown;
}

export interface AppNotification {
  id: string;
  recipientId: string;
  senderId: string;
  type: 'message' | 'task' | 'delivery' | 'payment' | 'rating' | 'system';
  title: string;
  body: string;
  threadId?: string;
  read: boolean;
  createdAt?: unknown;
}

export interface TransactionRecord {
  id: string;
  threadId: string;
  taskId: string;
  taskTitle: string;
  fromId: string;
  fromName?: string;
  toId: string;
  toName?: string;
  amount: number;
  platformFee: number;
  paymentMethod: string;
  status: 'completed';
  createdAt?: unknown;
}

export interface FeedbackRecord {
  id: string;
  userId: string;
  userName?: string;
  rating: number;
  title?: string;
  description?: string;
  createdAt?: unknown;
}
