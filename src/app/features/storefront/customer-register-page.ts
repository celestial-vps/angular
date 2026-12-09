import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../shared/utils/api-error-message';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink],
  selector: 'app-customer-register-page',
  styleUrl: './storefront.scss',
  templateUrl: './customer-register-page.html',
})
export class CustomerRegisterPage {
  private readonly auth = inject(AuthService);

  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly registered = signal(false);

  protected register(input: {
    name: string;
    email: string;
    password: string;
    phone: string;
    address: string;
  }): void {
    this.errorMessage.set('');
    this.submitting.set(true);
    this.auth.registerCustomer({
      name: input.name.trim(),
      email: input.email.trim(),
      password: input.password,
      ...(input.phone.trim() ? { phone: input.phone.trim() } : {}),
      ...(input.address.trim() ? { address: input.address.trim() } : {}),
    }).subscribe({
      next: () => {
        this.registered.set(true);
        this.submitting.set(false);
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error, 'Pendaftaran gagal. Silakan coba kembali.'));
        this.submitting.set(false);
      },
    });
  }
}
