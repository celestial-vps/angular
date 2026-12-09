import { AccountingJournal } from '../../features/admin/domain/models/accounting.models';
import { HrisEmployee } from '../../features/admin/domain/models/hris.models';
import { InventoryBalance } from '../../features/admin/domain/models/inventory.models';
import { RawMaterial } from '../../features/admin/domain/models/raw-material.models';
import { Product } from '../models/product.models';

export interface DataQualityIssue {
  severity: 'error' | 'warning';
  category: string;
  message: string;
}

function duplicateIssues(
  records: readonly { code: string; label: string }[],
  category: string,
  entity: string,
): DataQualityIssue[] {
  const grouped = new Map<string, string[]>();
  for (const record of records) {
    const key = record.code.trim().toLocaleLowerCase();
    if (!key) continue;
    grouped.set(key, [...(grouped.get(key) ?? []), record.label]);
  }
  return [...grouped.entries()]
    .filter(([, labels]) => labels.length > 1)
    .map(([code, labels]) => ({
      severity: 'error',
      category,
      message: `${entity} berkode "${code}" terduplikasi (${labels.join(', ')}).`,
    }));
}

export function buildDataQualityIssues(input: {
  products: readonly Product[];
  rawMaterials: readonly RawMaterial[];
  employees: readonly HrisEmployee[];
  balances: readonly InventoryBalance[];
  journals: readonly AccountingJournal[];
}): DataQualityIssue[] {
  const issues: DataQualityIssue[] = [
    ...duplicateIssues(input.products.map((item) => ({ code: item.sku, label: item.name })), 'SKU ganda', 'SKU produk'),
    ...duplicateIssues(input.rawMaterials.map((item) => ({ code: item.sku, label: item.name })), 'SKU ganda', 'SKU bahan baku'),
    ...duplicateIssues(input.employees.map((item) => ({ code: item.employeeCode, label: item.fullName })), 'Kode ganda', 'Kode karyawan'),
  ];

  for (const product of input.products) {
    const missing = [
      ['nama', product.name],
      ['SKU', product.sku],
      ['kategori', product.category],
      ['satuan', product.unit],
    ].filter(([, value]) => !String(value ?? '').trim()).map(([label]) => label);
    if (missing.length) issues.push({
      severity: 'warning',
      category: 'Data wajib kosong',
      message: `Produk ${product.id} belum memiliki ${missing.join(', ')}.`,
    });
  }

  for (const material of input.rawMaterials) {
    const missing = [
      ['nama', material.name],
      ['SKU', material.sku],
      ['kategori', material.category],
      ['satuan', material.unit],
    ].filter(([, value]) => !String(value ?? '').trim()).map(([label]) => label);
    if (missing.length) issues.push({
      severity: 'warning',
      category: 'Data wajib kosong',
      message: `Bahan baku ${material.id} belum memiliki ${missing.join(', ')}.`,
    });
  }

  for (const employee of input.employees) {
    const missing = [
      ['kode karyawan', employee.employeeCode],
      ['nama', employee.fullName],
      ['departemen', employee.department],
      ['jabatan', employee.jobTitle],
      ['tanggal mulai', employee.hireDate],
    ].filter(([, value]) => !String(value ?? '').trim()).map(([label]) => label);
    if (missing.length) issues.push({
      severity: 'warning',
      category: 'Data wajib kosong',
      message: `Karyawan ${employee.id} belum memiliki ${missing.join(', ')}.`,
    });
  }

  for (const balance of input.balances) {
    const onHand = Number(balance.onHand);
    if (Number.isFinite(onHand) && onHand < 0) issues.push({
      severity: 'error',
      category: 'Stok negatif',
      message: `${balance.sku} · ${balance.name} di lokasi ${balance.location.code} memiliki stok ${onHand}.`,
    });
  }

  for (const journal of input.journals) {
    const debit = journal.lines.reduce((sum, line) => sum + Math.round(Number(line.debit) * 100), 0);
    const credit = journal.lines.reduce((sum, line) => sum + Math.round(Number(line.credit) * 100), 0);
    if (!Number.isFinite(debit) || !Number.isFinite(credit) || debit !== credit) issues.push({
      severity: 'error',
      category: 'Jurnal tidak seimbang',
      message: `${journal.entryDate} · ${journal.description} (${journal.id}) memiliki selisih debit/kredit.`,
    });
  }

  return issues;
}
