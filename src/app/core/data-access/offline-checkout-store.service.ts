import { Injectable } from '@angular/core';
import { CheckoutRequest } from '../../shared/models/sales.models';

export interface LocalOfflineCheckout {
  id: string;
  userId: string;
  idempotencyKey: string;
  sale: CheckoutRequest;
  status: 'queued' | 'payment_pending' | 'failed' | 'needs_review';
  error?: string;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class OfflineCheckoutStore {
  private database?: Promise<IDBDatabase>;

  async list(userId: string): Promise<LocalOfflineCheckout[]> {
    const database = await this.openDatabase();
    return new Promise((resolve, reject) => {
      const request = database.transaction('checkoutQueue', 'readonly')
        .objectStore('checkoutQueue').index('userId').getAll(userId);
      request.onsuccess = () => resolve((request.result as LocalOfflineCheckout[]).sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
      request.onerror = () => reject(request.error);
    });
  }

  async enqueue(userId: string, idempotencyKey: string, sale: CheckoutRequest): Promise<void> {
    const database = await this.openDatabase();
    const record: LocalOfflineCheckout = {
      id: `${userId}:${idempotencyKey}`,
      userId,
      idempotencyKey,
      sale,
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

  private openDatabase(): Promise<IDBDatabase> {
    if (this.database) return this.database;
    this.database = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('Browser offline storage is unavailable'));
        return;
      }
      const request = indexedDB.open('retail-pos-offline', 1);
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore('checkoutQueue', { keyPath: 'id' });
        store.createIndex('userId', 'userId', { unique: false });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return this.database;
  }
}
