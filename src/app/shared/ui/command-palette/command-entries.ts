import { NavigationMenuGroup } from '../../../core/data-access/navigation-menu-api.service';
import { AdminNavigationGroup } from '../../navigation/admin-navigation-groups';

export interface CommandEntry { id: string; label: string; group: string; path: string; }

/** Pages every signed-in user can reach, regardless of role. */
export const COMMON_ENTRIES: readonly CommandEntry[] = [
  { id: 'common:notifications', label: 'Notifikasi', group: 'AKUN', path: '/notifications' },
  { id: 'common:account-security', label: 'Keamanan Akun', group: 'AKUN', path: '/account/security' },
];

export function entriesFromAdminGroups(groups: readonly AdminNavigationGroup[]): CommandEntry[] {
  return groups.flatMap((group) => group.items.map((item) => ({
    id: `admin:${item.path}`, label: item.label, group: group.label, path: item.path,
  })));
}

export function entriesFromRoleMenus(groups: readonly NavigationMenuGroup[]): CommandEntry[] {
  return groups.flatMap((group) => group.items
    .filter((item) => item.allowRead !== false)
    .map((item) => ({ id: `menu:${item.menuKey}`, label: item.label, group: group.label, path: item.path })));
}

export function mergeEntries(...lists: ReadonlyArray<readonly CommandEntry[]>): CommandEntry[] {
  const seen = new Set<string>();
  const result: CommandEntry[] = [];
  for (const entry of lists.flat()) {
    if (seen.has(entry.path)) continue;
    seen.add(entry.path);
    result.push(entry);
  }
  return result;
}

const normalize = (value: string): string => value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');

/** Every search word must appear in the label, group, or path. Label matches rank first. */
export function filterEntries(entries: readonly CommandEntry[], query: string, limit = 50): CommandEntry[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return entries.slice(0, limit);
  const scored: Array<{ entry: CommandEntry; score: number }> = [];
  for (const entry of entries) {
    const label = normalize(entry.label);
    const haystack = `${label} ${normalize(entry.group)} ${normalize(entry.path)}`;
    if (!words.every((word) => haystack.includes(word))) continue;
    const score = label.startsWith(words[0]) ? 0 : words.every((word) => label.includes(word)) ? 1 : 2;
    scored.push({ entry, score });
  }
  return scored.sort((a, b) => a.score - b.score).slice(0, limit).map((item) => item.entry);
}
