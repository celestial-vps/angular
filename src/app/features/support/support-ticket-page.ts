import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { EMPTY, catchError, exhaustMap, interval, map } from 'rxjs';
import { SupportTicketApiService } from '../../core/data-access/support-ticket-api.service';
import { SupportKnowledgeApiService, SupportKnowledgeDraft } from '../../core/data-access/support-knowledge-api.service';
import { AuthService } from '../../core/auth/auth.service';
import { SupportTicket, SupportTicketMessage, SupportTicketStatus } from '../../shared/models/support-ticket.models';
import { SupportKnowledgeArticle, SupportKnowledgeStatus } from '../../shared/models/support-knowledge.models';
import { apiErrorMessage } from '../../shared/utils/api-error-message';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule],
  selector: 'app-support-ticket-page',
  templateUrl: './support-ticket-page.html',
  styleUrl: './support-ticket-page.scss',
})
export class SupportTicketPage implements OnInit {
  private readonly api = inject(SupportTicketApiService);
  private readonly knowledgeApi = inject(SupportKnowledgeApiService);
  protected readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly isAdmin = this.auth.user()?.role === 'admin';
  protected readonly tickets = signal<SupportTicket[]>([]);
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
    this.loadKnowledgeArticles();
    interval(5000).pipe(
      exhaustMap(() => {
        const ticket = this.selected();
        if (!ticket || ticket.status === 'closed') return EMPTY;
        return this.api.messages(ticket.id).pipe(
          map((messages) => ({ ticketId: ticket.id, messages })),
          catchError((error: unknown) => {
            this.errorMessage.set(apiErrorMessage(error, 'Percakapan gagal diperbarui.'));
            return EMPTY;
          }),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(({ ticketId, messages }) => {
      if (this.selected()?.id !== ticketId) return;
      this.mergeMessages(messages);
    });
  }

  protected loadTickets(): void {
    this.loading.set(true);
    this.api.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.tickets.set(result.data);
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
    this.selected.set(ticket);
    this.messages.set([]);
    this.errorMessage.set('');
    this.api.messages(ticket.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (messages) => this.messages.set(messages),
      error: (error: unknown) => this.fail(error, 'Percakapan tidak dapat dimuat.'),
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
    if (!ticket || !message) return;
    this.saving.set(true);
    this.api.sendMessage(ticket.id, message).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (entry) => {
        this.mergeMessages([...this.messages(), entry]);
        this.reply.set('');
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
