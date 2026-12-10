import { Injectable } from '@angular/core';
import { InventoryScanResult, InventoryStocktakeSubmission } from '../../features/admin/domain/models/inventory.models';

export interface OfflineStocktake {
  id: string;
  userId: string;
  idempotencyKey: string;
  payload: InventoryStocktakeSubmission & { idempotencyKey: string };
  error?: string;
  createdAt: string;
}

export interface OfflinePurchaseReceipt {
  id: string;
  userId: string;
  idempotencyKey: string;
  purchaseOrderId: string;
  payload: {
    idempotencyKey: string;
    landedCostAmount?: string;
    dueDate?: string;
    evidenceUrls?: string[];
    lines: Array<{
      purchaseOrderLineId: string;
      quantity: string;
      lotNumber?: string;
      expiryDate?: string;
      serialNumbers?: string[];
    }>;
  };
  error?: string;
  createdAt: string;
}

interface CachedInventoryScan {
  id: string;
  userId: string;
  warehouseId: string;
  code: string;
  item: InventoryScanResult;
}

@Injectable({ providedIn: 'root' })
export class InventoryOfflineStoreService {
  private database?: Promise<IDBDatabase>;

  async listStocktakes(userId: string): Promise<OfflineStocktake[]> {
    const database = await this.openDatabase();
    return new Promise((resolve, reject) => {
      const request = database.transaction('stocktakeQueue', 'readonly')
        .objectStore('stocktakeQueue').index('userId').getAll(userId);
      request.onsuccess = () => resolve(
        (request.result as OfflineStocktake[]).sort((left, right) => left.createdAt.localeCompare(right.createdAt)),
      );
      request.onerror = () => reject(request.error);
    });
  }

  async enqueueStocktake(userId: string, payload: InventoryStocktakeSubmission & { idempotencyKey: string }): Promise<void> {
    const database = await this.openDatabase();
    const record: OfflineStocktake = {
      id: `${userId}:${payload.idempotencyKey}`,
      userId,
      idempotencyKey: payload.idempotencyKey,
      payload,
      createdAt: new Date().toISOString(),
    };
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction('stocktakeQueue', 'readwrite');
      transaction.objectStore('stocktakeQueue').put(record);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  async updateStocktakeError(id: string, error: string): Promise<void> {
    const database = await this.openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction('stocktakeQueue', 'readwrite');
      const store = transaction.objectStore('stocktakeQueue');
      const request = store.get(id);
      request.onsuccess = () => {
        if (request.result) store.put({ ...request.result, error });
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  async removeStocktake(id: string): Promise<void> {
    const database = await this.openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction('stocktakeQueue', 'readwrite');
      transaction.objectStore('stocktakeQueue').delete(id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  async listPurchaseReceipts(userId: string): Promise<OfflinePurchaseReceipt[]> {
    const database = await this.openDatabase();
    return new Promise((resolve, reject) => {
      const request = database.transaction('purchaseReceiptQueue', 'readonly')
        .objectStore('purchaseReceiptQueue').index('userId').getAll(userId);
      request.onsuccess = () => resolve(
        (request.result as OfflinePurchaseReceipt[]).sort((left, right) => left.createdAt.localeCompare(right.createdAt)),
      );
      request.onerror = () => reject(request.error);
    });
  }

  async enqueuePurchaseReceipt(
    userId: string,
    purchaseOrderId: string,
    payload: OfflinePurchaseReceipt['payload'],
  ): Promise<void> {
    const database = await this.openDatabase();
    const record: OfflinePurchaseReceipt = {
      id: `${userId}:${payload.idempotencyKey}`,
      userId,
      purchaseOrderId,
      idempotencyKey: payload.idempotencyKey,
      payload,
      createdAt: new Date().toISOString(),
    };
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction('purchaseReceiptQueue', 'readwrite');
      transaction.objectStore('purchaseReceiptQueue').put(record);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  async updatePurchaseReceiptError(id: string, error: string): Promise<void> {
    const database = await this.openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction('purchaseReceiptQueue', 'readwrite');
      const store = transaction.objectStore('purchaseReceiptQueue');
      const request = store.get(id);
      request.onsuccess = () => {
        if (request.result) store.put({ ...request.result, error });
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  async removePurchaseReceipt(id: string): Promise<void> {
    const database = await this.openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction('purchaseReceiptQueue', 'readwrite');
      transaction.objectStore('purchaseReceiptQueue').delete(id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  async cacheScan(userId: string, warehouseId: string, code: string, item: InventoryScanResult): Promise<void> {
    const database = await this.openDatabase();
    const normalizedCode = code.trim().toUpperCase();
    const record: CachedInventoryScan = {
      id: `${userId}:${warehouseId}:${normalizedCode}`,
      userId,
      warehouseId,
      code: normalizedCode,
      item,
    };
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction('scanCache', 'readwrite');
      transaction.objectStore('scanCache').put(record);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  async getCachedScan(userId: string, warehouseId: string, code: string): Promise<InventoryScanResult | null> {
    const database = await this.openDatabase();
    const id = `${userId}:${warehouseId}:${code.trim().toUpperCase()}`;
    return new Promise((resolve, reject) => {
      const request = database.transaction('scanCache', 'readonly')
        .objectStore('scanCache').get(id);
      request.onsuccess = () => resolve((request.result as CachedInventoryScan | undefined)?.item ?? null);
      request.onerror = () => reject(request.error);
    });
  }

  private openDatabase(): Promise<IDBDatabase> {
    if (this.database) return this.database;
    this.database = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('Browser offline storage is unavailable'));
        return;
      }
      const request = indexedDB.open('retail-pos-inventory-offline', 2);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains('stocktakeQueue')) {
          const queue = database.createObjectStore('stocktakeQueue', { keyPath: 'id' });
          queue.createIndex('userId', 'userId', { unique: false });
        }
        if (!database.objectStoreNames.contains('scanCache')) {
          database.createObjectStore('scanCache', { keyPath: 'id' });
        }
        if (!database.objectStoreNames.contains('purchaseReceiptQueue')) {
          const receipts = database.createObjectStore('purchaseReceiptQueue', { keyPath: 'id' });
          receipts.createIndex('userId', 'userId', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return this.database;
  }
}
