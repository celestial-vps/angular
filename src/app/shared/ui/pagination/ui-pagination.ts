import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { UiButtonDirective } from '../button/ui-button.directive';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiButtonDirective],
  selector: 'app-pagination',
  styles: [
    `
      :host {
        display: block;
      }

      .list-pagination {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 12px;
        margin-top: 14px;
        color: #777888;
        font-size: 12px;
      }

      .list-pagination button {
        padding: 7px 10px;
        border: 1px solid #e8e6f5;
        border-radius: 6px;
        background: #fff;
        color: #5146a5;
        cursor: pointer;
      }

      .list-pagination button:disabled {
        color: #a4a4ad;
        cursor: not-allowed;
      }
    `,
  ],
  template: `
    <nav class="list-pagination" [attr.aria-label]="label">
      <button type="button" [disabled]="page <= 1" (click)="pageChange.emit(page - 1)">
        Sebelumnya
      </button>
      <span>Halaman {{ page }} dari {{ pageCount }} · {{ total }} data</span>
      <button
        type="button"
        [disabled]="page >= pageCount"
        (click)="pageChange.emit(page + 1)"
      >
        Berikutnya
      </button>
    </nav>
  `,
})
export class UiPagination {
  @Input({ required: true }) page = 1;
  @Input({ required: true }) pageCount = 1;
  @Input({ required: true }) total = 0;
  @Input({ required: true }) label = 'Paginasi';
  @Output() readonly pageChange = new EventEmitter<number>();
}
