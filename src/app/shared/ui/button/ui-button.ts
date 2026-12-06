import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { NgClass } from '@angular/common';
import { UiButtonDirective } from './ui-button.directive';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgClass, UiButtonDirective],
  selector: 'app-button',
  styles: [
    `
      :host {
        display: contents;
      }
    `,
  ],
  template: `
    <button
      [ngClass]="buttonClass"
      [type]="type"
      [disabled]="disabled || loading"
      [attr.aria-busy]="loading ? 'true' : null"
    >
      <ng-content />
    </button>
  `,
})
export class UiButton {
  @Input() buttonClass = 'button';
  @Input() type: 'button' | 'submit' | 'reset' = 'button';
  @Input() disabled = false;
  @Input() loading = false;
}
