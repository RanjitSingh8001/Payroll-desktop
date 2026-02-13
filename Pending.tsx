import { useState, useEffect, useCallback } from 'react';
import { AlertCircle, Users, Calendar, Building2 } from 'lucide-react';
import Decimal from 'decimal.js';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { useApp } from '@/context/AppContext';
import { Employee } from '@/types';
import { 
  formatCurrency, 
  getMonthName,
  getPreviousMonths,
  calculateMonthlySummary
} from '@/utils/calculations';

type ViewMode = 'employee' | 'month' | 'department';

interface PendingItem {
  employee: Employee;
  month: string;
  pending: Decimal;
}

export function Pending() {
  const { activeEmployees, departments, refreshTrigger } = useApp();
  const [viewMode, setViewMode] = useState<ViewMode>('employee');
  const [loading, setLoading] = useState(true);
  const [pendingData, setPendingData] = useState<PendingItem[]>([]);
  const [selectedYear, setSelectedYear] = useState('all');

  const years = [
    { value: 'all', label: 'All Years' },
    ...Array.from({ length: 5 }, (_, i) => {
      const year = new Date().getFullYear() - i;
      return { value: year.toString(), label: year.toString() };
    })
  ];

  const loadPendingData = useCallback(async () => {
    setLoading(true);
    try {
      const items: PendingItem[] = [];
      const months = getPreviousMonths(24);

      for (const emp of activeEmployees) {
        for (const month of months) {
          // Filter by year if specified (skip if "all" is selected)
          if (selectedYear !== 'all' && !month.startsWith(selectedYear)) continue;
          
          // Skip months before join date
          const joinMonth = emp.joinDate.substring(0, 7);
          if (month < joinMonth) continue;

          const summary = await calculateMonthlySummary(emp.id, month);
          if (summary.balance.greaterThan(0)) {
            items.push({
              employee: emp,
              month,
              pending: summary.balance,
            });
          }
        }
      }

      setPendingData(items);
    } catch (error) {
      console.error('Error loading pending data:', error);
    } finally {
      setLoading(false);
    }
  }, [activeEmployees, selectedYear]);

  useEffect(() => {
    loadPendingData();
  }, [loadPendingData, refreshTrigger]);

  const getDepartmentName = (deptId: string) => {
    return departments.find(d => d.id === deptId)?.name || 'Unknown';
  };

  // Group by view mode
  const groupedData = () => {
    if (viewMode === 'employee') {
      const grouped = new Map<string, { employee: Employee; items: PendingItem[]; total: Decimal }>();
      for (const item of pendingData) {
        if (!grouped.has(item.employee.id)) {
          grouped.set(item.employee.id, { employee: item.employee, items: [], total: new Decimal(0) });
        }
        const group = grouped.get(item.employee.id)!;
        group.items.push(item);
        group.total = group.total.plus(item.pending);
      }
      return Array.from(grouped.values()).sort((a, b) => b.total.minus(a.total).toNumber());
    } else if (viewMode === 'month') {
      const grouped = new Map<string, { month: string; items: PendingItem[]; total: Decimal }>();
      for (const item of pendingData) {
        if (!grouped.has(item.month)) {
          grouped.set(item.month, { month: item.month, items: [], total: new Decimal(0) });
        }
        const group = grouped.get(item.month)!;
        group.items.push(item);
        group.total = group.total.plus(item.pending);
      }
      return Array.from(grouped.values()).sort((a, b) => b.month.localeCompare(a.month));
    } else {
      const grouped = new Map<string, { departmentId: string; items: PendingItem[]; total: Decimal }>();
      for (const item of pendingData) {
        const deptId = item.employee.departmentId;
        if (!grouped.has(deptId)) {
          grouped.set(deptId, { departmentId: deptId, items: [], total: new Decimal(0) });
        }
        const group = grouped.get(deptId)!;
        group.items.push(item);
        group.total = group.total.plus(item.pending);
      }
      return Array.from(grouped.values()).sort((a, b) => b.total.minus(a.total).toNumber());
    }
  };

  const totalPending = pendingData.reduce((sum, item) => sum.plus(item.pending), new Decimal(0));

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-blue-500 border-t-transparent"></div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Pending Salaries</h1>
          <p className="text-gray-500 mt-1">View pending payments by employee, month, or department</p>
        </div>
        <div className="text-right">
          <p className="text-sm text-gray-500">Total Pending</p>
          <p className="text-2xl font-bold text-orange-600">{formatCurrency(totalPending)}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <div className="flex gap-2">
          {[
            { id: 'employee', label: 'By Employee', icon: Users },
            { id: 'month', label: 'By Month', icon: Calendar },
            { id: 'department', label: 'By Department', icon: Building2 },
          ].map((tab) => (
            <Button
              key={tab.id}
              variant={viewMode === tab.id ? 'primary' : 'secondary'}
              onClick={() => setViewMode(tab.id as ViewMode)}
            >
              <tab.icon size={18} className="mr-2" />
              {tab.label}
            </Button>
          ))}
        </div>
        <Select
          value={selectedYear}
          onChange={(e) => setSelectedYear(e.target.value)}
          options={years}
          className="w-32"
        />
      </div>

      {pendingData.length === 0 ? (
        <Card>
          <CardBody className="py-12 text-center">
            <AlertCircle className="mx-auto h-12 w-12 text-green-500 mb-4" />
            <h3 className="text-lg font-semibold text-gray-900">All Clear!</h3>
            <p className="text-gray-500 mt-2">No pending salaries for {selectedYear}</p>
          </CardBody>
        </Card>
      ) : viewMode === 'employee' ? (
        <div className="space-y-4">
          {(groupedData() as Array<{ employee: Employee; items: PendingItem[]; total: Decimal }>).map((group) => (
            <Card key={group.employee.id}>
              <CardHeader className="bg-gray-50">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-white font-bold">
                      {group.employee.name.charAt(0)}
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-900">{group.employee.name}</h3>
                      <p className="text-sm text-gray-500">{group.employee.empCode} • {getDepartmentName(group.employee.departmentId)}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-gray-500">Total Pending</p>
                    <p className="text-xl font-bold text-orange-600">{formatCurrency(group.total)}</p>
                  </div>
                </div>
              </CardHeader>
              <CardBody className="p-0">
                <div className="divide-y">
                  {group.items.map((item) => (
                    <div key={item.month} className="flex items-center justify-between px-6 py-3 hover:bg-gray-50">
                      <span className="text-gray-700">{getMonthName(item.month)}</span>
                      <span className="font-medium text-orange-600">{formatCurrency(item.pending)}</span>
                    </div>
                  ))}
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      ) : viewMode === 'month' ? (
        <div className="space-y-4">
          {(groupedData() as Array<{ month: string; items: PendingItem[]; total: Decimal }>).map((group) => (
            <Card key={group.month}>
              <CardHeader className="bg-gray-50">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-gray-900 text-lg">{getMonthName(group.month)}</h3>
                  <div className="flex items-center gap-4">
                    <Badge variant="warning">{group.items.length} employees</Badge>
                    <p className="text-xl font-bold text-orange-600">{formatCurrency(group.total)}</p>
                  </div>
                </div>
              </CardHeader>
              <CardBody className="p-0">
                <div className="divide-y">
                  {group.items.map((item) => (
                    <div key={item.employee.id} className="flex items-center justify-between px-6 py-3 hover:bg-gray-50">
                      <div>
                        <span className="font-medium text-gray-900">{item.employee.name}</span>
                        <span className="text-gray-500 ml-2">({item.employee.empCode})</span>
                      </div>
                      <span className="font-medium text-orange-600">{formatCurrency(item.pending)}</span>
                    </div>
                  ))}
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {(groupedData() as Array<{ departmentId: string; items: PendingItem[]; total: Decimal }>).map((group) => (
            <Card key={group.departmentId}>
              <CardHeader className="bg-gray-50">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-purple-500 to-purple-600 flex items-center justify-center">
                      <Building2 className="h-6 w-6 text-white" />
                    </div>
                    <h3 className="font-semibold text-gray-900 text-lg">{getDepartmentName(group.departmentId)}</h3>
                  </div>
                  <div className="flex items-center gap-4">
                    <Badge variant="warning">{group.items.length} pending</Badge>
                    <p className="text-xl font-bold text-orange-600">{formatCurrency(group.total)}</p>
                  </div>
                </div>
              </CardHeader>
              <CardBody className="p-0">
                <div className="divide-y">
                  {group.items.map((item, idx) => (
                    <div key={`${item.employee.id}-${item.month}-${idx}`} className="flex items-center justify-between px-6 py-3 hover:bg-gray-50">
                      <div>
                        <span className="font-medium text-gray-900">{item.employee.name}</span>
                        <span className="text-gray-500 ml-2">{getMonthName(item.month)}</span>
                      </div>
                      <span className="font-medium text-orange-600">{formatCurrency(item.pending)}</span>
                    </div>
                  ))}
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
