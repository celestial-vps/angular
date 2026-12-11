import { computed, inject, Injectable, signal } from '@angular/core';
import { BranchApiService } from '../data-access/branch-api.service';
import { StoreBranch } from '../../shared/models/branch.models';

const STORAGE_KEY = 'retail-pos.selected-branch';

@Injectable({ providedIn: 'root' })
export class BranchSelectionService {
  private readonly api = inject(BranchApiService);
  private loaded = false;
  private loading = false;
  readonly branches = signal<StoreBranch[]>([]);
  readonly selectedBranchId = signal<string | null>(this.readSavedBranchId());
  readonly selectedBranch = computed(() =>
    this.branches().find((branch) => branch.id === this.selectedBranchId()) ?? null,
  );

  load(): void {
    if (this.loaded || this.loading) return;
    this.loading = true;
    this.api.listAccessible().subscribe({
      next: (branches) => {
        this.loading = false;
        this.loaded = true;
        const active = branches.filter((branch) => branch.active);
        this.branches.set(active);
        const selectedId = this.selectedBranchId();
        if (selectedId && !active.some((branch) => branch.id === selectedId)) this.select(null);
      },
      error: () => {
        this.loading = false;
      },
    });
  }

  select(branchId: string | null): void {
    this.selectedBranchId.set(branchId || null);
    if (branchId) localStorage.setItem(STORAGE_KEY, branchId);
    else localStorage.removeItem(STORAGE_KEY);
  }

  private readSavedBranchId(): string | null {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(STORAGE_KEY);
  }
}
