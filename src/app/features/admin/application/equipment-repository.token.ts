import { InjectionToken } from '@angular/core';
import { EquipmentRepository } from '../domain/equipment-repository';

export const EQUIPMENT_REPOSITORY = new InjectionToken<EquipmentRepository>('EQUIPMENT_REPOSITORY');
