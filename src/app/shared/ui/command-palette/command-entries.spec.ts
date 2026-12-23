import { ADMIN_NAVIGATION_GROUPS } from '../../navigation/admin-navigation-groups';
import { CommandEntry, entriesFromAdminGroups, entriesFromRoleMenus, filterEntries, mergeEntries } from './command-entries';

const entries: CommandEntry[] = [
  { id: '1', label: 'Pencarian Global', group: 'DATA MASTER', path: '/admin/search' },
  { id: '2', label: 'Stok & Multi-Gudang', group: 'PERSEDIAAN & GUDANG', path: '/admin/inventory' },
  { id: '3', label: 'Replenishment & Draf PO', group: 'PERSEDIAAN & GUDANG', path: '/admin/inventory-replenishment' },
  { id: '4', label: 'Log Audit Aplikasi', group: 'KUALITAS & IMPOR', path: '/admin/audit-logs' },
];

describe('command palette entries', () => {
  it('returns the first entries when the query is empty', () => {
    expect(filterEntries(entries, '  ')).toEqual(entries);
    expect(filterEntries(entries, '', 2)).toHaveLength(2);
  });

  it('requires every word to match and ranks label prefixes first', () => {
    expect(filterEntries(entries, 'gudang').map((entry) => entry.id)).toEqual(['2', '3']);
    expect(filterEntries(entries, 'persediaan draf').map((entry) => entry.id)).toEqual(['3']);
    expect(filterEntries(entries, 'inventory').map((entry) => entry.id)).toEqual(['2', '3']);
    expect(filterEntries(entries, 'rep')[0].id).toBe('3');
    expect(filterEntries(entries, 'tidak ada')).toEqual([]);
  });

  it('ignores case and accents', () => {
    expect(filterEntries(entries, 'PENCARIAN')[0].id).toBe('1');
    expect(filterEntries([{ id: 'x', label: 'Café', group: 'G', path: '/x' }], 'cafe')).toHaveLength(1);
  });

  it('flattens admin groups and drops duplicate paths when merging', () => {
    const admin = entriesFromAdminGroups(ADMIN_NAVIGATION_GROUPS);
    expect(admin.length).toBeGreaterThan(20);
    expect(admin.some((entry) => entry.path === '/admin/governance-center')).toBe(true);
    const merged = mergeEntries(admin, [{ id: 'dup', label: 'Dup', group: 'X', path: '/admin/search' }]);
    expect(merged.filter((entry) => entry.path === '/admin/search')).toHaveLength(1);
  });

  it('skips role menu items the user cannot read', () => {
    const result = entriesFromRoleMenus([{
      groupKey: 'g', label: 'GRUP', sortOrder: 1, collapsible: true,
      items: [
        { menuKey: 'a', label: 'A', path: '/a', icon: '', allowRead: true },
        { menuKey: 'b', label: 'B', path: '/b', icon: '', allowRead: false },
        { menuKey: 'c', label: 'C', path: '/c', icon: '' },
      ],
    }]);
    expect(result.map((entry) => entry.path)).toEqual(['/a', '/c']);
  });
});
