import { TestBed } from '@angular/core/testing';
import { StoreReorderHandoffService } from './store-reorder-handoff.service';

describe('StoreReorderHandoffService', () => {
  let service: StoreReorderHandoffService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(StoreReorderHandoffService);
  });

  it('passes validated order lines once and returns independent copies', () => {
    expect(service.prepare([
      { productId: 'product-1', quantity: 2 },
      { productId: '', quantity: 3 },
      { productId: 'product-2', quantity: 0 },
    ])).toBe(true);

    const lines = service.consume();
    expect(lines).toEqual([{ productId: 'product-1', quantity: 2 }]);
    lines![0].quantity = 8;
    expect(service.consume()).toBeNull();
  });

  it('does not queue an empty or invalid order', () => {
    expect(service.prepare([
      { productId: 'product-1', quantity: Number.NaN },
    ])).toBe(false);
    expect(service.consume()).toBeNull();
  });
});
