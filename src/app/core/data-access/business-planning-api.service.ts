import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

export interface BusinessPlanningInput {
  name: string; branchId: string | null; baselineMonths: number; projectionMonths: number;
  fallbackMonthlyRevenue: number; fallbackMarginPct: number; monthlyFixedCost: number;
  monthlySalesGrowthPct: number; optimisticGrowthPct: number; conservativeGrowthPct: number;
  inflationPct: number; pricePassThroughPct: number; openDaysPerMonth: number;
  exchangeRateChangePct: number; importedCostSharePct: number; monthlyLaborCost: number; wageIncreasePct: number;
  supplierTransitionCost: number; monthlyLogisticsCost: number; logisticsIncreasePct: number;
  currentHoursPerDay: number; plannedHoursPerDay: number; hoursSalesElasticity: number;
  transactionsPerHourCapacity: number; averageBasket: number; targetUtilizationPct: number;
  startupCapital: number; rentDepositCapital: number; renovationCapital: number; equipmentCapital: number;
  initialInventoryCapital: number; licensingCapital: number; launchMarketingCapital: number; workingCapitalReserve: number;
  emergencyFundMonths: number; stressSalesDropPct: number; categoryMixShiftPct: number;
  reviewDueAt: string | null; plannedOpeningDate: string | null; openingBudget: number;
  monthlyHeadOfficeAllocation: number; supplierCostInflationPct: number | null;
  warehouseOrdersPerDay: number; staffCount: number; transactionsPerStaffPerHour: number;
  minimumMarginPct: number; targetMonthlyRevenue: number;
}

export interface BusinessScenario {
  id: string; name: string; branchId: string | null; periodStart: string;
  assumptions: BusinessPlanningInput;
  baseline: { fromMonths: number; monthlyRevenue: number; monthlyCostOfGoods: number; grossMarginPct: number; averageTransactions: number; observedMonths: number };
  projections: Array<{ key: string; label: string; monthlyGrowthPct: number; paybackMonth: number | null;
    months: Array<{ month: string; revenue: number; costOfGoods: number; operatingCost: number; fxCost: number; laborCost: number; logisticsCost: number; supplierTransitionCost: number; profit: number; cumulativeProfit: number }> }>;
  snapshot: { capacityMonthlyRevenue: number; targetMonthlyRevenue: number; targetCapacityUtilizationPct: number;
    estimatedBranchStartupCapital: number; hoursChangeRevenueFactor: number;
    emergencyFundEstimate: number; salesVolatilityMonthlyStdDev: number; staffMonthlyCapacityRevenue: number;
    warehouseMonthlyCapacityRevenue: number; currentWeightedCategoryMarginPct: number; optimizedProductMixMarginPct: number;
    productMixMarginLiftPct: number;
    categoryBreakEven: Array<{ branchName: string; category: string; monthlyRevenue: number; marginPct: number; allocatedFixedCost: number; breakEvenRevenue: number | null }>;
    productRevenueConcentration: Array<{ productName: string; sku: string; revenue: number; sharePct: number }>;
    lowMarginProducts: Array<{ name: string; sku: string; salePrice: number; costPrice: number; marginPct: number }>;
    baselineTrend: Array<{ month: string; revenue: number; costOfGoods: number }> };
  riskSummary: Array<{ level: 'warning' | 'high'; code: string; message: string }>;
  reviewDueAt: string | null; lastReviewedAt: string | null; reviewNote: string | null;
  plannedOpeningDate: string | null; actualOpeningDate: string | null; openingStage: string; actualStartupCapital: number | null;
  openingDateVarianceDays?: number | null; openingBudgetVariance?: number | null;
  createdAt: string;
}

export interface BusinessScenarioActuals {
  scenarioId: string;
  months: Array<{ month: string; projectedRevenue: number; projectedProfit: number; actualRevenue: number | null; actualCostOfGoods: number | null; revenueVariance: number | null }>;
}

interface Envelope<T> { message: string; data: T; }
const unwrap = <T>(response: Envelope<T> | T): T =>
  typeof response === 'object' && response !== null && 'message' in response && 'data' in response
    ? (response as Envelope<T>).data : response as T;

@Injectable({ providedIn: 'root' })
export class BusinessPlanningApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/business-planning/scenarios';

  list(): Observable<BusinessScenario[]> {
    return this.http.get<Envelope<BusinessScenario[]>>(this.baseUrl).pipe(map(unwrap));
  }

  create(input: BusinessPlanningInput): Observable<BusinessScenario> {
    return this.http.post<Envelope<BusinessScenario>>(this.baseUrl, input).pipe(map(unwrap));
  }

  compareActuals(id: string): Observable<BusinessScenarioActuals> {
    return this.http.get<Envelope<BusinessScenarioActuals>>(`${this.baseUrl}/${encodeURIComponent(id)}/actuals`).pipe(map(unwrap));
  }

  review(id: string, input: { reviewDueAt?: string | null; reviewNote?: string | null }): Observable<Pick<BusinessScenario, 'id' | 'reviewDueAt' | 'lastReviewedAt' | 'reviewNote'>> {
    return this.http.patch<Envelope<Pick<BusinessScenario, 'id' | 'reviewDueAt' | 'lastReviewedAt' | 'reviewNote'>>>(`${this.baseUrl}/${encodeURIComponent(id)}/review`, input).pipe(map(unwrap));
  }

  updateOpeningProgress(id: string, input: { openingStage: string; actualOpeningDate?: string | null; actualStartupCapital?: number | null; note?: string | null }): Observable<Pick<BusinessScenario, 'id' | 'openingStage' | 'plannedOpeningDate' | 'actualOpeningDate' | 'actualStartupCapital' | 'openingDateVarianceDays' | 'openingBudgetVariance'>> {
    return this.http.patch<Envelope<Pick<BusinessScenario, 'id' | 'openingStage' | 'plannedOpeningDate' | 'actualOpeningDate' | 'actualStartupCapital' | 'openingDateVarianceDays' | 'openingBudgetVariance'>>>(`${this.baseUrl}/${encodeURIComponent(id)}/opening-progress`, input).pipe(map(unwrap));
  }
}
