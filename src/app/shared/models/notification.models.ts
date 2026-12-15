export type NotificationCategory = 'order' | 'approval' | 'stock' | 'payment' | 'accounting' | 'operations' | 'support';

export interface UserNotification {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  data: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationPage {
  data: UserNotification[];
  unreadCount: number;
  pagination: { page: number; limit: number; total: number };
}
