import JsBarcode from 'jsbarcode';

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]!);
}

export interface ShippingLabelInput {
  orderId: string;
  packageId?: string;
  carrier: string;
  trackingNumber: string;
  recipientName: string;
  phone?: string | null;
  address: string;
  postalCode?: string | null;
  items: Array<{ name: string; quantity: number | string }>;
}

export function printShippingLabel(label: ShippingLabelInput): boolean {
  const labelWindow = window.open('', '_blank', 'popup,width=720,height=900');
  if (!labelWindow) return false;
  const items = label.items.map((item) =>
    `<li><span>${escapeHtml(item.name)}</span><strong>× ${escapeHtml(item.quantity)}</strong></li>`
  ).join('');
  labelWindow.document.open();
  labelWindow.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Label ${escapeHtml(label.trackingNumber)}</title><style>
    @page{size:100mm 150mm;margin:0}*{box-sizing:border-box}body{margin:0;padding:8mm;font:14px/1.35 Arial,sans-serif;color:#111}.label{width:84mm;min-height:134mm;border:1px solid #111;padding:5mm;display:flex;flex-direction:column;gap:4mm}.brand{font-weight:800;font-size:17px;letter-spacing:.04em}.meta{border-block:1px dashed #555;padding:3mm 0;display:flex;justify-content:space-between;gap:5mm}.tracking{font-weight:800;font-size:20px;letter-spacing:.08em;overflow-wrap:anywhere}.barcode{width:100%;height:22mm}.section-label{font-size:10px;font-weight:800;text-transform:uppercase;color:#444;letter-spacing:.12em}.recipient{font-weight:800;font-size:18px}.address{font-size:16px;overflow-wrap:anywhere}.items{margin:0;padding:0;list-style:none;border-top:1px solid #aaa}.items li{display:flex;justify-content:space-between;gap:4mm;padding:2mm 0;border-bottom:1px solid #ddd}.footer{margin-top:auto;border-top:1px dashed #555;padding-top:3mm;font-size:11px;color:#333}@media screen{body{background:#eee}.label{background:#fff;margin:10px auto;box-shadow:0 2px 15px #0002}}@media print{body{padding:0}.label{border:0}}
  </style></head><body><main class="label"><header><div class="brand">TOKO · PAKET</div><div class="meta"><span>${escapeHtml(label.carrier)}</span><span>${escapeHtml(label.packageId ? `Paket ${label.packageId.slice(0, 8)}` : 'Pengiriman')}</span></div><div class="section-label">Nomor resi</div><div class="tracking">${escapeHtml(label.trackingNumber)}</div><svg class="barcode" id="tracking-barcode" aria-label="Barcode nomor resi"></svg></header><section><div class="section-label">Penerima</div><div class="recipient">${escapeHtml(label.recipientName)}</div>${label.phone ? `<div>${escapeHtml(label.phone)}</div>` : ''}<div class="address">${escapeHtml(label.address)}</div>${label.postalCode ? `<strong>Kode pos ${escapeHtml(label.postalCode)}</strong>` : ''}</section><section><div class="section-label">Isi paket</div><ul class="items">${items}</ul></section><footer class="footer">Pesanan ${escapeHtml(label.orderId)}</footer></main></body></html>`);
  labelWindow.document.close();
  try {
    const barcode = labelWindow.document.getElementById('tracking-barcode') as SVGElement | null;
    if (barcode) JsBarcode(barcode, label.trackingNumber, { format: 'CODE128', displayValue: false, height: 56, margin: 0, width: 2 });
  } catch {
    labelWindow.close();
    return false;
  }
  labelWindow.addEventListener('afterprint', () => labelWindow.close(), { once: true });
  labelWindow.focus();
  labelWindow.setTimeout(() => labelWindow.print(), 0);
  return true;
}

