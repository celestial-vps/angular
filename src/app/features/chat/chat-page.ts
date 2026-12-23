import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ChatContact, SupportTicketApiService } from '../../core/data-access/support-ticket-api.service';
import { SupportTicketSocketService } from '../../core/data-access/support-ticket-socket.service';
import { SupportTicket, SupportTicketMessage } from '../../shared/models/support-ticket.models';
import { apiErrorMessage } from '../../shared/utils/api-error-message';
import { UiAdminShell } from '../../shared/ui/admin-shell/ui-admin-shell';

interface ChatListItem {
  id: string; title: string; phone: string; preview: string; updatedAt: string;
  unread: number; status: string | null; contact?: ChatContact; ticket?: SupportTicket;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, RouterLink, UiAdminShell],
  selector: 'app-chat-page',
  templateUrl: './chat-page.html',
  styleUrl: './chat-page.scss',
})
export class ChatPage implements OnInit, OnDestroy {
  private readonly api = inject(SupportTicketApiService);
  private readonly socket = inject(SupportTicketSocketService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);
  protected readonly isAdmin = this.auth.user()?.role === 'admin';
  protected readonly contacts = signal<ChatContact[]>([]);
  protected readonly tickets = signal<SupportTicket[]>([]);
  protected readonly selectedContact = signal<ChatContact | null>(null);
  protected readonly selectedTicket = signal<SupportTicket | null>(null);
  protected readonly messages = signal<SupportTicketMessage[]>([]);
  protected readonly search = signal('');
  protected readonly reply = signal('');
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly typingName = signal('');
  protected readonly readAt = signal('');
  protected readonly listItems = computed<ChatListItem[]>(() => this.isAdmin
    ? this.contacts().filter((contact) => {
      const query = this.search().trim().toLocaleLowerCase();
      return !query || `${contact.contactName} ${contact.contactPhone ?? ''}`.toLocaleLowerCase().includes(query);
    }).map((contact) => ({
      id: contact.contactId, title: contact.contactName,
      phone: contact.contactPhone || 'Nomor belum diisi',
      preview: contact.latestMessage || 'Belum ada pesan',
      updatedAt: contact.latestMessageAt || '', unread: contact.unreadCount,
      status: contact.status, contact,
    }))
    : this.tickets().map((ticket) => ({
      id: ticket.id, title: ticket.subject, phone: 'Tim dukungan',
      preview: ticket.latestMessage || 'Belum ada pesan', updatedAt: ticket.updatedAt,
      unread: 0, status: ticket.status, ticket,
    })));

  ngOnInit(): void {
    this.loadList();
    this.socket.messages$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((message) => {
      if (message.ticketId !== this.selectedTicket()?.id) return;
      this.mergeMessage(message);
      this.loadList();
    });
    this.socket.typing$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event.ticketId !== this.selectedTicket()?.id || event.userId === this.auth.user()?.id) return;
      this.typingName.set(event.userName);
      window.setTimeout(() => { if (this.typingName() === event.userName) this.typingName.set(''); }, 2200);
    });
    this.socket.reads$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event.ticketId === this.selectedTicket()?.id && event.userId !== this.auth.user()?.id) this.readAt.set(event.readAt);
    });
    this.socket.readState$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event.ticketId === this.selectedTicket()?.id) this.readAt.set(event.readAt ?? '');
    });
    this.socket.notifications$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((notification) => {
      if (notification.category === 'support') this.loadList();
    });
    this.socket.connect();
  }

  ngOnDestroy(): void { this.socket.leaveTicket(this.selectedTicket()?.id); }

  protected roleLabel(): string {
    const role = this.auth.user()?.role;
    if (role === 'admin') return 'Administrator';
    if (role === 'salesman') return 'Salesman';
    if (role === 'customer') return 'Customer';
    if (role === 'support') return 'Tim dukungan';
    return 'Pengguna';
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/login']),
      error: () => void this.router.navigate(['/login']),
    });
  }

  protected loadList(): void {
    this.loading.set(true);
    if (this.isAdmin) {
      this.api.contacts('').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (contacts) => { this.contacts.set(contacts); this.loading.set(false); },
        error: (error: unknown) => this.fail(error, 'Daftar kontak gagal dimuat.'),
      });
      return;
    }
    this.api.list({ page: 1, limit: 100, status: 'all', search: this.search().trim() }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => { this.tickets.set(result.data); this.loading.set(false); },
      error: (error: unknown) => this.fail(error, 'Daftar percakapan gagal dimuat.'),
    });
  }

  protected searchContacts(): void {
    if (!this.isAdmin) this.loadList();
  }

  protected backToList(): void {
    this.socket.leaveTicket(this.selectedTicket()?.id);
    this.selectedTicket.set(null);
    this.selectedContact.set(null);
  }

  protected open(item: ChatListItem): void {
    if (item.contact) {
      const contact = item.contact;
      this.socket.leaveTicket(this.selectedTicket()?.id);
      this.selectedTicket.set(null);
      this.messages.set([]);
      this.reply.set('');
      this.selectedContact.set(contact);
      this.errorMessage.set('');
      if (contact.ticketId && contact.status !== 'closed') {
        this.openTicket({ id: contact.ticketId, requesterId: contact.contactId, subject: contact.subject || `Chat dengan ${contact.contactName}`, status: contact.status || 'open', createdAt: contact.ticketUpdatedAt || '', updatedAt: contact.ticketUpdatedAt || '' }, contact);
        return;
      }
      this.saving.set(true);
      this.api.startConversation(contact.contactId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (ticket) => { this.saving.set(false); this.openTicket(ticket, contact); this.loadList(); },
        error: (error: unknown) => this.fail(error, 'Percakapan tidak dapat dimulai.'),
      });
      return;
    }
    if (item.ticket) this.openTicket(item.ticket, null);
  }

  protected sendReply(): void {
    const ticket = this.selectedTicket();
    const message = this.reply().trim();
    if (!message || this.saving()) return;
    if (!ticket) {
      const contact = this.selectedContact();
      if (!contact) return;
      this.saving.set(true);
      this.api.startConversation(contact.contactId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (newTicket) => {
          this.openTicket(newTicket, contact);
          this.socket.sendMessage(newTicket.id, message).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: (entry) => { this.mergeMessage(entry); this.reply.set(''); this.saving.set(false); this.loadList(); },
            error: (error: unknown) => this.fail(error, 'Pesan gagal dikirim.'),
          });
        },
        error: (error: unknown) => this.fail(error, 'Percakapan tidak dapat dimulai.'),
      });
      return;
    }
    this.saving.set(true);
    if (ticket.status === 'closed') {
      this.api.create(ticket.subject, message).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (newTicket) => {
          this.reply.set('');
          this.openTicket(newTicket, this.selectedContact());
          this.saving.set(false);
          this.loadList();
        },
        error: (error: unknown) => this.fail(error, 'Percakapan baru tidak dapat dimulai.'),
      });
      return;
    }
    this.socket.sendMessage(ticket.id, message).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (entry) => { this.mergeMessage(entry); this.reply.set(''); this.saving.set(false); this.loadList(); },
      error: (error: unknown) => this.fail(error, 'Pesan gagal dikirim.'),
    });
  }

  protected notifyTyping(value: string): void {
    this.reply.set(value);
    const ticket = this.selectedTicket();
    if (ticket) this.socket.typing(ticket.id);
  }

  protected initials(name: string): string {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '?';
  }

  protected hasBeenRead(): boolean {
    const latestOwn = [...this.messages()].reverse().find((message) => message.authorId === this.auth.user()?.id);
    return Boolean(latestOwn && this.readAt() && new Date(this.readAt()).getTime() >= new Date(latestOwn.createdAt).getTime());
  }

  private openTicket(ticket: SupportTicket, contact: ChatContact | null): void {
    this.socket.leaveTicket(this.selectedTicket()?.id);
    this.selectedContact.set(contact);
    this.selectedTicket.set(ticket);
    this.messages.set([]);
    this.readAt.set('');
    this.errorMessage.set('');
    this.socket.joinTicket(ticket.id);
    // Initial read receipt over HTTP, so it shows even when the realtime connection is slow or unavailable;
    // socket read events that arrive later replace it.
    this.api.readState(ticket.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (state) => {
        if (this.selectedTicket()?.id === ticket.id && !this.readAt() && state.readAt) this.readAt.set(state.readAt);
      },
      error: () => undefined,
    });
  }

  private mergeMessage(message: SupportTicketMessage): void {
    const byId = new Map(this.messages().map((item) => [item.id, item]));
    byId.set(message.id, message);
    this.messages.set([...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
  }

  private fail(error: unknown, fallback: string): void {
    this.errorMessage.set(apiErrorMessage(error, fallback));
    this.loading.set(false);
    this.saving.set(false);
  }
}
