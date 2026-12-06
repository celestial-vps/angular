import { InjectionToken } from '@angular/core';
import { PosRepository } from '../domain/pos-repository';

export const POS_REPOSITORY = new InjectionToken<PosRepository>('POS_REPOSITORY');
