import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { SortDirection } from '../../models/sort.models';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-sort-header',
  styles: [
    `
      :host {
        display: inline-flex;
      }

      button {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 0;
        border: 0;
        background: transparent;
        color: inherit;
        font: inherit;
        font-weight: inherit;
        letter-spacing: inherit;
        text-align: left;
        cursor: pointer;
      }

      button:focus-visible {
        outline: 2px solid var(--purple, #6658d3);
        outline-offset: 3px;
        border-radius: 2px;
      }

      .indicator {
        color: #6658d3;
        font-size: 13px;
      }
    `,
  ],
  template: `
    <button
      type="button"
      [attr.aria-label]="label + (active ? (direction === 'asc' ? ', urutan naik' : ', urutan turun') : ', urutkan')"
      (click)="sortChange.emit(field)"
    >
      <span>{{ label }}</span>
      <span class="indicator" aria-hidden="true">{{ active ? (direction === 'asc' ? '↑' : '↓') : '↕' }}</span>
    </button>
  `,
})
export class UiSortHeader {
  @Input({ required: true }) label = '';
  @Input({ required: true }) field = '';
  @Input() active = false;
  @Input() direction: SortDirection = 'asc';
  @Output() readonly sortChange = new EventEmitter<string>();
}
