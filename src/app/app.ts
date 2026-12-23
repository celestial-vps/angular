import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth/auth.service';
import { CommandPalette } from './shared/ui/command-palette/command-palette';
import { GlobalQuickActions } from './shared/ui/global-quick-actions/global-quick-actions';
import { SupportTicketSocketService } from './core/data-access/support-ticket-socket.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, GlobalQuickActions, CommandPalette],
  selector: 'app-root',
  templateUrl: './app.html',
})
export class App {
  protected readonly auth = inject(AuthService);

  constructor() {
    const socket = inject(SupportTicketSocketService);
    effect(() => {
      if (this.auth.accessToken()) socket.connect();
      else socket.disconnect();
    });
  }
}
