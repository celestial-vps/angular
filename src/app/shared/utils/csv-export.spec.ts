import { serializeCsv } from './csv-export';

describe('serializeCsv', () => {
  it('quotes CSV values and neutralizes spreadsheet formulas in text fields', () => {
    const csv = serializeCsv([
      { name: 'Customer, "A"', note: '=HYPERLINK("https://example.test")', amount: 25 },
    ]);

    expect(csv).toBe(
      '\uFEFF"name","note","amount"\r\n"Customer, ""A""","\'=HYPERLINK(""https://example.test"")","25"',
    );
  });

  it('rejects empty rows instead of generating an unusable file', () => {
    expect(() => serializeCsv([])).toThrow('Cannot export an empty CSV report.');
  });
});
