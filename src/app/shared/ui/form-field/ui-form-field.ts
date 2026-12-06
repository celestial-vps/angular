import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-form-field',
  template: `
    <label class="form-field" [class.form-field-wide]="wide" [attr.for]="forId">
      <span>
        {{ label }}
        @if (required) {
          <b>*</b>
        }
        @if (hint) {
          <small>{{ hint }}</small>
        }
      </span>
      <ng-content />
    </label>
  `,
  styles: [
    `
      :host {
        display: contents;
      }
    `,
  ],
})
export class UiFormField {
  @Input({ required: true }) label = '';
  @Input() forId = '';
  @Input() hint = '';
  @Input() wide = false;
  @Input() required = false;
}
