export type SupportTicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';

export interface SupportTicket {
  id: string;
  requesterId: string;
  requesterName?: string;
  assignedTo?: string | null;
  assigneeName?: string | null;
  subject: string;
  status: SupportTicketStatus;
  articleId?: string | null;
  articleTitle?: string | null;
  createdAt: string;
  updatedAt: string;
  responseDueAt?: string | null;
  latestMessage?: string | null;
}

export interface SupportTicketMessage {
  id: string;
  ticketId: string;
  authorId: string;
  authorName?: string;
  message: string;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  attachmentMime?: string | null;
  attachmentSize?: number | null;
  createdAt: string;
}

export interface SupportTicketAgent { id: string; name: string; email: string; }
export interface SupportTicketRequester { id: string; name: string; }
export interface SupportTicketEvent {
  id: string; ticketId: string; actorId: string | null; actorName: string | null;
  eventType: string; details: Record<string, unknown>; createdAt: string;
}
