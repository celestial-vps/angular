import { Equipment } from '../../features/admin/domain/models/equipment.models';
import { InventoryLoss } from '../../features/admin/domain/models/inventory-loss.models';
import { Purchase } from '../../features/admin/domain/models/purchase.models';
import { RawMaterial } from '../../features/admin/domain/models/raw-material.models';

type Numeric = number | string;

export type ApiRawMaterial = Omit<RawMaterial, 'stock' | 'reorderLevel' | 'unitCost'> & {
  stock: Numeric;
  reorderLevel: Numeric;
  unitCost: Numeric;
};

export type ApiPurchase = Omit<Purchase, 'total' | 'items'> & {
  total: Numeric;
  items: Array<
    Omit<Purchase['items'][number], 'quantity' | 'unitCost' | 'lineTotal'> & {
      quantity: Numeric;
      unitCost: Numeric;
      lineTotal: Numeric;
    }
  >;
};

export type ApiInventoryLoss = Omit<InventoryLoss, 'quantity' | 'unitCost' | 'totalCost'> & {
  quantity: Numeric;
  unitCost: Numeric;
  totalCost: Numeric;
};

export type ApiEquipment = Omit<Equipment, 'purchaseCost'> & { purchaseCost: Numeric };

export function normalizeRawMaterial(material: ApiRawMaterial): RawMaterial {
  return {
    ...material,
    stock: Number(material.stock),
    reorderLevel: Number(material.reorderLevel),
    unitCost: Number(material.unitCost),
  };
}

export function normalizePurchase(purchase: ApiPurchase): Purchase {
  return {
    ...purchase,
    total: Number(purchase.total),
    items: purchase.items.map((item) => ({
      ...item,
      quantity: Number(item.quantity),
      unitCost: Number(item.unitCost),
      lineTotal: Number(item.lineTotal),
    })),
  };
}

export function normalizeInventoryLoss(loss: ApiInventoryLoss): InventoryLoss {
  return {
    ...loss,
    quantity: Number(loss.quantity),
    unitCost: Number(loss.unitCost),
    totalCost: Number(loss.totalCost),
  };
}

export function normalizeEquipment(item: ApiEquipment): Equipment {
  return { ...item, purchaseCost: Number(item.purchaseCost) };
}
