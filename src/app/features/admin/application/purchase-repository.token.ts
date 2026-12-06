import { InjectionToken } from '@angular/core';
import { PurchaseRepository } from '../domain/purchase-repository';

export const PURCHASE_REPOSITORY = new InjectionToken<PurchaseRepository>('PURCHASE_REPOSITORY');
