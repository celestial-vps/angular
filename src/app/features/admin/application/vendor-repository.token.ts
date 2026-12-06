import { InjectionToken } from '@angular/core';
import { VendorRepository } from '../domain/vendor-repository';

export const VENDOR_REPOSITORY = new InjectionToken<VendorRepository>('VENDOR_REPOSITORY');
