import { useState, useCallback } from 'react';
import { Download, FileText, Building2, Users } from 'lucide-react';
import Decimal from 'decimal.js';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { MonthPicker } from '@/components/ui/MonthPicker';
import { useApp } from '@/context/AppContext';
import * as db from '@/db/database';
import { Employee } from '@/types';
import { 
  getMonthName,
  calculateMonthlySummary
} from '@/utils/calculations';
import { generateDepartmentReport, generateSalarySlip, generateMonthlyRegister } from '@/utils/pdfGenerator';

export function Reports() {
  const { activeEmployees, employees, departments, settings, currentMonth, setCurrentMonth } = useApp();
  const [selectedDepartment, setSelectedDepartment] = useState('');
  const [selectedEmployee, setSelectedEmployee] = useState('');
  const [generating, setGenerating] = useState(false);

  const handleGenerateDepartmentReport = useCallback(async () => {
    if (!selectedDepartment) return;
    setGenerating(true);
    
    try {
      const deptEmployees = activeEmployees.filter(e => e.departmentId === selectedDepartment);
      const data: Array<{
        employee: Employee;
        earned: Decimal;
        paid: Decimal;
        balance: Decimal;
      }> = [];

      for (const emp of deptEmployees) {
        const summary = await calculateMonthlySummary(emp.id, currentMonth);
        data.push({
          employee: emp,
          earned: summary.earned,
          paid: summary.paid,
          balance: summary.balance,
        });
      }

      const deptName = departments.find(d => d.id === selectedDepartment)?.name || 'Unknown';
      await generateDepartmentReport(deptName, data, currentMonth, settings);
    } catch (error) {
      console.error('Error generating department report:', error);
    } finally {
      setGenerating(false);
    }
  }, [selectedDepartment, activeEmployees, currentMonth, departments, settings]);

  const handleGenerateEmployeeSlip = useCallback(async () => {
    if (!selectedEmployee) return;
    setGenerating(true);
    
    try {
      const emp = employees.find(e => e.id === selectedEmployee);
      if (!emp) return;

      const summary = await calculateMonthlySummary(emp.id, currentMonth);
      const attendance = await db.getAttendance(emp.id, currentMonth);

      await generateSalarySlip(
        emp,
        currentMonth,
        summary.earned,
        summary.advance,
        summary.extra,
        summary.paid,
        summary.balance,
        attendance || null,
        settings,
        summary.breakdown
      );
    } catch (error) {
      console.error('Error generating salary slip:', error);
    } finally {
      setGenerating(false);
    }
  }, [selectedEmployee, employees, currentMonth, settings]);

  const handleGenerateMonthlyReport = useCallback(async () => {
    setGenerating(true);
    
    try {
      const data: Array<{
        employee: Employee;
        earned: Decimal;
        advance: Decimal;
        extra: Decimal;
        paid: Decimal;
        balance: Decimal;
      }> = [];

      for (const emp of activeEmployees) {
        const joinMonth = emp.joinDate.substring(0, 7);
        if (joinMonth > currentMonth) continue;

        const summary = await calculateMonthlySummary(emp.id, currentMonth);
        data.push({
          employee: emp,
          ...summary,
        });
      }

      await generateMonthlyRegister(currentMonth, data, settings);
    } catch (error) {
      console.error('Error generating monthly report:', error);
    } finally {
      setGenerating(false);
    }
  }, [activeEmployees, currentMonth, settings]);

  const reportCards = [
    {
      id: 'monthly',
      title: 'Monthly Salary Register',
      description: 'Complete salary register for all employees for the selected month',
      icon: FileText,
      color: 'from-blue-500 to-blue-600',
      action: handleGenerateMonthlyReport,
      needsSelection: false,
    },
    {
      id: 'department',
      title: 'Department Report',
      description: 'Salary report for a specific department',
      icon: Building2,
      color: 'from-purple-500 to-purple-600',
      action: handleGenerateDepartmentReport,
      needsSelection: true,
      selection: (
        <Select
          value={selectedDepartment}
          onChange={(e) => setSelectedDepartment(e.target.value)}
          options={[
            { value: '', label: 'Select Department' },
            ...departments.map(d => ({ value: d.id, label: d.name }))
          ]}
          className="mt-4"
        />
      ),
      canGenerate: !!selectedDepartment,
    },
    {
      id: 'salary-slip',
      title: 'Individual Salary Slip',
      description: 'Generate salary slip for a specific employee',
      icon: Users,
      color: 'from-green-500 to-green-600',
      action: handleGenerateEmployeeSlip,
      needsSelection: true,
      selection: (
        <Select
          value={selectedEmployee}
          onChange={(e) => setSelectedEmployee(e.target.value)}
          options={[
            { value: '', label: 'Select Employee' },
            ...employees.map(e => ({ value: e.id, label: `${e.empCode} - ${e.name}` }))
          ]}
          className="mt-4"
        />
      ),
      canGenerate: !!selectedEmployee,
    },
  ];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Reports</h1>
          <p className="text-gray-500 mt-1">Generate and download various payroll reports</p>
        </div>
        <MonthPicker value={currentMonth} onChange={setCurrentMonth} />
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <p className="text-blue-800">
          <strong>Selected Period:</strong> {getMonthName(currentMonth)}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {reportCards.map((report) => (
          <Card key={report.id} className="flex flex-col">
            <CardHeader>
              <div className="flex items-center gap-4">
                <div className={`h-12 w-12 rounded-xl bg-gradient-to-br ${report.color} flex items-center justify-center shadow-lg`}>
                  <report.icon className="h-6 w-6 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-gray-900">{report.title}</h3>
                </div>
              </div>
            </CardHeader>
            <CardBody className="flex-1 flex flex-col">
              <p className="text-sm text-gray-600 mb-4">{report.description}</p>
              
              {report.selection}
              
              <div className="mt-auto pt-4">
                <Button
                  onClick={report.action}
                  disabled={generating || (report.needsSelection && !report.canGenerate)}
                  className="w-full"
                >
                  <Download size={18} className="mr-2" />
                  {generating ? 'Generating...' : 'Generate PDF'}
                </Button>
              </div>
            </CardBody>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <h3 className="font-semibold text-gray-900">Report Information</h3>
        </CardHeader>
        <CardBody>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
            <div>
              <h4 className="font-medium text-gray-900 mb-2">Company Details in Reports</h4>
              <p className="text-gray-600">{settings.name}</p>
              <p className="text-gray-600">{settings.address}</p>
              <p className="text-gray-600">{settings.phone}</p>
              <p className="text-gray-600">{settings.email}</p>
            </div>
            <div>
              <h4 className="font-medium text-gray-900 mb-2">Available Reports</h4>
              <ul className="text-gray-600 space-y-1">
                <li>• Monthly Salary Register - All employees summary</li>
                <li>• Department Report - Department-wise breakdown</li>
                <li>• Salary Slip - Individual employee pay slip</li>
                <li>• Payment Register - From Registers section</li>
                <li>• Advance Register - From Registers section</li>
              </ul>
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
