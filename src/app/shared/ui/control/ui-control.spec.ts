import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { UiButtonDirective } from '../button/ui-button.directive';
import { UiControl } from './ui-control';

@Component({
  imports: [UiButtonDirective, UiControl],
  template: `
    <input aria-label="Required field" required />
    <button id="default-button">Default</button>
    <button id="submit-button" type="submit">Submit</button>
  `,
})
class ControlHost {}

describe('UiControl', () => {
  let fixture: ComponentFixture<ControlHost>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ControlHost] }).compileComponents();
    fixture = TestBed.createComponent(ControlHost);
  });

  it('marks invalid native controls accessibly after they are touched', () => {
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;

    expect(input.classList.contains('ui-control')).toBe(true);
    expect(input.getAttribute('aria-invalid')).toBeNull();

    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();

    expect(input.classList.contains('ui-control-invalid')).toBe(true);
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });

  it('keeps native buttons reusable without changing their requested type', () => {
    fixture.detectChanges();
    const defaultButton = fixture.nativeElement.querySelector(
      '#default-button',
    ) as HTMLButtonElement;
    const submitButton = fixture.nativeElement.querySelector(
      '#submit-button',
    ) as HTMLButtonElement;

    expect(defaultButton.type).toBe('button');
    expect(submitButton.type).toBe('submit');
    expect(defaultButton.classList.contains('ui-button')).toBe(true);
    expect(submitButton.classList.contains('ui-button')).toBe(true);
  });
});
