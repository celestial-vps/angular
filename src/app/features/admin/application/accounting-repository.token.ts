import { InjectionToken } from '@angular/core';
import { AccountingRepository } from '../domain/accounting-repository';

export const ACCOUNTING_REPOSITORY = new InjectionToken<AccountingRepository>('ACCOUNTING_REPOSITORY');
