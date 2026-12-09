import JsBarcode from 'jsbarcode';

export interface BarcodeLabel {
  title: string;
  code: string;
  detail?: string;
}

export function printBarcodeLabels(labels: BarcodeLabel[]): void {
  if (!labels.length) throw new Error('Pilih setidaknya satu label untuk dicetak.');

  const printWindow = window.open('', '_blank');
  if (!printWindow) throw new Error('Jendela cetak diblokir browser. Izinkan pop-up lalu coba lagi.');

  printWindow.opener = null;
  const { document } = printWindow;
  document.title = 'Label Barcode';
  const style = document.createElement('style');
  style.textContent = `
    @page { margin: 5mm; }
    body { margin: 0; font-family: Arial, sans-serif; color: #111; }
    main { display: grid; grid-template-columns: repeat(3, 50mm); gap: 3mm; }
    .barcode-label { box-sizing: border-box; width: 50mm; min-height: 28mm; padding: 2mm; border: 1px solid #bbb; text-align: center; break-inside: avoid; }
    .barcode-title { overflow: hidden; font-size: 10pt; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
    .barcode-detail { font-size: 8pt; }
    .barcode-label svg { display: block; max-width: 100%; margin: 0 auto; }
    @media screen { body { padding: 8mm; } }
  `;
  document.head.append(style);

  const main = document.createElement('main');
  for (const label of labels) {
    const code = label.code.trim();
    if (!code) {
      printWindow.close();
      throw new Error(`Barcode untuk "${label.title}" kosong.`);
    }

    const card = document.createElement('section');
    card.className = 'barcode-label';
    const title = document.createElement('div');
    title.className = 'barcode-title';
    title.textContent = label.title;
    const barcode = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const detail = document.createElement('div');
    detail.className = 'barcode-detail';
    detail.textContent = label.detail ?? code;
    try {
      JsBarcode(barcode, code, {
        format: 'CODE128',
        displayValue: false,
        height: 36,
        margin: 2,
        width: 2
      });
    } catch {
      printWindow.close();
      throw new Error(`Kode barcode "${code}" tidak dapat dibuat dengan format Code 128.`);
    }
    card.append(title, barcode, detail);
    main.append(card);
  }
  document.body.replaceChildren(main);
  printWindow.addEventListener('afterprint', () => printWindow.close(), { once: true });
  printWindow.focus();
  printWindow.setTimeout(() => printWindow.print(), 0);
}
