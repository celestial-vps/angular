import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { NgClass } from '@angular/common';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgClass],
  selector: 'app-spinner',
  template: '<span [ngClass]="spinnerClass" aria-hidden="true"></span>',
})
export class UiSpinner {
  @Input() spinnerClass = 'spinner';
}
