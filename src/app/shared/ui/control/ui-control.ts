import { Directive, ElementRef, HostBinding, HostListener, inject } from '@angular/core';

type NativeControl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

@Directive({
  selector: 'input, select, textarea',
})
export class UiControl {
  private readonly element = inject<ElementRef<NativeControl>>(ElementRef);
  private touched = false;

  @HostBinding('class.ui-control') protected readonly controlClass = true;
  @HostBinding('class.ui-control-invalid')
  protected get invalid(): boolean {
    return this.touched && !this.element.nativeElement.validity.valid;
  }
  @HostBinding('attr.aria-invalid')
  protected get ariaInvalid(): 'true' | null {
    return this.invalid ? 'true' : null;
  }

  @HostListener('blur')
  protected markTouched(): void {
    this.touched = true;
  }
}
