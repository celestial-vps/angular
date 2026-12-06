import { Observable } from 'rxjs';
import { PageResponse } from '../../../shared/models/pos.models';
import { Equipment } from './models/equipment.models';
import { ResourceListQuery } from './resource-list-query';

export interface EquipmentRepository {
  getEquipment(query?: ResourceListQuery): Observable<PageResponse<Equipment>>;
  createEquipment(request: Omit<Equipment, 'id'>): Observable<Equipment>;
  updateEquipment(id: string, request: Partial<Omit<Equipment, 'id'>>): Observable<Equipment>;
  deactivateEquipment(id: string): Observable<void>;
}
