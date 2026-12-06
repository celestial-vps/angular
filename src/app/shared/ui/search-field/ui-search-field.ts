import { Component, EventEmitter, Input, Output } from '@angular/core';
import { UiControl } from '../control/ui-control';

@Component({
  imports: [UiControl],
  selector: 'app-search-field',
  template: `
    <label class="list-search">
      <span class="list-search-icon" aria-hidden="true"></span>
      <input
        type="search"
        [attr.aria-label]="label"
        [placeholder]="placeholder"
        [value]="value"
        (input)="onInput($event)"
      />
    </label>
  `,
})
export class UiSearchField {
  @Input({ required: true }) label = '';
  @Input() placeholder = 'Cari...';
  @Input() value = '';
  @Output() readonly valueChange = new EventEmitter<string>();

  protected onInput(event: Event): void {
    this.valueChange.emit((event.target as HTMLInputElement).value);
  }
}
