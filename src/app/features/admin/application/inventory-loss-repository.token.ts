import { InjectionToken } from '@angular/core';
import { InventoryLossRepository } from '../domain/inventory-loss-repository';

export const INVENTORY_LOSS_REPOSITORY = new InjectionToken<InventoryLossRepository>(
  'INVENTORY_LOSS_REPOSITORY',
);
