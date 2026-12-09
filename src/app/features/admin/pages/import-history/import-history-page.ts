import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { getSpreadsheetImportHistory, SpreadsheetImportHistoryEntry } from '../../../../shared/utils/spreadsheet-import';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, UiAdminShell, UiButton],
  selector: 'app-import-history-page',
  styleUrl: './import-history-page.scss',
  templateUrl: './import-history-page.html',
})
export class ImportHistoryPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly entries = signal<SpreadsheetImportHistoryEntry[]>([]);
  protected readonly errorMessage = signal('');

  ngOnInit(): void {
    this.refresh();
  }

  protected refresh(): void {
    try {
      this.entries.set(getSpreadsheetImportHistory());
      this.errorMessage.set('');
    } catch (error: unknown) {
      this.errorMessage.set(error instanceof Error ? error.message : 'Riwayat impor lokal gagal dibaca.');
    }
  }

  protected logout(): void {
    this.auth.logout().subscribe({ next: () => void this.router.navigate(['/login']) });
  }
}
