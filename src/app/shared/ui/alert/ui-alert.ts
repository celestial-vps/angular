import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-alert',
  host: { '[attr.role]': 'role' },
  template: '<ng-content />',
})
export class UiAlert {
  @Input() role: 'alert' | 'status' = 'alert';
}
