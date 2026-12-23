import { SavedViewConfiguration } from '../../../../core/data-access/saved-views-api.service';
import { readChoice } from '../../../../shared/utils/saved-view-values';

/** Purchase order statuses accepted by GET /inventory/purchase-orders (see migration 021). */
export const PURCHASE_ORDER_STATUS_OPTIONS = [
  { value: 'all', label: 'Semua status' },
  { value: 'draft', label: 'Draf' },
  { value: 'ordered', label: 'Dipesan' },
  { value: 'partially_received', label: 'Diterima sebagian' },
  { value: 'received', label: 'Diterima' },
  { value: 'cancelled', label: 'Dibatalkan' },
] as const;
export type PurchaseOrderStatusFilter = (typeof PURCHASE_ORDER_STATUS_OPTIONS)[number]['value'];
const STATUSES = PURCHASE_ORDER_STATUS_OPTIONS.map((option) => option.value);

export function buildPurchaseOrderViewConfiguration(status: PurchaseOrderStatusFilter): SavedViewConfiguration {
  return { status };
}

export function parsePurchaseOrderViewConfiguration(configuration: SavedViewConfiguration): PurchaseOrderStatusFilter {
  return readChoice(configuration, 'status', STATUSES, 'all');
}
