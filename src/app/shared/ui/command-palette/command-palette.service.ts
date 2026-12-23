import { Injectable, signal } from '@angular/core';

/** Holds the open state so the palette can be opened from the keyboard or from any button. */
@Injectable({ providedIn: 'root' })
export class CommandPaletteService {
  readonly isOpen = signal(false);
  open(): void { this.isOpen.set(true); }
  close(): void { this.isOpen.set(false); }
  toggle(): void { this.isOpen.update((value) => !value); }
}
