import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../../core/auth/auth.service';
import { NotificationCenterApiService } from '../../core/data-access/notification-center-api.service';
import { SupportTicketSocketService } from '../../core/data-access/support-ticket-socket.service';
import { NotificationCategory, NotificationPage, UserNotification } from '../../shared/models/notification.models';
import { UiAdminShell } from '../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../shared/utils/api-error-message';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, UiAdminShell],
  selector: 'app-notification-center-page',
  styleUrl: './notification-center-page.scss',
  templateUrl: './notification-center-page.html',
})
export class NotificationCenterPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly api = inject(NotificationCenterApiService);
  private readonly socket = inject(SupportTicketSocketService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly notifications = signal<UserNotification[]>([]);
  protected readonly unreadCount = signal(0);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');

  protected roleLabel(): string {
    const role = this.auth.user()?.role;
    if (role === 'admin') return 'Administrator';
    if (role === 'cashier' || role === 'kasir') return 'Kasir';
    if (role === 'salesman') return 'Salesman';
    if (role === 'customer') return 'Customer';
    if (role === 'supplier') return 'Supplier';
    return 'Pengguna';
  }

  protected categoryLabel(category: NotificationCategory): string {
    const labels: Record<NotificationCategory, string> = {
      order: 'Pesanan',
      approval: 'Persetujuan',
      stock: 'Stok',
      payment: 'Pembayaran',
      accounting: 'Akuntansi',
      operations: 'Operasional',
      support: 'Dukungan',
    };
    return labels[category];
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/login']),
      error: () => void this.router.navigate(['/login']),
    });
  }

  ngOnInit(): void {
    this.refresh();
    this.socket.notifications$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((notification) => {
      this.notifications.update((items) => [notification, ...items.filter((item) => item.id !== notification.id)].slice(0, 20));
      if (!notification.readAt) this.unreadCount.update((count) => count + 1);
    });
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
