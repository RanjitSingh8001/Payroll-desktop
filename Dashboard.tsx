import { useEffect, useState, useCallback } from 'react';
import { 
  IndianRupee, 
  Users, 
  TrendingUp, 
  Clock,
  AlertCircle,
  Wallet
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { MonthPicker } from '@/components/ui/MonthPicker';
import { useApp } from '@/context/AppContext';
import { formatCurrency, getMonthName, calculateMonthlySummary, getPreviousMonths, getCurrentMonth, loadRoundingSettings } from '@/utils/calculations';
import { Employee } from '@/types';
import Decimal from 'decimal.js';

interface MonthlyStats {
  totalPayable: Decimal;
  totalPaid: Decimal;
  totalPending: Decimal;
}

interface OverallPending {
  total: Decimal;
  employees: Array<{ employee: Employee; pendingAmount: Decimal }>;
}

export function Dashboard() {
  const { refreshTrigger, activeEmployees, currentMonth, setCurrentMonth } = useApp();
  const [monthlyStats, setMonthlyStats] = useState<MonthlyStats>({
    totalPayable: new Decimal(0),
    totalPaid: new Decimal(0),
    totalPending: new Decimal(0),
  });
  const [overallPending, setOverallPending] = useState<OverallPending>({
    total: new Decimal(0),
    employees: [],
  });
  const [monthlyExpenses, setMonthlyExpenses] = useState<Array<{ month: string; amount: number }>>([]);
  const [loading, setLoading] = useState(true);

  // Load stats for selected month
  const loadMonthlyStats = useCallback(async () => {
    try {
      let totalPayable = new Decimal(0);
      let totalPaid = new Decimal(0);

      for (const emp of activeEmployees) {
        const joinMonth = emp.joinDate.substring(0, 7);
        if (joinMonth > currentMonth) continue;

        const summary = await calculateMonthlySummary(emp.id, currentMonth);
        totalPayable = totalPayable.plus(summary.earned).plus(summary.extra);
        totalPaid = totalPaid.plus(summary.paid);
      }

      const totalPending = totalPayable.minus(totalPaid);

      setMonthlyStats({
        totalPayable,
        totalPaid,
        totalPending: totalPending.lessThan(0) ? new Decimal(0) : totalPending,
      });
    } catch (error) {
      console.error('Error loading monthly stats:', error);
    }
  }, [activeEmployees, currentMonth]);

  // Load overall pending across all months
  const loadOverallPending = useCallback(async () => {
    try {
      const pendingMap = new Map<string, { employee: Employee; pendingAmount: Decimal }>();
      const months = getPreviousMonths(24);
      const current = getCurrentMonth();

      for (const emp of activeEmployees) {
        let totalEmpPending = new Decimal(0);

        for (const month of months) {
          const joinMonth = emp.joinDate.substring(0, 7);
          if (month < joinMonth) continue;
          if (month > current) continue;

          const summary = await calculateMonthlySummary(emp.id, month);
          if (summary.balance.greaterThan(0)) {
            totalEmpPending = totalEmpPending.plus(summary.balance);
          }
        }

        if (totalEmpPending.greaterThan(0)) {
          pendingMap.set(emp.id, { employee: emp, pendingAmount: totalEmpPending });
        }
      }

      const employees = Array.from(pendingMap.values()).sort((a, b) => 
        b.pendingAmount.minus(a.pendingAmount).toNumber()
      );

      const total = employees.reduce((sum, e) => sum.plus(e.pendingAmount), new Decimal(0));

      setOverallPending({ total, employees });
    } catch (error) {
      console.error('Error loading overall pending:', error);
    }
  }, [activeEmployees]);

  // Load monthly expenses chart data
  const loadMonthlyExpenses = useCallback(async () => {
    try {
      const lastSixMonths = getPreviousMonths(6).reverse();
      const expenses: Array<{ month: string; amount: number }> = [];

      for (const month of lastSixMonths) {
        let monthTotal = new Decimal(0);
        for (const emp of activeEmployees) {
          const summary = await calculateMonthlySummary(emp.id, month);
          monthTotal = monthTotal.plus(summary.paid);
        }
        expenses.push({ month, amount: monthTotal.toNumber() });
      }

      setMonthlyExpenses(expenses);
    } catch (error) {
      console.error('Error loading monthly expenses:', error);
    }
  }, [activeEmployees]);

  // Load all data
  useEffect(() => {
    const loadAll = async () => {
      setLoading(true);
      // Reload rounding settings in case they changed
      await loadRoundingSettings();
      await Promise.all([
        loadMonthlyStats(),
        loadOverallPending(),
        loadMonthlyExpenses(),
      ]);
      setLoading(false);
    };
    loadAll();
  }, [loadMonthlyStats, loadOverallPending, loadMonthlyExpenses, refreshTrigger]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-blue-500 border-t-transparent"></div>
      </div>
    );
  }

  const statCards = [
    {
      title: `Earned (${getMonthName(currentMonth).split(' ')[0]})`,
      value: formatCurrency(monthlyStats.totalPayable),
      icon: IndianRupee,
      color: 'from-blue-500 to-blue-600',
      bgColor: 'bg-blue-50',
      subtitle: 'Total salary earned',
    },
    {
      title: `Paid (${getMonthName(currentMonth).split(' ')[0]})`,
      value: formatCurrency(monthlyStats.totalPaid),
      icon: TrendingUp,
      color: 'from-green-500 to-green-600',
      bgColor: 'bg-green-50',
      subtitle: 'Already paid out',
    },
    {
      title: `To Pay (${getMonthName(currentMonth).split(' ')[0]})`,
      value: formatCurrency(monthlyStats.totalPending),
      icon: Clock,
      color: 'from-orange-500 to-orange-600',
      bgColor: 'bg-orange-50',
      subtitle: 'Balance to be paid',
    },
    {
      title: 'Active Employees',
      value: activeEmployees.length.toString(),
      icon: Users,
      color: 'from-purple-500 to-purple-600',
      bgColor: 'bg-purple-50',
      subtitle: 'Currently on payroll',
    },
  ];

  const chartData = monthlyExpenses.map(item => ({
    month: getMonthName(item.month).split(' ')[0].substring(0, 3),
    amount: item.amount,
  }));

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-gray-500 mt-1">Overview of your payroll management</p>
        </div>
        <MonthPicker value={currentMonth} onChange={setCurrentMonth} />
      </div>

      {/* Overall Pending Banner */}
      <Card className="overflow-hidden bg-gradient-to-r from-red-500 to-orange-500">
        <CardBody className="p-0">
          <div className="p-6 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="p-4 rounded-xl bg-white/20 backdrop-blur">
                <Wallet className="h-8 w-8 text-white" />
              </div>
              <div>
                <p className="text-white/80 text-sm font-medium">Overall Pending Amount (All Months)</p>
                <p className="text-3xl font-bold text-white mt-1">{formatCurrency(overallPending.total)}</p>
              </div>
            </div>
            <div className="text-right">
              <Badge variant="danger" className="bg-white/20 text-white border-0">
                {overallPending.employees.length} Employees
              </Badge>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Monthly Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {statCards.map((stat) => (
          <Card key={stat.title} className="overflow-hidden">
            <CardBody className="p-0">
              <div className={`${stat.bgColor} p-6`}>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600">{stat.title}</p>
                    <p className="text-2xl font-bold text-gray-900 mt-2">{stat.value}</p>
                    <p className="text-xs text-gray-500 mt-1">{stat.subtitle}</p>
                  </div>
                  <div className={`p-3 rounded-xl bg-gradient-to-br ${stat.color} shadow-lg`}>
                    <stat.icon className="h-6 w-6 text-white" />
                  </div>
                </div>
              </div>
            </CardBody>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly Expenses Chart */}
        <Card>
          <CardHeader>
            <h3 className="text-lg font-semibold text-gray-900">Monthly Paid Expenses</h3>
          </CardHeader>
          <CardBody>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="month" stroke="#6b7280" fontSize={12} />
                  <YAxis stroke="#6b7280" fontSize={12} tickFormatter={(v) => `₹${(v/1000).toFixed(0)}k`} />
                  <Tooltip 
                    formatter={(value) => [formatCurrency(new Decimal(value as number)), 'Amount']}
                    contentStyle={{ 
                      backgroundColor: 'white', 
                      border: '1px solid #e5e7eb',
                      borderRadius: '8px',
                      boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'
                    }}
                  />
                  <Bar 
                    dataKey="amount" 
                    fill="url(#colorGradient)" 
                    radius={[6, 6, 0, 0]}
                  />
                  <defs>
                    <linearGradient id="colorGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3b82f6" />
                      <stop offset="100%" stopColor="#1d4ed8" />
                    </linearGradient>
                  </defs>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardBody>
        </Card>

        {/* Pending Employees (Overall) */}
        <Card>
          <CardHeader className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">Pending Payments (Overall)</h3>
            <Badge variant="warning">{overallPending.employees.length} Employees</Badge>
          </CardHeader>
          <CardBody className="max-h-[340px] overflow-y-auto">
            {overallPending.employees.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-gray-500">
                <AlertCircle size={48} className="text-gray-300 mb-4" />
                <p>No pending payments</p>
              </div>
            ) : (
              <div className="space-y-3">
                {overallPending.employees.slice(0, 10).map(({ employee, pendingAmount }) => (
                  <PendingEmployeeRow 
                    key={employee.id} 
                    employee={employee} 
                    amount={pendingAmount} 
                  />
                ))}
                {overallPending.employees.length > 10 && (
                  <p className="text-center text-sm text-gray-500 pt-2">
                    And {overallPending.employees.length - 10} more...
                  </p>
                )}
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function PendingEmployeeRow({ employee, amount }: { employee: Employee; amount: Decimal }) {
  return (
    <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-white font-semibold text-sm">
          {employee.name.charAt(0).toUpperCase()}
        </div>
        <div>
          <p className="font-medium text-gray-900">{employee.name}</p>
          <p className="text-sm text-gray-500">{employee.empCode}</p>
        </div>
      </div>
      <div className="text-right">
        <p className="font-semibold text-orange-600">{formatCurrency(amount)}</p>
        <p className="text-xs text-gray-500">Total Pending</p>
      </div>
    </div>
  );
}
