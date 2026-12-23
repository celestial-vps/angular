import { ApiCatalogDocument } from '../../../../core/data-access/platform-governance-api.service';
import { flattenCatalog } from './api-catalog-page';

const document: ApiCatalogDocument = {
  openapi: '3.1.0',
  info: { title: 'Test', version: '1', description: '' },
  paths: {
    '/platform/schema-drift': { get: { summary: 'Drift', 'x-permissions': ['admin'] } },
    '/pos/registers': {
      post: { summary: 'Create', requestBody: { content: { 'application/json': { example: { code: 'A' } } } } },
      get: { summary: 'List' },
      parameters: [] as never,
    },
  },
};

describe('flattenCatalog', () => {
  it('flattens operations, groups by first path segment, and sorts them', () => {
    const entries = flattenCatalog(document);
    expect(entries.map((entry) => entry.key)).toEqual(['get /platform/schema-drift', 'get /pos/registers', 'post /pos/registers']);
    expect(entries.map((entry) => entry.group)).toEqual(['platform', 'pos', 'pos']);
  });

  it('exposes the JSON request example and ignores non-HTTP keys', () => {
    const entries = flattenCatalog(document);
    expect(entries.find((entry) => entry.method === 'POST')?.example).toEqual({ code: 'A' });
    expect(entries.find((entry) => entry.method === 'GET' && entry.path === '/pos/registers')?.example).toBeNull();
    expect(entries.some((entry) => entry.method === 'PARAMETERS')).toBe(false);
  });
});
