import { buildPurchaseOrderViewConfiguration, parsePurchaseOrderViewConfiguration, PURCHASE_ORDER_STATUS_OPTIONS } from './purchase-order-saved-view';

describe('purchase order saved views', () => {
  it('round-trips every supported status', () => {
    for (const { value } of PURCHASE_ORDER_STATUS_OPTIONS) {
      expect(parsePurchaseOrderViewConfiguration(buildPurchaseOrderViewConfiguration(value))).toBe(value);
    }
  });

  it('falls back to all statuses for values the purchase order API does not accept', () => {
    expect(parsePurchaseOrderViewConfiguration({ status: 'shipped' })).toBe('all');
    expect(parsePurchaseOrderViewConfiguration({})).toBe('all');
  });
});
