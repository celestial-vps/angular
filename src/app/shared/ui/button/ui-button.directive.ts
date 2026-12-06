import { Directive, ElementRef, HostBinding, inject } from '@angular/core';

@Directive({
  selector: 'button',
})
export class UiButtonDirective {
  private readonly element = inject<ElementRef<HTMLButtonElement>>(ElementRef);

  @HostBinding('class.ui-button') protected readonly buttonClass = true;
  @HostBinding('attr.type')
  protected get type(): string {
    return this.element.nativeElement.getAttribute('type') ?? 'button';
  }
}
