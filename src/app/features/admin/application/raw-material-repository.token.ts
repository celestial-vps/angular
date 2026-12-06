import { InjectionToken } from '@angular/core';
import { RawMaterialRepository } from '../domain/raw-material-repository';

export const RAW_MATERIAL_REPOSITORY = new InjectionToken<RawMaterialRepository>(
  'RAW_MATERIAL_REPOSITORY',
);
