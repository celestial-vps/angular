import { Injectable } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import { Observable, Subject } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { SupportTicketMessage } from '../../shared/models/support-ticket.models';
import { UserNotification } from '../../shared/models/notification.models';

interface SocketAcknowledgement<T> { data?: T; error?: string; readAt?: string | null; }

@Injectable({ providedIn: 'root' })
export class SupportTicketSocketService {
  private socket: Socket | null = null;
  private activeTicketId: string | null = null;
  private joinedTicketId: string | null = null;
  private readonly joiningTickets = new Map<string, Promise<void>>();
  private readonly messagesSubject = new Subject<SupportTicketMessage>();
  private readonly errorsSubject = new Subject<string>();
  private readonly notificationsSubject = new Subject<UserNotification>();
  private readonly typingSubject = new Subject<{ ticketId: string; userId: string; userName: string }>();
  private readonly readSubject = new Subject<{ ticketId: string; userId: string; readAt: string }>();
  private readonly readStateSubject = new Subject<{ ticketId: string; readAt: string | null }>();
  private readonly eventSubject = new Subject<{ ticketId: string; event: string; data: unknown }>();
  readonly messages$ = this.messagesSubject.asObservable();
  readonly errors$ = this.errorsSubject.asObservable();
  readonly notifications$ = this.notificationsSubject.asObservable();
  readonly typing$ = this.typingSubject.asObservable();
  readonly reads$ = this.readSubject.asObservable();
  readonly readState$ = this.readStateSubject.asObservable();
  readonly ticketEvents$ = this.eventSubject.asObservable();

  constructor(private readonly auth: AuthService) {}

  connect(): void {
    if (!this.socket) {
      this.socket = io({
        autoConnect: false,
        auth: (callback) => callback({ accessToken: this.auth.accessToken() }),
      });
      this.socket.on('connect', () => {
        this.joinedTicketId = null;
        if (this.activeTicketId) void this.ensureJoined(this.activeTicketId).catch((error: unknown) => this.errorsSubject.next(this.errorText(error)));
      });
      this.socket.on('connect_error', (error: Error) => this.errorsSubject.next(error.message || 'Koneksi chat terputus.'));
      this.socket.on('support-ticket:message', (message: SupportTicketMessage) => this.messagesSubject.next(message));
      this.socket.on('notification:created', (notification: UserNotification) => this.notificationsSubject.next(notification));
      this.socket.on('support-ticket:typing', (event) => this.typingSubject.next(event));
      this.socket.on('support-ticket:read', (event) => this.readSubject.next(event));
      for (const event of ['support-ticket:status', 'support-ticket:assignment', 'support-ticket:sla-overdue']) {
        this.socket.on(event, (data: unknown) => this.eventSubject.next({ ticketId: (data as { id?: string; ticketId?: string }).ticketId ?? (data as { id?: string }).id ?? '', event, data }));
      }
    }
    if (!this.socket.connected) this.socket.connect();
  }

  joinTicket(ticketId: string): void {
    this.connect();
    this.activeTicketId = ticketId;
    void this.ensureJoined(ticketId).catch((error: unknown) => this.errorsSubject.next(this.errorText(error)));
  }

  typing(ticketId: string): void { this.socket?.emit('support-ticket:typing', { ticketId }); }

  markRead(ticketId: string): void { this.socket?.emit('support-ticket:read', { ticketId }); }

  leaveTicket(ticketId = this.activeTicketId): void {
    if (ticketId && this.socket?.connected) this.socket.emit('support-ticket:leave', { ticketId });
    if (ticketId === this.joinedTicketId) this.joinedTicketId = null;
    if (!ticketId || ticketId === this.activeTicketId) this.activeTicketId = null;
  }

  sendMessage(ticketId: string, message: string): Observable<SupportTicketMessage> {
    return new Observable((observer) => {
      let cancelled = false;
      void this.ensureJoined(ticketId).then(() => {
        if (cancelled || !this.socket?.connected) return;
        this.socket.emit('support-ticket:send', { ticketId, message }, (result: SocketAcknowledgement<SupportTicketMessage>) => {
          if (cancelled) return;
          if (result?.error) observer.error(new Error(result.error));
          else if (result?.data) { observer.next(result.data); observer.complete(); }
          else observer.error(new Error('Server tidak mengonfirmasi pesan.'));
        });
      }).catch((error: unknown) => { if (!cancelled) observer.error(error); });
      return () => { cancelled = true; };
    });
  }

  disconnect(): void {
    this.leaveTicket();
    this.socket?.removeAllListeners();
    this.socket?.disconnect();
    this.socket = null;
  }

  private ensureJoined(ticketId: string): Promise<void> {
    if (this.joinedTicketId === ticketId && this.socket?.connected) return Promise.resolve();
    const pending = this.joiningTickets.get(ticketId);
    if (pending) return pending;
    const join = this.waitUntilConnected().then(() => new Promise<void>((resolve, reject) => {
      this.socket?.emit('support-ticket:join', { ticketId }, (result: SocketAcknowledgement<SupportTicketMessage[]>) => {
        if (result?.error) { reject(new Error(result.error)); return; }
        if (!result?.data) { reject(new Error('Server tidak mengonfirmasi tiket chat.')); return; }
        this.joinedTicketId = ticketId;
        if (this.activeTicketId === ticketId) {
          result.data.forEach((message) => this.messagesSubject.next(message));
          this.readStateSubject.next({ ticketId, readAt: result.readAt ?? null });
          this.socket?.emit('support-ticket:read', { ticketId });
        }
        resolve();
      });
    })).finally(() => this.joiningTickets.delete(ticketId));
    this.joiningTickets.set(ticketId, join);
    return join;
  }

  private waitUntilConnected(): Promise<void> {
    this.connect();
    if (this.socket?.connected) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const socket = this.socket;
      if (!socket) { reject(new Error('Koneksi chat tidak tersedia.')); return; }
      const timeout = window.setTimeout(() => { cleanup(); reject(new Error('Koneksi chat belum siap. Coba lagi.')); }, 12000);
      const connected = () => { cleanup(); resolve(); };
      const failed = (error: Error) => { cleanup(); reject(new Error(error.message || 'Koneksi chat gagal.')); };
      const cleanup = () => { window.clearTimeout(timeout); socket.off('connect', connected); socket.off('connect_error', failed); };
      socket.once('connect', connected);
      socket.once('connect_error', failed);
    });
  }

  private errorText(error: unknown): string {
    return error instanceof Error ? error.message : 'Koneksi chat gagal.';
  }
}
