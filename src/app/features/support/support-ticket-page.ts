import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { SupportTicketApiService } from '../../core/data-access/support-ticket-api.service';
import { SupportTicketSocketService } from '../../core/data-access/support-ticket-socket.service';
import { SupportKnowledgeApiService, SupportKnowledgeDraft } from '../../core/data-access/support-knowledge-api.service';
import { AuthService } from '../../core/auth/auth.service';
import { SupportTicket, SupportTicketAgent, SupportTicketEvent, SupportTicketMessage, SupportTicketRequester, SupportTicketStatus } from '../../shared/models/support-ticket.models';
import { SupportKnowledgeArticle, SupportKnowledgeStatus } from '../../shared/models/support-knowledge.models';
import { apiErrorMessage } from '../../shared/utils/api-error-message';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule],
  selector: 'app-support-ticket-page',
  templateUrl: './support-ticket-page.html',
  styleUrl: './support-ticket-page.scss',
})
export class SupportTicketPage implements OnInit, OnDestroy {
  private readonly api = inject(SupportTicketApiService);
  private readonly socket = inject(SupportTicketSocketService);
  private readonly knowledgeApi = inject(SupportKnowledgeApiService);
  protected readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private typingTimer?: number;

  protected readonly isAdmin = this.auth.user()?.role === 'admin';
  protected readonly isStaff = ['admin', 'support'].includes(this.auth.user()?.role ?? '');
  protected readonly tickets = signal<SupportTicket[]>([]);
  protected readonly agents = signal<SupportTicketAgent[]>([]);
  protected readonly requesters = signal<SupportTicketRequester[]>([]);
  protected readonly ticketEvents = signal<SupportTicketEvent[]>([]);
  protected readonly ticketPage = signal(1);
  protected readonly ticketTotal = signal(0);
  protected readonly ticketSearch = signal('');
  protected readonly ticketStatusFilter = signal('all');
  protected readonly requesterFilter = signal('');
  protected readonly assignedFilter = signal('');
  protected readonly fromDate = signal('');
  protected readonly toDate = signal('');
  protected readonly attachment = signal<File | null>(null);
  protected readonly typingName = signal('');
  protected readonly counterpartReadAt = signal('');
  protected readonly selected = signal<SupportTicket | null>(null);
  protected readonly messages = signal<SupportTicketMessage[]>([]);
  protected readonly subject = signal('');
  protected readonly initialMessage = signal('');
  protected readonly reply = signal('');
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly knowledgeArticles = signal<SupportKnowledgeArticle[]>([]);
  protected readonly selectedKnowledgeArticle = signal<SupportKnowledgeArticle | null>(null);
  protected readonly knowledgeSearch = signal('');
  protected readonly linkedArticleId = signal('');
  protected readonly editingArticleId = signal('');
  protected readonly articleDraft = signal({
    title: '',
    summary: '',
    content: '',
    category: '',
    tags: '',
    status: 'draft' as SupportKnowledgeStatus,
  });
  protected readonly publishedArticles = computed(() =>
    this.knowledgeArticles().filter((article) => article.status === 'published'),
  );

  ngOnInit(): void {
    this.loadTickets();
    if (this.isAdmin) {
      this.api.agents().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (agents) => this.agents.set(agents), error: (error: unknown) => this.fail(error, 'Daftar petugas gagal dimuat.') });
      this.api.requesters().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (requesters) => this.requesters.set(requesters), error: (error: unknown) => this.fail(error, 'Daftar pemilik tiket gagal dimuat.') });
    }
    this.loadKnowledgeArticles();
    this.socket.messages$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((message) => {
      if (this.selected()?.id === message.ticketId) this.mergeMessages([...this.messages(), message]);
    });
    this.socket.errors$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((message) => this.errorMessage.set(message));
    this.socket.typing$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event.ticketId !== this.selected()?.id || event.userId === this.auth.user()?.id) return;
      this.typingName.set(event.userName);
      window.setTimeout(() => { if (this.typingName() === event.userName) this.typingName.set(''); }, 2500);
    });
    this.socket.reads$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event.ticketId === this.selected()?.id && event.userId !== this.auth.user()?.id) this.counterpartReadAt.set(event.readAt);
    });
    this.socket.readState$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event.ticketId === this.selected()?.id) this.counterpartReadAt.set(event.readAt ?? '');
    });
    this.socket.ticketEvents$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event.ticketId === this.selected()?.id && event.event === 'support-ticket:assignment') this.loadTicketEvents(event.ticketId);
      if (event.ticketId === this.selected()?.id && event.event === 'support-ticket:status') {
        this.selected.set(event.data as SupportTicket);
        this.loadTicketEvents(event.ticketId);
        this.loadTickets();
      }
      if (event.event === 'support-ticket:sla-overdue' && event.ticketId === this.selected()?.id) this.errorMessage.set('Tiket ini sudah melewati target waktu respons.');
    });
    this.socket.notifications$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((notification) => {
      if (this.isStaff && notification.category === 'support') this.loadTickets();
    });
    this.socket.connect();
  }

  ngOnDestroy(): void { this.socket.leaveTicket(this.selected()?.id); }

  protected loadTickets(page = this.ticketPage()): void {
    this.loading.set(true);
    this.ticketPage.set(page);
    this.api.list({ page, limit: 20, status: this.ticketStatusFilter(), search: this.ticketSearch().trim(), requesterId: this.requesterFilter() || undefined, assignedTo: this.assignedFilter() || undefined, from: this.fromDate() || undefined, to: this.toDate() || undefined }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.tickets.set(result.data);
        this.ticketTotal.set(result.pagination.total);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Tiket dukungan tidak dapat dimuat.'),
    });
  }

  protected loadKnowledgeArticles(): void {
    this.knowledgeApi.list(this.knowledgeSearch()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => this.knowledgeArticles.set(result.data),
      error: (error: unknown) => this.fail(error, 'Artikel bantuan tidak dapat dimuat.'),
    });
  }

  protected searchKnowledgeArticles(): void {
    this.loadKnowledgeArticles();
  }

  protected openKnowledgeArticle(article: SupportKnowledgeArticle): void {
    this.knowledgeApi.get(article.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => this.selectedKnowledgeArticle.set(result),
      error: (error: unknown) => this.fail(error, 'Artikel bantuan tidak dapat dibuka.'),
    });
  }

  protected editKnowledgeArticle(article: SupportKnowledgeArticle): void {
    this.knowledgeApi.get(article.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (fullArticle) => {
        this.editingArticleId.set(fullArticle.id);
        this.articleDraft.set({
          title: fullArticle.title,
          summary: fullArticle.summary,
          content: fullArticle.content,
          category: fullArticle.category,
          tags: fullArticle.tags.join(', '),
          status: fullArticle.status,
        });
        this.errorMessage.set('');
      },
      error: (error: unknown) => this.fail(error, 'Artikel bantuan tidak dapat dibuka untuk diedit.'),
    });
  }

  protected saveKnowledgeArticle(): void {
    const draft = this.articleDraft();
    const input: SupportKnowledgeDraft = {
      title: draft.title.trim(),
      summary: draft.summary.trim(),
      content: draft.content.trim(),
      category: draft.category.trim(),
      tags: draft.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
      status: draft.status,
    };
    if (input.title.length < 3 || !input.content || !input.category) {
      this.errorMessage.set('Judul, isi, dan kategori artikel wajib diisi.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    const editingId = this.editingArticleId();
    const request = editingId
      ? this.knowledgeApi.update(editingId, input)
      : this.knowledgeApi.create(input);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (article) => {
        this.successMessage.set('Artikel bantuan berhasil disimpan.');
        this.saving.set(false);
        this.resetArticleDraft();
        this.loadKnowledgeArticles();
        this.selectedKnowledgeArticle.set(article);
      },
      error: (error: unknown) => this.fail(error, 'Artikel bantuan tidak dapat disimpan.'),
    });
  }

  protected resetArticleDraft(): void {
    this.editingArticleId.set('');
    this.articleDraft.set({ title: '', summary: '', content: '', category: '', tags: '', status: 'draft' });
  }

  protected updateArticleDraft(
    field: 'title' | 'summary' | 'content' | 'category' | 'tags' | 'status',
    value: string,
  ): void {
    if (field === 'status') {
      if (value !== 'draft' && value !== 'published') return;
      this.articleDraft.update((draft) => ({ ...draft, status: value }));
      return;
    }
    this.articleDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected open(ticket: SupportTicket): void {
    this.socket.leaveTicket(this.selected()?.id);
    this.selected.set(ticket);
    this.messages.set([]);
    this.counterpartReadAt.set('');
    this.typingName.set('');
    this.errorMessage.set('');
    this.socket.joinTicket(ticket.id);
    this.loadTicketEvents(ticket.id);
  }

  protected loadTicketEvents(ticketId: string): void {
    this.api.events(ticketId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (events) => this.ticketEvents.set(events), error: () => this.ticketEvents.set([]) });
  }

  protected searchTickets(): void { this.loadTickets(1); }
  protected previousTicketPage(): void { if (this.ticketPage() > 1) this.loadTickets(this.ticketPage() - 1); }
  protected nextTicketPage(): void { if (this.ticketPage() * 20 < this.ticketTotal()) this.loadTickets(this.ticketPage() + 1); }

  protected onReplyChanged(value: string): void {
    this.reply.set(value);
    const ticketId = this.selected()?.id;
    if (!ticketId) return;
    this.socket.typing(ticketId);
    window.clearTimeout(this.typingTimer);
    this.typingTimer = window.setTimeout(() => this.typingName.set(''), 1600);
  }

  protected selectAttachment(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (file && (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024)) {
      this.errorMessage.set('Lampiran harus PDF/JPEG/PNG/WebP dan maksimal 10 MB.');
      input.value = '';
      this.attachment.set(null);
      return;
    }
    this.errorMessage.set('');
    this.attachment.set(file);
  }

  protected openAttachment(entry: SupportTicketMessage): void {
    const ticket = this.selected();
    if (!ticket || !entry.attachmentUrl) return;
    this.api.fetchAttachment(ticket.id, entry.attachmentUrl).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.target = '_blank';
        anchor.rel = 'noopener';
        anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (error: unknown) => this.fail(error, 'Lampiran tidak dapat dibuka.'),
    });
  }

  protected assignTicket(assignedTo: string): void {
    const ticket = this.selected();
    if (!ticket || !this.isAdmin) return;
    this.saving.set(true);
    this.api.assign(ticket.id, assignedTo || null).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (updated) => { this.selected.set(updated); this.saving.set(false); this.loadTickets(); this.loadTicketEvents(ticket.id); },
      error: (error: unknown) => this.fail(error, 'Penugasan tiket gagal disimpan.'),
    });
  }

  protected createTicket(): void {
    const subject = this.subject().trim();
    const message = this.initialMessage().trim();
    if (subject.length < 3 || !message) {
      this.errorMessage.set('Isi subjek dan pesan awal terlebih dahulu.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    this.api.create(subject, message, this.linkedArticleId() || null).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (ticket) => {
        this.subject.set('');
        this.initialMessage.set('');
        this.linkedArticleId.set('');
        this.successMessage.set('Tiket dukungan berhasil dibuat.');
        this.saving.set(false);
        this.loadTickets();
        this.open(ticket);
      },
      error: (error: unknown) => this.fail(error, 'Tiket tidak dapat dibuat.'),
    });
  }

  protected sendReply(): void {
    const ticket = this.selected();
    const message = this.reply().trim();
    const file = this.attachment();
    if (!ticket || (!message && !file)) return;
    this.saving.set(true);
    const request = file ? this.api.sendAttachment(ticket.id, file, message) : this.socket.sendMessage(ticket.id, message);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (entry) => {
        this.mergeMessages([...this.messages(), entry]);
        this.reply.set('');
        this.attachment.set(null);
        this.saving.set(false);
        this.loadTickets();
      },
      error: (error: unknown) => this.fail(error, 'Pesan tidak dapat dikirim.'),
    });
  }

  protected updateStatus(status: SupportTicketStatus): void {
    const ticket = this.selected();
    if (!ticket || !this.isAdmin) return;
    this.saving.set(true);
    this.api.updateStatus(ticket.id, status).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (updated) => {
        this.selected.set(updated);
        if (status === 'closed') this.socket.leaveTicket(ticket.id);
        this.saving.set(false);
        this.successMessage.set('Status tiket diperbarui.');
        this.loadTickets();
      },
      error: (error: unknown) => this.fail(error, 'Status tiket tidak dapat diperbarui.'),
    });
  }

  protected statusLabel(status: SupportTicketStatus): string {
    return ({
      open: 'Terbuka',
      in_progress: 'Diproses',
      resolved: 'Selesai',
      closed: 'Ditutup',
    })[status];
  }

  protected hasBeenRead(): boolean {
    const readAt = this.counterpartReadAt();
    const lastOwnMessage = [...this.messages()].reverse().find((message) => message.authorId === this.auth.user()?.id);
    return Boolean(readAt && lastOwnMessage && new Date(readAt).getTime() >= new Date(lastOwnMessage.createdAt).getTime());
  }

  private mergeMessages(incoming: SupportTicketMessage[]): void {
    const messagesById = new Map(this.messages().map((entry) => [entry.id, entry]));
    for (const entry of incoming) messagesById.set(entry.id, entry);
    this.messages.set([...messagesById.values()].sort((left, right) =>
      left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id)));
  }

  private fail(error: unknown, fallback: string): void {
    this.errorMessage.set(apiErrorMessage(error, fallback));
    this.loading.set(false);
    this.saving.set(false);
  }
}
