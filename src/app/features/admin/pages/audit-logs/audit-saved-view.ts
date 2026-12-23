import { SavedViewConfiguration } from '../../../../core/data-access/saved-views-api.service';
import { decodeDateRange, encodeDateRange, readChoice, readText } from '../../../../shared/utils/saved-view-values';

export interface AuditFilters { action: string; resourceType: string; outcome: string; from: string; to: string; }

const OUTCOMES = ['', 'success', 'failure'] as const;
const thirtyDaysBefore = (today: string): string => new Date(Date.parse(`${today}T00:00:00Z`) - 30 * 86_400_000).toISOString().slice(0, 10);

export function buildAuditViewConfiguration(filters: AuditFilters, today: string): SavedViewConfiguration {
  return {
    action: filters.action.trim(), resourceType: filters.resourceType.trim(), outcome: filters.outcome,
    ...encodeDateRange({ from: filters.from, to: filters.to }, today),
  };
}

export function parseAuditViewConfiguration(configuration: SavedViewConfiguration, today: string): AuditFilters {
  const range = decodeDateRange(configuration, today, { from: thirtyDaysBefore(today), to: today });
  return {
    action: readText(configuration, 'action'), resourceType: readText(configuration, 'resourceType'),
    outcome: readChoice(configuration, 'outcome', OUTCOMES, ''), ...range,
  };
}
