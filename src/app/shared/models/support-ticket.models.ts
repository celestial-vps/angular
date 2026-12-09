export type SupportTicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';

export interface SupportTicket {
  id: string;
  requesterId: string;
  requesterName?: string;
  subject: string;
  status: SupportTicketStatus;
  articleId?: string | null;
  articleTitle?: string | null;
  createdAt: string;
  updatedAt: string;
  latestMessage?: string | null;
}

export interface SupportTicketMessage {
  id: string;
  ticketId: string;
  authorId: string;
  authorName?: string;
  message: string;
  createdAt: string;
}
