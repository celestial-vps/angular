export type SupportKnowledgeStatus = 'draft' | 'published';

export interface SupportKnowledgeArticle {
  id: string;
  title: string;
  summary: string;
  content: string;
  category: string;
  tags: string[];
  status: SupportKnowledgeStatus;
  authorId: string | null;
  authorName?: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SupportKnowledgePage {
  data: SupportKnowledgeArticle[];
  pagination: { page: number; limit: number; total: number };
}
