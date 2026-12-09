import { printBarcodeLabels } from './barcode-label-print';

describe('printBarcodeLabels', () => {
  afterEach(() => vi.restoreAllMocks());

  it('reports when the browser blocks the print window', () => {
    vi.spyOn(window, 'open').mockReturnValue(null);

    expect(() => printBarcodeLabels([{ title: 'Produk', code: 'SKU-1' }]))
      .toThrow('Jendela cetak diblokir browser. Izinkan pop-up lalu coba lagi.');
  });

  it('rejects empty label batches', () => {
    expect(() => printBarcodeLabels([])).toThrow('Pilih setidaknya satu label untuk dicetak.');
  });

  it('renders Code 128 barcodes and inserts label text as text', () => {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    const printWindow = frame.contentWindow;
    expect(printWindow).not.toBeNull();
    vi.spyOn(printWindow!, 'focus').mockImplementation(() => {});
    vi.spyOn(printWindow!, 'print').mockImplementation(() => {});
    vi.spyOn(window, 'open').mockReturnValue(printWindow);

    printBarcodeLabels([{
      title: '<script>Nama</script>',
      code: 'SKU-123',
      detail: 'R-01'
    }]);

    const printDocument = frame.contentDocument;
    expect(printDocument?.querySelector('svg rect')).not.toBeNull();
    expect(printDocument?.querySelector('.barcode-title')?.textContent).toBe('<script>Nama</script>');
    expect(printDocument?.querySelector('.barcode-title script')).toBeNull();
    frame.remove();
  });
});
