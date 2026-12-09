import { Injectable } from '@angular/core';

export interface StoreReorderLine {
  productId: string;
  quantity: number;
}

@Injectable({ providedIn: 'root' })
export class StoreReorderHandoffService {
  private pendingLines: StoreReorderLine[] | null = null;

  prepare(lines: StoreReorderLine[]): boolean {
    const validLines = lines.filter((line) =>
      typeof line.productId === 'string' &&
      line.productId.length > 0 &&
      Number.isSafeInteger(line.quantity) &&
      line.quantity > 0,
    );
    if (!validLines.length) return false;
    this.pendingLines = validLines.map((line) => ({ ...line }));
    return true;
  }

  consume(): StoreReorderLine[] | null {
    const lines = this.pendingLines;
    this.pendingLines = null;
    return lines?.map((line) => ({ ...line })) ?? null;
  }

  clear(): void {
    this.pendingLines = null;
  }
}
