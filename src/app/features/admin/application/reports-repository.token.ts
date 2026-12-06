import { InjectionToken } from '@angular/core';
import { ReportsRepository } from '../domain/reports-repository';

export const REPORTS_REPOSITORY = new InjectionToken<ReportsRepository>('REPORTS_REPOSITORY');
