import { useState, useEffect, useCallback } from 'react';
import { format } from 'date-fns';
import { Download, FileText, Users, Calendar, Calculator } from 'lucide-react';
import Decimal from 'decimal.js';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { MonthPicker } from '@/components/ui/MonthPicker';
import { Badge } from '@/components/ui/Badge';
import { useApp } from '@/context/AppContext';
import * as db from '@/db/database';
import { Employee, Payment, SalaryBreakdown } from '@/types';
import { 
  formatCurrency, 
  parseDecimal, 
  calculateMonthlySummary,
  calculateDetailedSalary,
  getMonthName,
  applyRounding
} from '@/utils/calculations';
import { generateMonthlyRegister, generatePaymentRegister, generateSalaryRegister } from '@/utils/pdfGenerator';

type RegisterType = 'salary' | 'monthly' | 'payment' | 'employee' | 'advance';

interface SalaryRegisterRow {
  employee: Employee;
  breakdown?: SalaryBreakdown;
  earned: Decimal;
  advance: Decimal;
  extra: Decimal;
  paid: Decimal;
  balance: Decimal;
}

interface MonthlyRegisterRow {
  employee: Employee;
  earned: Decimal;
  advance: Decimal;
  extra: Decimal;
  paid: Decimal;
  balance: Decimal;
}

export function Registers() {
  const { activeEmployees, employees, settings, currentMonth, setCurrentMonth, refreshTrigger } = useApp();
  const [registerType, setRegisterType] = useState<RegisterType>('salary');
  const [loading, setLoading] = useState(true);
  const [salaryData, setSalaryData] = useState<SalaryRegisterRow[]>([]);
  const [monthlyData, setMonthlyData] = useState<MonthlyRegisterRow[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [selectedEmployee, setSelectedEmployee] = useState<string>('');
  const [employeeLedger, setEmployeeLedger] = useState<Array<{
    month: string;
    earned: Decimal;
    advance: Decimal;
    extra: Decimal;
    paid: Decimal;
    balance: Decimal;
  }>>([]);

  // Load Salary Register (with full breakdown)
  const loadSalaryRegister = useCallback(async () => {
    setLoading(true);
    try {
      const rows: SalaryRegisterRow[] = [];
      
      for (const emp of activeEmployees) {
        const joinMonth = emp.joinDate.substring(0, 7);
        if (joinMonth > currentMonth) continue;
        
        const breakdown = await calculateDetailedSalary(emp.id, currentMonth);
        const summary = await calculateMonthlySummary(emp.id, currentMonth);
        
        rows.push({
          employee: emp,
          breakdown: breakdown || undefined,
          earned: summary.earned,
          advance: summary.advance,
          extra: summary.extra,
          paid: summary.paid,
          balance: summary.balance,
        });
      }
      
      setSalaryData(rows.sort((a, b) => a.employee.empCode.localeCompare(b.employee.empCode)));
    } catch (error) {
      console.error('Error loading salary register:', error);
    } finally {
      setLoading(false);
    }
  }, [activeEmployees, currentMonth]);

  const loadMonthlyRegister = useCallback(async () => {
    setLoading(true);
    try {
      const rows: MonthlyRegisterRow[] = [];
      
      for (const emp of activeEmployees) {
        const joinMonth = emp.joinDate.substring(0, 7);
        if (joinMonth > currentMonth) continue;
        
        const summary = await calculateMonthlySummary(emp.id, currentMonth);
        rows.push({
          employee: emp,
          earned: summary.earned,
          advance: summary.advance,
          extra: summary.extra,
          paid: summary.paid,
          balance: summary.balance,
        });
      }
      
      setMonthlyData(rows.sort((a, b) => a.employee.empCode.localeCompare(b.employee.empCode)));
    } catch (error) {
      console.error('Error loading monthly register:', error);
    } finally {
      setLoading(false);
    }
  }, [activeEmployees, currentMonth]);

  const loadPaymentRegister = useCallback(async () => {
    setLoading(true);
    try {
      const allPayments = await db.getMonthlyPayments(currentMonth);
      setPayments(allPayments.sort((a, b) => b.paymentDate.localeCompare(a.paymentDate)));
    } catch (error) {
      console.error('Error loading payment register:', error);
    } finally {
      setLoading(false);
    }
  }, [currentMonth]);

  const loadEmployeeLedger = useCallback(async () => {
    if (!selectedEmployee) return;
    setLoading(true);
    try {
      const months: string[] = [];
      const now = new Date();
      for (let i = 0; i < 12; i++) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        months.push(format(d, 'yyyy-MM'));
      }
      
      const ledger: typeof employeeLedger = [];
      const emp = employees.find(e => e.id === selectedEmployee);
      
      for (const month of months.reverse()) {
        if (emp && month < emp.joinDate.substring(0, 7)) continue;
        
        const summary = await calculateMonthlySummary(selectedEmployee, month);
        if (summary.earned.greaterThan(0) || summary.paid.greaterThan(0)) {
          ledger.push({ month, ...summary });
        }
      }
      
      setEmployeeLedger(ledger.reverse());
    } catch (error) {
      console.error('Error loading employee ledger:', error);
    } finally {
      setLoading(false);
    }
  }, [selectedEmployee, employees]);

  useEffect(() => {
    if (registerType === 'salary') {
      loadSalaryRegister();
    } else if (registerType === 'monthly' || registerType === 'advance') {
      loadMonthlyRegister();
    } else if (registerType === 'payment') {
      loadPaymentRegister();
    } else if (registerType === 'employee' && selectedEmployee) {
      loadEmployeeLedger();
    }
  }, [registerType, loadSalaryRegister, loadMonthlyRegister, loadPaymentRegister, loadEmployeeLedger, selectedEmployee, refreshTrigger]);

  const handleExportSalary = async () => {
    await generateSalaryRegister(currentMonth, salaryData, settings);
  };

  const handleExportMonthly = async () => {
    await generateMonthlyRegister(currentMonth, monthlyData, settings);
  };

  const handleExportPayments = async () => {
    const employeeMap = new Map(employees.map(e => [e.id, e]));
    await generatePaymentRegister(payments, employeeMap, settings, `Payment Register - ${getMonthName(currentMonth)}`);
  };

  const handleExportAdvance = async () => {
    const advancePayments = payments.filter(p => p.type === 'advance');
    const employeeMap = new Map(employees.map(e => [e.id, e]));
    await generatePaymentRegister(advancePayments, employeeMap, settings, `Advance Register - ${getMonthName(currentMonth)}`);
  };

  const getEmployeeName = (empId: string) => {
    return employees.find(e => e.id === empId)?.name || 'Unknown';
  };

  const getEmployeeCode = (empId: string) => {
    return employees.find(e => e.id === empId)?.empCode || 'Unknown';
  };

  // Calculate totals for salary register
  const salaryTotals = salaryData.reduce(
    (acc, row) => {
      if (row.breakdown) {
        return {
          basicEarned: acc.basicEarned.plus(row.breakdown.basicEarned),
          daEarned: acc.daEarned.plus(row.breakdown.daEarned),
          hraEarned: acc.hraEarned.plus(row.breakdown.hraEarned),
          otAmount: acc.otAmount.plus(row.breakdown.otAmount),
          gross: acc.gross.plus(row.breakdown.grossSalary),
          pf: acc.pf.plus(row.breakdown.pfDeduction),
          esi: acc.esi.plus(row.breakdown.esiDeduction),
          totalDed: acc.totalDed.plus(row.breakdown.totalDeduction).plus(row.advance),
          net: acc.net.plus(row.breakdown.netSalary.minus(row.advance)),
        };
      }
      return {
        ...acc,
        basicEarned: acc.basicEarned.plus(row.earned),
        gross: acc.gross.plus(row.earned),
        totalDed: acc.totalDed.plus(row.advance),
        net: acc.net.plus(row.earned.minus(row.advance)),
      };
    },
    {
      basicEarned: new Decimal(0),
      daEarned: new Decimal(0),
      hraEarned: new Decimal(0),
      otAmount: new Decimal(0),
      gross: new Decimal(0),
      pf: new Decimal(0),
      esi: new Decimal(0),
      totalDed: new Decimal(0),
      net: new Decimal(0),
    }
  );

  // Calculate totals for monthly register
  const monthlyTotals = monthlyData.reduce(
    (acc, row) => ({
      earned: acc.earned.plus(row.earned),
      advance: acc.advance.plus(row.advance),
      extra: acc.extra.plus(row.extra),
      paid: acc.paid.plus(row.paid),
      balance: acc.balance.plus(row.balance),
    }),
    { earned: new Decimal(0), advance: new Decimal(0), extra: new Decimal(0), paid: new Decimal(0), balance: new Decimal(0) }
  );

  const advanceData = monthlyData.filter(r => r.advance.greaterThan(0));
  const advanceTotals = advanceData.reduce(
    (acc, row) => acc.plus(row.advance),
    new Decimal(0)
  );

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Registers</h1>
          <p className="text-gray-500 mt-1">View and export payroll registers</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'salary', label: 'Salary Register', icon: Calculator },
          { id: 'monthly', label: 'Monthly Summary', icon: Calendar },
          { id: 'payment', label: 'Payment Register', icon: FileText },
          { id: 'employee', label: 'Employee Ledger', icon: Users },
          { id: 'advance', label: 'Advance Register', icon: FileText },
        ].map((tab) => (
          <Button
            key={tab.id}
            variant={registerType === tab.id ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setRegisterType(tab.id as RegisterType)}
          >
            <tab.icon size={16} className="mr-1" />
            {tab.label}
          </Button>
        ))}
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              {registerType !== 'employee' && (
                <MonthPicker value={currentMonth} onChange={setCurrentMonth} />
              )}
              {registerType === 'employee' && (
                <Select
                  value={selectedEmployee}
                  onChange={(e) => setSelectedEmployee(e.target.value)}
                  options={[
                    { value: '', label: 'Select Employee' },
                    ...employees.map(e => ({ value: e.id, label: `${e.empCode} - ${e.name}` }))
                  ]}
                  className="w-64"
                />
              )}
            </div>
            <div className="flex gap-2">
              {registerType === 'salary' && (
                <Button variant="outline" onClick={handleExportSalary}>
                  <Download size={18} className="mr-2" />
                  Export PDF
                </Button>
              )}
              {registerType === 'monthly' && (
                <Button variant="outline" onClick={handleExportMonthly}>
                  <Download size={18} className="mr-2" />
                  Export PDF
                </Button>
              )}
              {registerType === 'payment' && (
                <Button variant="outline" onClick={handleExportPayments}>
                  <Download size={18} className="mr-2" />
                  Export PDF
                </Button>
              )}
              {registerType === 'advance' && (
                <Button variant="outline" onClick={handleExportAdvance}>
                  <Download size={18} className="mr-2" />
                  Export PDF
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardBody className="p-0 overflow-x-auto">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-4 border-blue-500 border-t-transparent"></div>
            </div>
          ) : registerType === 'salary' ? (
            <div className="min-w-max">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-gradient-to-r from-gray-50 to-gray-100 border-b">
                    <th className="px-2 py-2 text-left font-semibold text-gray-600">Code</th>
                    <th className="px-2 py-2 text-left font-semibold text-gray-600">Name</th>
                    <th className="px-2 py-2 text-right font-semibold text-gray-600 bg-blue-50">M.Basic</th>
                    <th className="px-2 py-2 text-right font-semibold text-gray-600 bg-blue-50">M.DA</th>
                    <th className="px-2 py-2 text-center font-semibold text-gray-600">Days</th>
                    <th className="px-2 py-2 text-center font-semibold text-gray-600">Paid</th>
                    <th className="px-2 py-2 text-center font-semibold text-gray-600">OT</th>
                    <th className="px-2 py-2 text-right font-semibold text-gray-600 bg-green-50">Basic</th>
                    <th className="px-2 py-2 text-right font-semibold text-gray-600 bg-green-50">DA</th>
                    <th className="px-2 py-2 text-right font-semibold text-gray-600 bg-green-50">HRA</th>
                    <th className="px-2 py-2 text-right font-semibold text-gray-600 bg-green-50">OT</th>
                    <th className="px-2 py-2 text-right font-semibold text-blue-600 bg-blue-100">Gross</th>
                    <th className="px-2 py-2 text-right font-semibold text-gray-600 bg-red-50">PF</th>
                    <th className="px-2 py-2 text-right font-semibold text-gray-600 bg-red-50">ESI</th>
                    <th className="px-2 py-2 text-right font-semibold text-red-600 bg-red-100">Tot.Ded</th>
                    <th className="px-2 py-2 text-right font-semibold text-green-600 bg-green-100">Net</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {salaryData.map((row) => (
                    <tr key={row.employee.id} className="hover:bg-blue-50/30">
                      <td className="px-2 py-2 font-medium">{row.employee.empCode}</td>
                      <td className="px-2 py-2">{row.employee.name}</td>
                      <td className="px-2 py-2 text-right bg-blue-50/30">
                        {row.breakdown ? formatCurrency(applyRounding(row.breakdown.basicMonthly)) : '-'}
                      </td>
                      <td className="px-2 py-2 text-right bg-blue-50/30">
                        {row.breakdown ? formatCurrency(applyRounding(row.breakdown.daMonthly)) : '-'}
                      </td>
                      <td className="px-2 py-2 text-center">{row.breakdown?.daysInMonth || '-'}</td>
                      <td className="px-2 py-2 text-center font-medium">{row.breakdown?.paidDays || '-'}</td>
                      <td className="px-2 py-2 text-center">{row.breakdown?.otDays || '-'}</td>
                      <td className="px-2 py-2 text-right bg-green-50/30">
                        {row.breakdown ? formatCurrency(applyRounding(row.breakdown.basicEarned)) : formatCurrency(row.earned)}
                      </td>
                      <td className="px-2 py-2 text-right bg-green-50/30">
                        {row.breakdown ? formatCurrency(applyRounding(row.breakdown.daEarned)) : '-'}
                      </td>
                      <td className="px-2 py-2 text-right bg-green-50/30">
                        {row.breakdown ? formatCurrency(applyRounding(row.breakdown.hraEarned)) : '-'}
                      </td>
                      <td className="px-2 py-2 text-right bg-green-50/30">
                        {row.breakdown ? formatCurrency(applyRounding(row.breakdown.otAmount)) : '-'}
                      </td>
                      <td className="px-2 py-2 text-right font-semibold text-blue-600 bg-blue-50">
                        {row.breakdown ? formatCurrency(applyRounding(row.breakdown.grossSalary)) : formatCurrency(row.earned)}
                      </td>
                      <td className="px-2 py-2 text-right text-red-600 bg-red-50/30">
                        {row.breakdown?.pfDeduction.greaterThan(0) ? formatCurrency(applyRounding(row.breakdown.pfDeduction)) : '-'}
                      </td>
                      <td className="px-2 py-2 text-right text-red-600 bg-red-50/30">
                        {row.breakdown?.esiDeduction.greaterThan(0) ? formatCurrency(applyRounding(row.breakdown.esiDeduction)) : '-'}
                      </td>
                      <td className="px-2 py-2 text-right font-medium text-red-600 bg-red-50">
                        {formatCurrency(applyRounding(row.breakdown ? row.breakdown.totalDeduction.plus(row.advance) : row.advance))}
                      </td>
                      <td className="px-2 py-2 text-right font-semibold text-green-600 bg-green-50">
                        {formatCurrency(applyRounding(row.breakdown ? row.breakdown.netSalary.minus(row.advance) : row.earned.minus(row.advance)))}
                      </td>
                    </tr>
                  ))}
                  {salaryData.length > 0 && (
                    <tr className="bg-gray-100 font-semibold">
                      <td className="px-2 py-2" colSpan={7}>TOTAL</td>
                      <td className="px-2 py-2 text-right">{formatCurrency(applyRounding(salaryTotals.basicEarned))}</td>
                      <td className="px-2 py-2 text-right">{formatCurrency(applyRounding(salaryTotals.daEarned))}</td>
                      <td className="px-2 py-2 text-right">{formatCurrency(applyRounding(salaryTotals.hraEarned))}</td>
                      <td className="px-2 py-2 text-right">{formatCurrency(applyRounding(salaryTotals.otAmount))}</td>
                      <td className="px-2 py-2 text-right text-blue-600">{formatCurrency(applyRounding(salaryTotals.gross))}</td>
                      <td className="px-2 py-2 text-right text-red-600">{formatCurrency(applyRounding(salaryTotals.pf))}</td>
                      <td className="px-2 py-2 text-right text-red-600">{formatCurrency(applyRounding(salaryTotals.esi))}</td>
                      <td className="px-2 py-2 text-right text-red-600">{formatCurrency(applyRounding(salaryTotals.totalDed))}</td>
                      <td className="px-2 py-2 text-right text-green-600">{formatCurrency(applyRounding(salaryTotals.net))}</td>
                    </tr>
                  )}
                </tbody>
              </table>
              {salaryData.length === 0 && (
                <p className="text-center py-12 text-gray-500">No data for this month</p>
              )}
            </div>
          ) : registerType === 'monthly' ? (
            <div>
              <table className="w-full">
                <thead>
                  <tr className="bg-gradient-to-r from-gray-50 to-gray-100 border-b">
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Code</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Name</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase">Earned</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase">Extra</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase">Advance</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase">Paid</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {monthlyData.map((row) => (
                    <tr key={row.employee.id} className="hover:bg-blue-50/30">
                      <td className="px-4 py-3 text-sm font-medium">{row.employee.empCode}</td>
                      <td className="px-4 py-3 text-sm">{row.employee.name}</td>
                      <td className="px-4 py-3 text-sm text-right">{formatCurrency(row.earned)}</td>
                      <td className="px-4 py-3 text-sm text-right">{formatCurrency(row.extra)}</td>
                      <td className="px-4 py-3 text-sm text-right text-red-600">{formatCurrency(row.advance)}</td>
                      <td className="px-4 py-3 text-sm text-right text-green-600">{formatCurrency(row.paid)}</td>
                      <td className="px-4 py-3 text-sm text-right font-semibold text-blue-600">{formatCurrency(row.balance)}</td>
                    </tr>
                  ))}
                  {monthlyData.length > 0 && (
                    <tr className="bg-gray-100 font-semibold">
                      <td className="px-4 py-3" colSpan={2}>TOTAL</td>
                      <td className="px-4 py-3 text-right">{formatCurrency(monthlyTotals.earned)}</td>
                      <td className="px-4 py-3 text-right">{formatCurrency(monthlyTotals.extra)}</td>
                      <td className="px-4 py-3 text-right text-red-600">{formatCurrency(monthlyTotals.advance)}</td>
                      <td className="px-4 py-3 text-right text-green-600">{formatCurrency(monthlyTotals.paid)}</td>
                      <td className="px-4 py-3 text-right text-blue-600">{formatCurrency(monthlyTotals.balance)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
              {monthlyData.length === 0 && (
                <p className="text-center py-12 text-gray-500">No data for this month</p>
              )}
            </div>
          ) : registerType === 'payment' ? (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gradient-to-r from-gray-50 to-gray-100 border-b">
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Date</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Code</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Employee</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Type</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase">Amount</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Remark</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {payments.map((p) => (
                    <tr key={p.id} className="hover:bg-blue-50/30">
                      <td className="px-4 py-3 text-sm">{format(new Date(p.paymentDate), 'dd MMM yyyy')}</td>
                      <td className="px-4 py-3 text-sm font-medium">{getEmployeeCode(p.empId)}</td>
                      <td className="px-4 py-3 text-sm">{getEmployeeName(p.empId)}</td>
                      <td className="px-4 py-3 text-sm">
                        <Badge variant={p.type === 'advance' ? 'warning' : p.type === 'salary' ? 'success' : 'info'}>
                          {p.type}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-sm text-right font-medium text-green-600">
                        {formatCurrency(parseDecimal(p.amount))}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-500">{p.remark || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {payments.length === 0 && (
                <p className="text-center py-12 text-gray-500">No payments for this month</p>
              )}
            </div>
          ) : registerType === 'advance' ? (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gradient-to-r from-gray-50 to-gray-100 border-b">
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Code</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Name</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase">Advance Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {advanceData.map((row) => (
                    <tr key={row.employee.id} className="hover:bg-blue-50/30">
                      <td className="px-4 py-3 text-sm font-medium">{row.employee.empCode}</td>
                      <td className="px-4 py-3 text-sm">{row.employee.name}</td>
                      <td className="px-4 py-3 text-sm text-right font-medium text-red-600">{formatCurrency(row.advance)}</td>
                    </tr>
                  ))}
                  {advanceData.length > 0 && (
                    <tr className="bg-gray-100 font-semibold">
                      <td className="px-4 py-3" colSpan={2}>TOTAL</td>
                      <td className="px-4 py-3 text-right text-red-600">{formatCurrency(advanceTotals)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
              {advanceData.length === 0 && (
                <p className="text-center py-12 text-gray-500">No advances for this month</p>
              )}
            </div>
          ) : registerType === 'employee' && selectedEmployee ? (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gradient-to-r from-gray-50 to-gray-100 border-b">
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Month</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase">Earned</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase">Extra</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase">Advance</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase">Paid</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {employeeLedger.map((row) => (
                    <tr key={row.month} className="hover:bg-blue-50/30">
                      <td className="px-4 py-3 text-sm font-medium">{getMonthName(row.month)}</td>
                      <td className="px-4 py-3 text-sm text-right">{formatCurrency(row.earned)}</td>
                      <td className="px-4 py-3 text-sm text-right">{formatCurrency(row.extra)}</td>
                      <td className="px-4 py-3 text-sm text-right text-red-600">{formatCurrency(row.advance)}</td>
                      <td className="px-4 py-3 text-sm text-right text-green-600">{formatCurrency(row.paid)}</td>
                      <td className="px-4 py-3 text-sm text-right font-semibold text-blue-600">{formatCurrency(row.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {employeeLedger.length === 0 && (
                <p className="text-center py-12 text-gray-500">No records found</p>
              )}
            </div>
          ) : (
            <p className="text-center py-12 text-gray-500">Select an employee to view ledger</p>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
