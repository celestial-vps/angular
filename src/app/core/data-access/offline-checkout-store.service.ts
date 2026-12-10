import { Injectable } from '@angular/core';
import { CheckoutRequest } from '../../shared/models/sales.models';
import { Product } from '../../shared/models/product.models';

export interface LocalOfflineCheckout {
  id: string;
  userId: string;
  idempotencyKey: string;
  sale: CheckoutRequest;
  productSnapshots?: Array<Omit<Product, 'costPrice'>>;
  status: 'queued' | 'payment_pending' | 'failed' | 'needs_review';
  error?: string;
  createdAt: string;
}

export interface ParkedCart {
  id: string;
  userId: string;
  name: string;
  items: Array<{ product: Product; quantity: number; serialNumbers: string[]; note?: string }>;
  warehouseId: string;
  customerId: string;
  discountAmount: number | null;
  tipAmount?: number | null;
  couponCode: string;
  loyaltyPoints: number;
  channel: 'in_store' | 'online' | 'phone' | 'marketplace';
  fulfillmentType: 'counter' | 'pickup' | 'delivery';
  recipientName: string;
  deliveryAddress: string;
  pickupLocation: string;
  createdAt: string;
  ownerName?: string;
}

export interface RecoverableCashierDraft {
  userId: string;
  savedAt: string;
  expiresAt: string;
  items: Array<{
    product: Omit<Product, 'costPrice'>;
    quantity: number;
    serialNumbers: string[];
    note?: string;
  }>;
  warehouseId: string;
  customerId: string;
  discountAmount: number | null;
  tipAmount?: number | null;
  couponCode: string;
  loyaltyPoints: number;
  channel: 'in_store' | 'online' | 'phone' | 'marketplace';
  fulfillmentType: 'counter' | 'pickup' | 'delivery';
}

@Injectable({ providedIn: 'root' })
export class OfflineCheckoutStore {
  private database?: Promise<IDBDatabase>;
  private readonly cashierDraftRetentionMs = 24 * 60 * 60 * 1000;

  async list(userId: string): Promise<LocalOfflineCheckout[]> {
    const database = await this.openDatabase();
    return new Promise((resolve, reject) => {
      const request = database.transaction('checkoutQueue', 'readonly')
        .objectStore('checkoutQueue').index('userId').getAll(userId);
      request.onsuccess = () => resolve((request.result as LocalOfflineCheckout[]).sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
      request.onerror = () => reject(request.error);
    });
  }

  async enqueue(
    userId: string,
    idempotencyKey: string,
    sale: CheckoutRequest,
    productSnapshots: Array<Omit<Product, 'costPrice'>> = [],
  ): Promise<void> {
    const database = await this.openDatabase();
    const record: LocalOfflineCheckout = {
      id: `${userId}:${idempotencyKey}`,
      userId,
      idempotencyKey,
      sale,
      productSnapshots,
      status: 'queued',
      createdAt: new Date().toISOString(),
    };
    await new Promise<void>((resolve, reject) => {
      const request = database.transaction('checkoutQueue', 'readwrite')
        .objectStore('checkoutQueue').put(record);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async update(id: string, changes: Partial<Pick<LocalOfflineCheckout, 'status' | 'error'>>): Promise<void> {
    const database = await this.openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction('checkoutQueue', 'readwrite');
      const store = transaction.objectStore('checkoutQueue');
      const get = store.get(id);
      get.onsuccess = () => {
        if (get.result) store.put({ ...get.result, ...changes });
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  }

  async listParkedCarts(userId: string): Promise<ParkedCart[]> {
    const database = await this.openDatabase();
    return new Promise((resolve, reject) => {
      const request = database.transaction('parkedCarts', 'readonly')
        .objectStore('parkedCarts').index('userId').getAll(userId);
      request.onsuccess = () => resolve(
        (request.result as ParkedCart[]).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      );
      request.onerror = () => reject(request.error);
    });
  }

  async saveParkedCart(cart: ParkedCart): Promise<void> {
    const database = await this.openDatabase();
    await new Promise<void>((resolve, reject) => {
      const request = database.transaction('parkedCarts', 'readwrite')
        .objectStore('parkedCarts').put(cart);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async deleteParkedCart(id: string): Promise<void> {
    const database = await this.openDatabase();
    await new Promise<void>((resolve, reject) => {
      const request = database.transaction('parkedCarts', 'readwrite')
        .objectStore('parkedCarts').delete(id);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async saveCashierDraft(
    userId: string,
    draft: Omit<RecoverableCashierDraft, 'userId' | 'savedAt' | 'expiresAt'>,
  ): Promise<void> {
    const now = Date.now();
    const record: RecoverableCashierDraft = {
      ...draft,
      userId,
      savedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + this.cashierDraftRetentionMs).toISOString(),
    };
    const database = await this.openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction('cashierDrafts', 'readwrite');
      transaction.objectStore('cashierDrafts').put(record);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error ?? new Error('Cashier draft save was aborted'));
    });
  }

  async getCashierDraft(userId: string): Promise<RecoverableCashierDraft | null> {
    const database = await this.openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction('cashierDrafts', 'readwrite');
      const store = transaction.objectStore('cashierDrafts');
      const request = store.get(userId);
      let draft: RecoverableCashierDraft | null = null;
      request.onsuccess = () => {
        const record = request.result as RecoverableCashierDraft | undefined;
        if (!record) return;
        const expiresAt = Date.parse(record.expiresAt);
        if (!Array.isArray(record.items) || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
          store.delete(userId);
          return;
        }
        draft = record;
      };
      transaction.oncomplete = () => resolve(draft);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error ?? new Error('Cashier draft read was aborted'));
    });
  }

  async deleteCashierDraft(userId: string): Promise<void> {
    const database = await this.openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction('cashierDrafts', 'readwrite');
      transaction.objectStore('cashierDrafts').delete(userId);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error ?? new Error('Cashier draft deletion was aborted'));
    });
  }

  private openDatabase(): Promise<IDBDatabase> {
    if (this.database) return this.database;
    this.database = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('Browser offline storage is unavailable'));
        return;
      }
      const request = indexedDB.open('retail-pos-offline', 3);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains('checkoutQueue')) {
          const store = database.createObjectStore('checkoutQueue', { keyPath: 'id' });
          store.createIndex('userId', 'userId', { unique: false });
        }
        if (!database.objectStoreNames.contains('parkedCarts')) {
          const store = database.createObjectStore('parkedCarts', { keyPath: 'id' });
          store.createIndex('userId', 'userId', { unique: false });
        }
        if (!database.objectStoreNames.contains('cashierDrafts')) {
          database.createObjectStore('cashierDrafts', { keyPath: 'userId' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return this.database;
  }
}
