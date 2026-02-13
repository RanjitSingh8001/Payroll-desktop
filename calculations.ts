import Decimal from 'decimal.js';
import { format, getDaysInMonth } from 'date-fns';
import { Employee, SalaryHistory, Attendance, SalaryBreakdown } from '../types';
import * as db from '../db/database';

// Configure Decimal.js for financial calculations
Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

// Global rounding settings
let globalRoundingMethod: 'none' | 'round' | 'floor' | 'ceil' = 'round';
let globalRoundingPrecision: number = 1; // Default to ₹1 (nearest rupee)

// Global statutory percentages (can be configured in settings)
let globalPfPercentage: number = 12; // Default 12%
let globalEsiPercentage: number = 0.75; // Default 0.75%

// Set global statutory percentages
export function setStatutoryPercentages(pfPercent: number, esiPercent: number) {
  globalPfPercentage = pfPercent;
  globalEsiPercentage = esiPercent;
}

// Get current statutory percentages
export function getStatutoryPercentages() {
  return { pfPercentage: globalPfPercentage, esiPercentage: globalEsiPercentage };
}

// Set global rounding settings
export function setGlobalRounding(method: 'none' | 'round' | 'floor' | 'ceil', precision: number) {
  globalRoundingMethod = method;
  globalRoundingPrecision = precision;
}

// Get current rounding settings
export function getGlobalRounding() {
  return { method: globalRoundingMethod, precision: globalRoundingPrecision };
}

// Load rounding and statutory settings from database
export async function loadRoundingSettings() {
  try {
    const settings = await db.getSettings();
    if (settings) {
      globalRoundingMethod = settings.roundingMethod || 'round';
      // Convert precision index to actual value: 0=1, 1=10, 2=100
      // Default is 0 which means ₹1 (nearest rupee)
      const precisionIndex = settings.roundingPrecision ?? 0;
      globalRoundingPrecision = precisionIndex === 0 ? 1 : precisionIndex === 1 ? 10 : 100;
      
      // Load statutory percentages
      globalPfPercentage = settings.pfPercentage ?? 12;
      globalEsiPercentage = settings.esiPercentage ?? 0.75;
    }
  } catch (e) {
    console.log('Using default rounding settings');
  }
}

// Apply rounding to any amount based on global settings
export function applyRounding(value: Decimal | number | string): Decimal {
  const decimalValue = new Decimal(value);
  
  if (globalRoundingMethod === 'none') {
    return decimalValue.toDecimalPlaces(2);
  }
  
  const divisor = new Decimal(globalRoundingPrecision);
  const divided = decimalValue.dividedBy(divisor);
  
  let rounded: Decimal;
  switch (globalRoundingMethod) {
    case 'round':
      rounded = divided.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
      break;
    case 'floor':
      rounded = divided.toDecimalPlaces(0, Decimal.ROUND_FLOOR);
      break;
    case 'ceil':
      rounded = divided.toDecimalPlaces(0, Decimal.ROUND_CEIL);
      break;
    default:
      rounded = divided;
  }
  
  return rounded.times(divisor);
}

// Round a raw amount (use this for all financial calculations)
export function roundAmount(value: Decimal | number | string): Decimal {
  return applyRounding(value);
}

// Format currency with rounding applied
export function formatCurrency(value: Decimal | string | number, applyRound: boolean = true): string {
  let decimal = new Decimal(value);
  if (applyRound) {
    decimal = applyRounding(decimal);
  }
  return `₹${decimal.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

// Format currency without rounding (for showing exact amounts in some cases)
export function formatCurrencyExact(value: Decimal | string | number): string {
  const decimal = new Decimal(value);
  return `₹${decimal.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

export function parseDecimal(value: string | number): Decimal {
  return new Decimal(value || 0);
}

export function getDaysInMonthFromString(monthStr: string): number {
  const [year, month] = monthStr.split('-').map(Number);
  return getDaysInMonth(new Date(year, month - 1));
}

export function getMonthName(monthStr: string): string {
  const [year, month] = monthStr.split('-').map(Number);
  return format(new Date(year, month - 1), 'MMMM yyyy');
}

export function getCurrentMonth(): string {
  return format(new Date(), 'yyyy-MM');
}

export function getMonthsList(startMonth: string, count: number): string[] {
  const months: string[] = [];
  const [startYear, startMon] = startMonth.split('-').map(Number);
  let year = startYear;
  let month = startMon;
  
  for (let i = 0; i < count; i++) {
    months.push(`${year}-${month.toString().padStart(2, '0')}`);
    month++;
    if (month > 12) {
      month = 1;
      year++;
    }
  }
  return months;
}

export function getPreviousMonths(count: number): string[] {
  const months: string[] = [];
  const now = new Date();
  
  for (let i = 0; i < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(format(d, 'yyyy-MM'));
  }
  return months;
}

// ========================================================================
// SALARY CALCULATION ENGINE (EXACT FORMULAS)
// ========================================================================

/**
 * Calculate full salary breakdown
 * 
 * TYPE 1: Employees WITH PF & ESI (epfApplicable = true OR esiApplicable = true)
 * ------------------------------------------------------------------------------
 * H = Days in Month
 * G = Paid Days (Duty + Off + Paid Leave) - OT is separate
 * 
 * Basic_Earned = Basic_Monthly / H × G
 * DA_Earned = DA_Monthly / H × G
 * HRA_Earned = 35% × Basic_Earned (auto) or manual amount prorated
 * 
 * OT_Daily_Rate = (Basic_Earned + DA_Earned + HRA_Earned) / H
 * OT_Amount = OT_Daily_Rate × OT_Days
 * 
 * Gross = Basic_Earned + DA_Earned + HRA_Earned + OT_Amount + Other
 * EPF = (Basic_Earned + DA_Earned) × 12%
 * ESI = (Basic_Earned + DA_Earned + HRA_Earned + OT_Amount) × 0.75%
 * Net = Gross - EPF - ESI
 * 
 * TYPE 2: Employees WITHOUT PF & ESI (epfApplicable = false AND esiApplicable = false)
 * --------------------------------------------------------------------------------------
 * H = Days in Month
 * G = Paid Days (Duty + Off + Paid Leave + OT Days) - OT included in paid days
 * 
 * Basic_Earned = Basic_Monthly / H × G
 * DA = 0, HRA = 0, OT Amount = 0 (OT days already in paid days)
 * 
 * Gross = Basic_Earned + Other
 * Net = Gross (no deductions)
 */
export function calculateSalaryBreakdown(
  salaryHistory: SalaryHistory,
  attendance: Attendance,
  employee: Employee
): SalaryBreakdown {
  const H = new Decimal(attendance.daysInMonth); // Days in month
  const otDays = new Decimal(attendance.otDays);
  
  // Get salary structure from history
  const basicMonthly = new Decimal(salaryHistory.basicMonthly || salaryHistory.salaryAmount || 0);
  const daMonthly = new Decimal(salaryHistory.daMonthly || 0);
  const otherAllowance = new Decimal(salaryHistory.otherAllowance || 0);
  const hraMode = salaryHistory.hraMode || 'auto';
  const hraManualAmount = new Decimal(salaryHistory.hraAmount || 0);
  const otRate = new Decimal(salaryHistory.otRate || 0);
  const otRateType = salaryHistory.otRateType || 'per_day';
  
  // Check if employee has PF/ESI
  const hasPfEsi = employee.epfApplicable || employee.esiApplicable;
  
  // ========================================
  // DETERMINE PAID DAYS BASED ON EMPLOYEE TYPE
  // ========================================
  let G: Decimal;
  let actualOtDays: Decimal;
  
  if (hasPfEsi) {
    // TYPE 1: PF/ESI employees - OT is separate from paid days
    // G = Duty + Off + Paid Leave (OT calculated separately)
    G = new Decimal(attendance.payableDays);
    actualOtDays = otDays;
  } else {
    // TYPE 2: Non-PF/ESI employees - OT is included in total paid days
    // Total Paid Days = Duty + Off + Paid Leave + OT Days
    G = new Decimal(attendance.payableDays).plus(otDays);
    actualOtDays = new Decimal(0); // OT already counted in G
  }
  
  // ========================================
  // STEP 1: Calculate Base Earned Amounts
  // ========================================
  
  // Basic_Earned = Basic_Monthly / H × G
  const basicEarned = H.isZero() ? new Decimal(0) : basicMonthly.dividedBy(H).times(G);
  
  // For TYPE 2 (no PF/ESI), DA and HRA are zero
  let daEarned: Decimal;
  let hraEarned: Decimal;
  
  if (hasPfEsi) {
    // TYPE 1: Calculate DA and HRA
    // DA_Earned = DA_Monthly / H × G
    daEarned = H.isZero() ? new Decimal(0) : daMonthly.dividedBy(H).times(G);
    
    // HRA = 35% × Basic_Earned (if auto) or manual amount prorated
    if (hraMode === 'auto') {
      hraEarned = basicEarned.times(new Decimal('0.35'));
    } else {
      // Prorate manual HRA based on days worked
      hraEarned = H.isZero() ? new Decimal(0) : hraManualAmount.dividedBy(H).times(G);
    }
  } else {
    // TYPE 2: No DA, no HRA
    daEarned = new Decimal(0);
    hraEarned = new Decimal(0);
  }
  
  // ========================================
  // STEP 2: OT Calculation (only for TYPE 1)
  // FORMULA: OT Daily Rate = (Basic Earned + DA Earned + HRA Earned) / Days in Month
  // OT Amount = OT Daily Rate × OT Days
  // ========================================
  
  let otAmount: Decimal;
  
  if (hasPfEsi && actualOtDays.greaterThan(0)) {
    // TYPE 1: Calculate OT separately
    if (otRate.greaterThan(0)) {
      // If custom OT rate is set, use it directly
      if (otRateType === 'per_hour') {
        // Assuming 8 hours per day for hourly rate
        otAmount = actualOtDays.times(new Decimal(8)).times(otRate);
      } else {
        otAmount = actualOtDays.times(otRate);
      }
    } else {
      // Auto calculate OT using earned values divided by days in month
      // Total for OT base = Basic Earned + DA Earned + HRA Earned
      const totalForOT = basicEarned.plus(daEarned).plus(hraEarned);
      
      // OT Daily Rate = Total Earned / Days in Month (H)
      const otDailyRate = H.isZero() ? new Decimal(0) : totalForOT.dividedBy(H);
      
      // OT Amount = OT Daily Rate × OT Days
      otAmount = otDailyRate.times(actualOtDays);
    }
  } else {
    // TYPE 2: No OT (OT days already included in paid days)
    otAmount = new Decimal(0);
  }
  
  // ========================================
  // STEP 3: Other Allowance (prorated)
  // ========================================
  const otherEarned = H.isZero() ? new Decimal(0) : otherAllowance.dividedBy(H).times(G);
  
  // ========================================
  // STEP 4: Gross Salary
  // TYPE 1: Gross = Basic + DA + HRA + OT + Other
  // TYPE 2: Gross = Basic + Other
  // ========================================
  const grossSalary = basicEarned.plus(daEarned).plus(hraEarned).plus(otAmount).plus(otherEarned);
  
  // ========================================
  // STEP 5: EPF Calculation (only for TYPE 1)
  // EPF = (Basic Earned + DA Earned) × PF% (configurable, default 12%)
  // ========================================
  const pfWage = basicEarned.plus(daEarned);
  let pfDeduction = new Decimal(0);
  if (employee.epfApplicable) {
    // Use configurable PF percentage
    const pfRate = new Decimal(globalPfPercentage).dividedBy(100);
    // Round EPF to nearest rupee
    pfDeduction = pfWage.times(pfRate).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  }
  
  // ========================================
  // STEP 6: ESI Calculation (only for TYPE 1)
  // ESI = (Basic Earned + DA Earned + HRA Earned + OT Amount) × ESI% (configurable, default 0.75%)
  // ========================================
  let esiDeduction = new Decimal(0);
  if (employee.esiApplicable) {
    const esiWage = basicEarned.plus(daEarned).plus(hraEarned).plus(otAmount);
    // Use configurable ESI percentage
    const esiRate = new Decimal(globalEsiPercentage).dividedBy(100);
    // Round ESI to nearest rupee
    esiDeduction = esiWage.times(esiRate).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  }
  
  // ========================================
  // STEP 7: Net Salary
  // TYPE 1: Net = Gross - EPF - ESI
  // TYPE 2: Net = Gross (no deductions)
  // ========================================
  const totalDeduction = pfDeduction.plus(esiDeduction);
  const netSalary = grossSalary.minus(totalDeduction);
  
  return {
    basicMonthly,
    daMonthly,
    otherAllowance,
    hraMode,
    hraManualAmount,
    otRate,
    otRateType,
    daysInMonth: attendance.daysInMonth,
    paidDays: hasPfEsi ? attendance.payableDays : attendance.payableDays + attendance.otDays,
    otDays: hasPfEsi ? attendance.otDays : 0,
    basicEarned,
    daEarned,
    hraEarned,
    otAmount,
    grossSalary,
    pfWage,
    pfDeduction,
    esiDeduction,
    totalDeduction,
    netSalary,
    epfApplicable: employee.epfApplicable || false,
    esiApplicable: employee.esiApplicable || false,
  };
}

// Calculate earned salary for a month (legacy function for backward compatibility)
export async function calculateEarnedSalary(
  employee: Employee,
  attendance: Attendance,
  salaryHistory: SalaryHistory[]
): Promise<Decimal> {
  // Get applicable salary for the month
  const monthStart = `${attendance.month}-01`;
  const applicableSalary = salaryHistory
    .filter(s => s.effectiveFrom <= monthStart)
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
  
  if (!applicableSalary) {
    return new Decimal(0);
  }
  
  // If we have structured salary, use the new calculation
  if (applicableSalary.basicMonthly) {
    const breakdown = calculateSalaryBreakdown(applicableSalary, attendance, employee);
    return applyRounding(breakdown.grossSalary);
  }
  
  // Legacy calculation for old salary records
  const salaryAmount = new Decimal(applicableSalary.salaryAmount);
  const payableDays = new Decimal(attendance.payableDays);
  
  let earned: Decimal;
  if (employee.salaryType === 'monthly') {
    // Monthly: earned = monthly_salary × payable_days ÷ days_in_month
    const daysInMonth = new Decimal(attendance.daysInMonth);
    earned = salaryAmount.times(payableDays).dividedBy(daysInMonth);
  } else {
    // Daily: earned = per_day_rate × payable_days
    earned = salaryAmount.times(payableDays);
  }
  
  // Apply rounding to earned salary
  return applyRounding(earned);
}

// Calculate detailed salary summary for a month
export async function calculateDetailedSalary(
  empId: string,
  month: string
): Promise<SalaryBreakdown | null> {
  const employee = await db.getEmployee(empId);
  if (!employee) return null;
  
  const attendance = await db.getAttendance(empId, month);
  if (!attendance) return null;
  
  const salaryHistory = await db.getSalaryHistory(empId);
  const monthStart = `${month}-01`;
  const applicableSalary = salaryHistory
    .filter(s => s.effectiveFrom <= monthStart)
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
  
  if (!applicableSalary) return null;
  
  return calculateSalaryBreakdown(applicableSalary, attendance, employee);
}

// Calculate monthly summary for an employee (all amounts rounded)
export async function calculateMonthlySummary(
  empId: string,
  month: string
): Promise<{
  earned: Decimal;
  advance: Decimal;
  extra: Decimal;
  paid: Decimal;
  balance: Decimal;
  breakdown?: SalaryBreakdown;
}> {
  const employee = await db.getEmployee(empId);
  if (!employee) {
    return {
      earned: new Decimal(0),
      advance: new Decimal(0),
      extra: new Decimal(0),
      paid: new Decimal(0),
      balance: new Decimal(0),
    };
  }
  
  const attendance = await db.getAttendance(empId, month);
  const salaryHistory = await db.getSalaryHistory(empId);
  const payments = await db.getEmployeePayments(empId);
  
  // Calculate earned with breakdown
  let earned = new Decimal(0);
  let breakdown: SalaryBreakdown | undefined;
  
  if (attendance) {
    const monthStart = `${month}-01`;
    const applicableSalary = salaryHistory
      .filter(s => s.effectiveFrom <= monthStart)
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
    
    if (applicableSalary) {
      if (applicableSalary.basicMonthly) {
        breakdown = calculateSalaryBreakdown(applicableSalary, attendance, employee);
        earned = breakdown.netSalary; // Use net salary after PF/ESI deductions
      } else {
        earned = await calculateEarnedSalary(employee, attendance, salaryHistory);
      }
    }
  }
  
  // Calculate payments for this month
  const monthPayments = payments.filter(p => p.salaryMonth === month);
  let advance = new Decimal(0);
  let extra = new Decimal(0);
  let paid = new Decimal(0);
  
  for (const payment of monthPayments) {
    const amount = new Decimal(payment.amount);
    if (payment.type === 'advance') {
      advance = advance.plus(amount);
    } else if (payment.type === 'extra') {
      extra = extra.plus(amount);
    }
    if (payment.type === 'salary' || payment.type === 'adjustment') {
      paid = paid.plus(amount);
    }
  }
  
  // Round all totals
  earned = applyRounding(earned);
  advance = applyRounding(advance);
  extra = applyRounding(extra);
  paid = applyRounding(paid);
  
  // Balance = Earned + Extra - Advance - Paid (then rounded)
  const balance = applyRounding(earned.plus(extra).minus(advance).minus(paid));
  
  return { earned, advance, extra, paid, balance, breakdown };
}

// Get pending salary for all employees (with rounding)
export async function getPendingSalaries(): Promise<Array<{
  employee: Employee;
  month: string;
  pending: Decimal;
}>> {
  const employees = await db.getActiveEmployees();
  const pendingList: Array<{ employee: Employee; month: string; pending: Decimal }> = [];
  const currentMonth = getCurrentMonth();
  const months = getPreviousMonths(12);
  
  for (const emp of employees) {
    for (const month of months) {
      // Skip months before join date
      const joinMonth = emp.joinDate.substring(0, 7);
      if (month < joinMonth) continue;
      if (month > currentMonth) continue;
      
      const summary = await calculateMonthlySummary(emp.id, month);
      if (summary.balance.greaterThan(0)) {
        pendingList.push({
          employee: emp,
          month,
          pending: summary.balance, // Already rounded
        });
      }
    }
  }
  
  return pendingList.sort((a, b) => a.month.localeCompare(b.month));
}

// Payment auto-adjustment engine
export async function distributePayment(
  empId: string,
  amount: Decimal,
  _paymentDate: string
): Promise<Array<{ month: string; amount: Decimal }>> {
  const employee = await db.getEmployee(empId);
  if (!employee) return [];
  
  const distribution: Array<{ month: string; amount: Decimal }> = [];
  let remainingAmount = applyRounding(amount);
  
  // Get all pending months in order
  const pendingMonths = await getEmployeePendingMonths(empId);
  
  for (const { month, pending } of pendingMonths) {
    if (remainingAmount.lessThanOrEqualTo(0)) break;
    
    const payableAmount = Decimal.min(remainingAmount, pending);
    if (payableAmount.greaterThan(0)) {
      distribution.push({ month, amount: applyRounding(payableAmount) });
      remainingAmount = remainingAmount.minus(payableAmount);
    }
  }
  
  return distribution;
}

export async function getEmployeePendingMonths(empId: string): Promise<Array<{
  month: string;
  pending: Decimal;
}>> {
  const employee = await db.getEmployee(empId);
  if (!employee) return [];
  
  const pendingMonths: Array<{ month: string; pending: Decimal }> = [];
  const currentMonth = getCurrentMonth();
  const months = getPreviousMonths(24);
  
  for (const month of months.reverse()) {
    const joinMonth = employee.joinDate.substring(0, 7);
    if (month < joinMonth) continue;
    if (month > currentMonth) continue;
    
    const summary = await calculateMonthlySummary(empId, month);
    if (summary.balance.greaterThan(0)) {
      pendingMonths.push({ month, pending: summary.balance }); // Already rounded
    }
  }
  
  return pendingMonths;
}

// Dashboard statistics (all amounts rounded)
export async function getDashboardStats(): Promise<{
  totalPayable: Decimal;
  totalPaid: Decimal;
  totalPending: Decimal;
  pendingEmployees: Array<{ employee: Employee; pendingAmount: Decimal }>;
  monthlyExpenses: Array<{ month: string; amount: number }>;
}> {
  const employees = await db.getActiveEmployees();
  const currentMonth = getCurrentMonth();
  const lastSixMonths = getPreviousMonths(6).reverse();
  
  let totalPayable = new Decimal(0);
  let totalPaid = new Decimal(0);
  const pendingMap = new Map<string, Decimal>();
  
  for (const emp of employees) {
    const summary = await calculateMonthlySummary(emp.id, currentMonth);
    totalPayable = totalPayable.plus(summary.earned).plus(summary.extra);
    totalPaid = totalPaid.plus(summary.paid);
    
    // Get total pending for employee across all months
    const pendingMonths = await getEmployeePendingMonths(emp.id);
    const totalEmpPending = pendingMonths.reduce(
      (sum, p) => sum.plus(p.pending),
      new Decimal(0)
    );
    
    if (totalEmpPending.greaterThan(0)) {
      pendingMap.set(emp.id, applyRounding(totalEmpPending));
    }
  }
  
  // Round totals
  totalPayable = applyRounding(totalPayable);
  totalPaid = applyRounding(totalPaid);
  const totalPending = applyRounding(totalPayable.minus(totalPaid));
  
  const pendingEmployees = await Promise.all(
    Array.from(pendingMap.entries()).map(async ([empId, amount]) => ({
      employee: (await db.getEmployee(empId))!,
      pendingAmount: amount,
    }))
  );
  
  // Monthly expenses (rounded)
  const monthlyExpenses: Array<{ month: string; amount: number }> = [];
  for (const month of lastSixMonths) {
    let monthTotal = new Decimal(0);
    for (const emp of employees) {
      const summary = await calculateMonthlySummary(emp.id, month);
      monthTotal = monthTotal.plus(summary.paid);
    }
    monthlyExpenses.push({ month, amount: applyRounding(monthTotal).toNumber() });
  }
  
  return {
    totalPayable,
    totalPaid,
    totalPending,
    pendingEmployees: pendingEmployees.sort((a, b) => 
      b.pendingAmount.minus(a.pendingAmount).toNumber()
    ),
    monthlyExpenses,
  };
}

// Get dashboard stats for a specific month (all amounts rounded)
export async function getDashboardStatsForMonth(selectedMonth: string): Promise<{
  totalPayable: Decimal;
  totalPaid: Decimal;
  totalPending: Decimal;
  overallPending: Decimal;
  pendingEmployees: Array<{ employee: Employee; month: string; pendingAmount: Decimal }>;
  monthlyExpenses: Array<{ month: string; amount: number }>;
}> {
  const employees = await db.getActiveEmployees();
  const lastSixMonths = getPreviousMonths(6).reverse();
  
  let totalPayable = new Decimal(0);
  let totalPaid = new Decimal(0);
  let overallPending = new Decimal(0);
  const pendingList: Array<{ employee: Employee; month: string; pendingAmount: Decimal }> = [];
  
  for (const emp of employees) {
    // Get stats for selected month
    const summary = await calculateMonthlySummary(emp.id, selectedMonth);
    totalPayable = totalPayable.plus(summary.earned).plus(summary.extra);
    totalPaid = totalPaid.plus(summary.paid);
    
    // Get all pending months for overall pending
    const pendingMonths = await getEmployeePendingMonths(emp.id);
    for (const pm of pendingMonths) {
      overallPending = overallPending.plus(pm.pending);
      pendingList.push({
        employee: emp,
        month: pm.month,
        pendingAmount: pm.pending,
      });
    }
  }
  
  // Round all totals
  totalPayable = applyRounding(totalPayable);
  totalPaid = applyRounding(totalPaid);
  const totalPending = applyRounding(totalPayable.minus(totalPaid));
  overallPending = applyRounding(overallPending);
  
  // Monthly expenses (rounded)
  const monthlyExpenses: Array<{ month: string; amount: number }> = [];
  for (const month of lastSixMonths) {
    let monthTotal = new Decimal(0);
    for (const emp of employees) {
      const summary = await calculateMonthlySummary(emp.id, month);
      monthTotal = monthTotal.plus(summary.paid);
    }
    monthlyExpenses.push({ month, amount: applyRounding(monthTotal).toNumber() });
  }
  
  return {
    totalPayable,
    totalPaid,
    totalPending,
    overallPending,
    pendingEmployees: pendingList.sort((a, b) => 
      a.month.localeCompare(b.month) || b.pendingAmount.minus(a.pendingAmount).toNumber()
    ),
    monthlyExpenses,
  };
}

// Validate payment
export function validatePayment(
  totalPending: Decimal,
  paymentAmount: Decimal,
  paymentType: string
): { valid: boolean; message: string } {
  const roundedAmount = applyRounding(paymentAmount);
  const roundedPending = applyRounding(totalPending);
  
  if (roundedAmount.lessThanOrEqualTo(0)) {
    return { valid: false, message: 'Payment amount must be greater than zero' };
  }
  
  if (paymentType === 'salary' && roundedAmount.greaterThan(roundedPending)) {
    return { 
      valid: false, 
      message: `Payment amount (${formatCurrency(roundedAmount)}) exceeds pending amount (${formatCurrency(roundedPending)})` 
    };
  }
  
  return { valid: true, message: '' };
}

// Suggest rounded payment amounts
export function getSuggestedAmounts(exactAmount: Decimal): Decimal[] {
  const suggestions: Decimal[] = [];
  const rounded10 = applyRounding(exactAmount);
  
  // Add the rounded amount
  suggestions.push(rounded10);
  
  // Round to nearest 50
  const rounded50 = new Decimal(Math.round(exactAmount.toNumber() / 50) * 50);
  if (!rounded50.equals(rounded10)) {
    suggestions.push(rounded50);
  }
  
  // Round to nearest 100
  const rounded100 = new Decimal(Math.round(exactAmount.toNumber() / 100) * 100);
  if (!rounded100.equals(rounded10) && !rounded100.equals(rounded50)) {
    suggestions.push(rounded100);
  }
  
  // Round to nearest 500
  const rounded500 = new Decimal(Math.round(exactAmount.toNumber() / 500) * 500);
  if (!suggestions.some(s => s.equals(rounded500))) {
    suggestions.push(rounded500);
  }
  
  return suggestions.filter(s => s.greaterThan(0)).sort((a, b) => a.minus(b).toNumber());
}
