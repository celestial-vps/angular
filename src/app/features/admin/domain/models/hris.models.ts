export interface HrisPage<T> {
  data: T[];
  pagination: { page: number; limit: number; total: number };
}

export interface HrisEmployee {
  id: string;
  userId: string | null;
  employeeCode: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  department: string;
  jobTitle: string;
  employmentType: 'permanent' | 'contract' | 'part_time' | 'intern';
  hireDate: string;
  status: 'active' | 'inactive' | 'terminated';
  monthlyBaseSalary: string | number;
  monthlyFixedAllowance: string | number;
  taxStatus: 'TK0' | 'TK1' | 'TK2' | 'TK3' | 'K0' | 'K1' | 'K2' | 'K3';
  bpjsHealthMember: boolean;
  bpjsEmploymentMember: boolean;
  bpjsWorkRiskClass: number;
  annualLeaveDays: string | number;
}

export interface HrisShift {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  graceMinutes: number;
  active: boolean;
}

export interface HrisAttendance {
  id: string;
  employeeId: string;
  attendanceDate: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  status: 'present' | 'late' | 'absent' | 'leave' | 'off';
  source: 'self_service' | 'admin' | 'import';
  employee?: Pick<HrisEmployee, 'id' | 'employeeCode' | 'fullName' | 'department'>;
  shiftAssignment?: { shift?: Pick<HrisShift, 'name' | 'startTime' | 'endTime'> };
}

export interface HrisLeavePolicy {
  id: string;
  code: string;
  name: string;
  annualQuotaDays: string | number;
  paid: boolean;
  active: boolean;
}

export interface HrisLeaveRequest {
  id: string;
  employeeId: string;
  policyId: string;
  startDate: string;
  endDate: string;
  requestedDays: string | number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  decisionNote?: string | null;
  employee?: Pick<HrisEmployee, 'id' | 'employeeCode' | 'fullName' | 'department'>;
  policy?: HrisLeavePolicy;
}

export interface HrisOvertimeRequest {
  id: string;
  employeeId: string;
  workDate: string;
  hours: string | number;
  multiplier: string | number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  employee?: Pick<HrisEmployee, 'id' | 'employeeCode' | 'fullName' | 'department'>;
}

export interface HrisPayrollRules {
  id: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  bpjsHealthEmployeeRate: string | number;
  bpjsHealthEmployerRate: string | number;
  bpjsHealthWageCap: string | number;
  bpjsJhtEmployeeRate: string | number;
  bpjsJhtEmployerRate: string | number;
  bpjsJpEmployeeRate: string | number;
  bpjsJpEmployerRate: string | number;
  bpjsJpWageCap: string | number;
  bpjsJkkEmployerRate: string | number;
  bpjsJkmEmployerRate: string | number;
  pph21PtkpByStatus: Record<string, number>;
  pph21Brackets: Array<{ upTo: number | null; rate: number }>;
}

export interface HrisPayrollLine {
  id: string;
  employeeId: string;
  baseSalary: string | number;
  fixedAllowance: string | number;
  overtimePay: string | number;
  unpaidAbsenceDeduction: string | number;
  pph21: string | number;
  bpjsHealthEmployee: string | number;
  bpjsJhtEmployee: string | number;
  bpjsJpEmployee: string | number;
  bpjsEmployerTotal: string | number;
  grossPay: string | number;
  netPay: string | number;
  details: Record<string, unknown>;
  employee?: Pick<HrisEmployee, 'id' | 'employeeCode' | 'fullName' | 'department'>;
  run?: { id: string; payrollMonth: string; approvedAt: string };
}

export interface HrisPayrollRun {
  id: string;
  payrollMonth: string;
  status: 'draft' | 'approved' | 'void';
  employeeCount: number;
  grossTotal: string | number;
  deductionTotal: string | number;
  netTotal: string | number;
  preparedBy: string;
  approvedBy: string | null;
  lines?: HrisPayrollLine[];
}

export interface HrisKpiMetric {
  name: string;
  target: number;
  actual: number;
  weight: number;
}

export interface HrisKpiReview {
  id: string;
  employeeId: string;
  periodStart: string;
  periodEnd: string;
  metrics: HrisKpiMetric[];
  score: string | number;
  managerComment: string | null;
  status: 'draft' | 'submitted' | 'approved';
  employee?: Pick<HrisEmployee, 'id' | 'employeeCode' | 'fullName' | 'department'>;
}

export interface HrisJobOpening {
  id: string;
  title: string;
  department: string;
  employmentType: HrisEmployee['employmentType'];
  description: string;
  status: 'open' | 'paused' | 'closed';
  openingDate: string;
  closingDate: string | null;
}

export interface HrisCandidate {
  id: string;
  openingId: string | null;
  fullName: string;
  email: string;
  phone: string | null;
  source: string | null;
  stage: 'applied' | 'screening' | 'interview' | 'offer' | 'hired' | 'rejected';
  notes: string | null;
  appliedAt: string;
  opening?: Pick<HrisJobOpening, 'id' | 'title' | 'department'> | null;
}

export interface HrisLifecycleTask {
  id: string;
  employeeId: string;
  lifecycleType: 'onboarding' | 'offboarding';
  taskName: string;
  dueDate: string | null;
  status: 'pending' | 'in_progress' | 'completed' | 'skipped';
  notes: string | null;
  employee?: Pick<HrisEmployee, 'id' | 'employeeCode' | 'fullName' | 'department'>;
}

export interface HrisEmployeeDocument {
  id: string;
  employeeId: string;
  category: string;
  title: string;
  storageKey: string;
  originalFileName: string | null;
  contentType: string | null;
  fileSize: number | null;
  issueDate: string | null;
  expiryDate: string | null;
  status: 'active' | 'archived';
  employee?: Pick<HrisEmployee, 'id' | 'employeeCode' | 'fullName' | 'department'>;
}

export interface HrisTrainingProgram {
  id: string;
  title: string;
  description: string | null;
  provider: string | null;
  startDate: string;
  endDate: string | null;
  mandatory: boolean;
  active: boolean;
}

export interface HrisTrainingEnrollment {
  id: string;
  programId: string;
  employeeId: string;
  status: 'planned' | 'in_progress' | 'completed' | 'cancelled';
  score: string | number | null;
  completionDate: string | null;
  notes: string | null;
  program?: Pick<HrisTrainingProgram, 'id' | 'title' | 'provider'>;
  employee?: Pick<HrisEmployee, 'id' | 'employeeCode' | 'fullName' | 'department'>;
}

export interface HrisReportSummary {
  employees: Record<string, number>;
  attendanceLast30Days: Record<string, number>;
  leaveRequests: Record<string, number>;
  candidates: Record<string, number>;
  trainingEnrollments: Record<string, number>;
  approvedPayroll: Array<{
    payrollMonth: string;
    employeeCount: number;
    grossTotal: number;
    deductionTotal: number;
    netTotal: number;
  }>;
}

export interface HrisApproval {
  id: string;
  type: 'leave' | 'overtime' | 'payroll' | 'kpi';
  title: string;
  subject: string;
  summary: string;
  createdAt: string;
}

export interface HrisAuditLog {
  id: string;
  userId: string | null;
  actorRole: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  method: string;
  path: string;
  statusCode: number;
  outcome: string;
  createdAt: string;
}

export interface HrisOrgUnit {
  id: string;
  code: string;
  name: string;
  parentId: string | null;
  managerEmployeeId: string | null;
  active: boolean;
  parent?: Pick<HrisOrgUnit, 'id' | 'code' | 'name'> | null;
  manager?: Pick<HrisEmployee, 'id' | 'employeeCode' | 'fullName'> | null;
}

export interface HrisPosition {
  id: string;
  code: string;
  title: string;
  grade: string | null;
  description: string | null;
  active: boolean;
}

export interface HrisEmployeeAssignment {
  id: string;
  employeeId: string;
  orgUnitId: string;
  positionId: string;
  managerEmployeeId: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  employee?: Pick<HrisEmployee, 'id' | 'employeeCode' | 'fullName' | 'department'>;
  orgUnit?: Pick<HrisOrgUnit, 'id' | 'code' | 'name'>;
  position?: Pick<HrisPosition, 'id' | 'code' | 'title' | 'grade'>;
  manager?: Pick<HrisEmployee, 'id' | 'employeeCode' | 'fullName'> | null;
}

export interface HrisOrgStructure {
  orgUnits: HrisOrgUnit[];
  positions: HrisPosition[];
  assignments: HrisEmployeeAssignment[];
}

export interface HrisLeaveBalance {
  employee: Pick<HrisEmployee, 'id' | 'employeeCode' | 'fullName' | 'department'>;
  policies: Array<{ policyId: string; policyName: string; quota: number | null; used: number; remaining: number | null }>;
}

export interface HrisExpenseClaim {
  id: string;
  employeeId: string;
  category: string;
  amount: string | number;
  expenseDate: string;
  description: string;
  receiptStorageKey: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'paid';
  decisionNote: string | null;
  employee?: Pick<HrisEmployee, 'id' | 'employeeCode' | 'fullName' | 'department'>;
}

export interface HrisKpiTemplate {
  id: string;
  name: string;
  department: string | null;
  jobTitle: string | null;
  metrics: Array<{ name: string; target: number; weight: number }>;
  active: boolean;
}

export interface HrisDevelopmentPlan {
  id: string;
  employeeId: string;
  title: string;
  objective: string;
  action: string;
  dueDate: string | null;
  status: 'planned' | 'in_progress' | 'completed' | 'cancelled';
  managerNote: string | null;
  employee?: Pick<HrisEmployee, 'id' | 'employeeCode' | 'fullName' | 'department'>;
}

export interface HrisPayrollComponent {
  id: string;
  employeeId: string;
  name: string;
  componentType: 'earning' | 'deduction';
  amount: string | number;
  taxable: boolean;
  includedInBpjsBase: boolean;
  effectiveFrom: string;
  effectiveTo: string | null;
  active: boolean;
  employee?: Pick<HrisEmployee, 'id' | 'employeeCode' | 'fullName' | 'department'>;
}

export interface HrisPayrollTaxReportRow {
  payrollMonth: string;
  employeeCount: number;
  pph21: number;
  bpjsEmployee: number;
  bpjsEmployer: number;
}
