import Decimal from 'decimal.js';

export type SalaryType = 'monthly' | 'daily';
export type PaymentType = 'salary' | 'advance' | 'extra' | 'adjustment';
export type AttendanceStatus = 'P' | 'WO' | 'A' | 'L' | 'UL' | 'OT' | '';
export type OTRateType = 'per_day' | 'per_hour';
export type HRAMode = 'auto' | 'manual';

export interface Department {
  id: string;
  name: string;
  createdAt: string;
}

// Extended Employee with Salary Structure
export interface Employee {
  id: string;
  empCode: string;
  name: string;
  mobile: string;
  departmentId: string;
  salaryType: SalaryType;
  joinDate: string;
  active: boolean;
  createdAt: string;
  // Statutory eligibility
  epfApplicable?: boolean;
  uanNumber?: string;
  esiApplicable?: boolean;
  esiNumber?: string;
}

// Salary Structure (stored in salary_history with extended fields)
export interface SalaryHistory {
  id: string;
  empId: string;
  salaryAmount: string; // Decimal string (for legacy - total monthly or daily rate)
  effectiveFrom: string;
  createdAt: string;
  // Extended salary structure
  basicMonthly?: string;
  daMonthly?: string;
  otherAllowance?: string;
  hraMode?: HRAMode;
  hraAmount?: string; // Only used if hraMode is 'manual'
  otRate?: string;
  otRateType?: OTRateType;
}

// Daily Attendance Record
export interface DailyAttendance {
  id: string;
  empId: string;
  date: string; // YYYY-MM-DD format
  status: AttendanceStatus;
  remark?: string;
}

// Monthly Attendance Summary (computed from daily records)
export interface Attendance {
  id: string;
  empId: string;
  month: string; // YYYY-MM format
  dutyDays: number;
  offDays: number;
  otDays: number;
  daysInMonth: number;
  absentDays: number;
  payableDays: number;
  leaveDays: number;
  unpaidLeaveDays: number;
  locked: boolean;
  // Store daily data as JSON for the register view
  dailyData?: Record<number, { status: AttendanceStatus; remark?: string }>;
  // Monthly remarks
  remark?: string;
}

export interface Payment {
  id: string;
  empId: string;
  paymentDate: string;
  salaryMonth: string;
  type: PaymentType;
  amount: string; // Decimal string
  remark: string;
  createdAt: string;
}

// Extended Monthly Summary with full salary breakdown
export interface MonthlySummary {
  id: string;
  empId: string;
  month: string;
  earned: string; // Decimal string - Total gross
  advance: string;
  extra: string;
  paid: string;
  balance: string;
  locked: boolean;
  // Detailed breakdown (stored snapshot)
  basicEarned?: string;
  daEarned?: string;
  hraEarned?: string;
  otAmount?: string;
  grossSalary?: string;
  pfDeduction?: string;
  esiDeduction?: string;
  otherDeduction?: string;
  netSalary?: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  action: string;
  details: string;
}

export interface CompanySettings {
  name: string;
  address: string;
  phone: string;
  email: string;
  // Payslip customization
  payslipTitle?: string;
  showLogo?: boolean;
  showSignature?: boolean;
  authorizedSignatory?: string;
  footerNote?: string;
  // Rounding options
  roundingMethod?: 'none' | 'round' | 'floor' | 'ceil';
  roundingPrecision?: number; // 0 = nearest rupee, 1 = nearest 10, 2 = nearest 100
  // Statutory percentages (configurable)
  pfPercentage?: number; // Default 12
  esiPercentage?: number; // Default 0.75
  // Backup settings
  autoBackup?: boolean;
  backupLocation?: string;
}

// Calculated salary breakdown (not stored, computed on demand)
export interface SalaryBreakdown {
  basicMonthly: Decimal;
  daMonthly: Decimal;
  otherAllowance: Decimal;
  hraMode: HRAMode;
  hraManualAmount: Decimal;
  otRate: Decimal;
  otRateType: OTRateType;
  daysInMonth: number;
  paidDays: number;
  otDays: number;
  // Calculated earnings
  basicEarned: Decimal;
  daEarned: Decimal;
  hraEarned: Decimal;
  otAmount: Decimal;
  grossSalary: Decimal;
  // Deductions
  pfWage: Decimal;
  pfDeduction: Decimal;
  esiDeduction: Decimal;
  totalDeduction: Decimal;
  netSalary: Decimal;
  // Flags
  epfApplicable: boolean;
  esiApplicable: boolean;
}

export interface DashboardStats {
  totalPayable: Decimal;
  totalPaid: Decimal;
  totalPending: Decimal;
  pendingEmployees: Array<{
    employee: Employee;
    pendingAmount: Decimal;
  }>;
  monthlyExpenses: Array<{
    month: string;
    amount: number;
  }>;
}
