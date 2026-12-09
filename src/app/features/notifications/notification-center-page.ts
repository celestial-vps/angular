import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NotificationCenterApiService } from '../../core/data-access/notification-center-api.service';
import { NotificationPage, UserNotification } from '../../shared/models/notification.models';
import { apiErrorMessage } from '../../shared/utils/api-error-message';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, RouterLink],
  selector: 'app-notification-center-page',
  styleUrl: './notification-center-page.scss',
  templateUrl: './notification-center-page.html',
})
export class NotificationCenterPage implements OnInit {
  private readonly api = inject(NotificationCenterApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly notifications = signal<UserNotification[]>([]);
  protected readonly unreadCount = signal(0);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');

  ngOnInit(): void {
    this.refresh();
  }

  protected refresh(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.api.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result: NotificationPage) => {
        this.notifications.set(result.data);
        this.unreadCount.set(result.unreadCount);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error, 'Notifikasi gagal dimuat.'));
        this.loading.set(false);
      },
    });
  }

  protected markRead(notification: UserNotification): void {
    if (notification.readAt || this.saving()) return;
    this.saving.set(true);
    this.api.markRead(notification.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (updated) => {
        this.notifications.update((rows) => rows.map((row) => row.id === updated.id ? updated : row));
        this.unreadCount.update((count) => Math.max(0, count - 1));
        this.saving.set(false);
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error, 'Notifikasi gagal ditandai sudah dibaca.'));
        this.saving.set(false);
      },
    });
  }

  protected markAllRead(): void {
    if (!this.unreadCount() || this.saving()) return;
    this.saving.set(true);
    this.api.markAllRead().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        const readAt = new Date().toISOString();
        this.notifications.update((rows) => rows.map((row) => row.readAt ? row : { ...row, readAt }));
        this.unreadCount.set(0);
        this.saving.set(false);
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error, 'Notifikasi gagal ditandai sudah dibaca.'));
        this.saving.set(false);
      },
    });
  }
}
