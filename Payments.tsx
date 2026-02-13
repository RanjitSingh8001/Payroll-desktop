import { useState, useEffect, useCallback } from 'react';
import { format } from 'date-fns';
import { Plus, Search, FileText, Trash2 } from 'lucide-react';
import Decimal from 'decimal.js';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { DataTable } from '@/components/ui/DataTable';
import { useApp } from '@/context/AppContext';
import * as db from '@/db/database';
import { Payment, Employee } from '@/types';
import { 
  formatCurrency, 
  parseDecimal, 
  calculateMonthlySummary, 
  getEmployeePendingMonths,
  getMonthName,
  getCurrentMonth,
  validatePayment,
  getSuggestedAmounts,
  applyRounding
} from '@/utils/calculations';
import { generateSalarySlip } from '@/utils/pdfGenerator';

interface PaymentWithEmployee extends Payment {
  employee: Employee;
}

export function Payments() {
  const { activeEmployees, settings, triggerRefresh, refreshTrigger } = useApp();
  const [payments, setPayments] = useState<PaymentWithEmployee[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('all');
  
  // Payment modal state
  const [showModal, setShowModal] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [pendingMonths, setPendingMonths] = useState<Array<{ month: string; pending: Decimal }>>([]);
  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    type: 'salary' as 'salary' | 'advance' | 'extra' | 'adjustment',
    salaryMonth: getCurrentMonth(),
    paymentDate: format(new Date(), 'yyyy-MM-dd'),
    remark: '',
  });
  const [preview, setPreview] = useState<{
    earned: Decimal;
    advance: Decimal;
    extra: Decimal;
    paid: Decimal;
    balance: Decimal;
  } | null>(null);
  const [error, setError] = useState('');

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const allPayments = await db.getAllPayments();
      const employeeMap = new Map(activeEmployees.map(e => [e.id, e]));
      
      const paymentsWithEmployee: PaymentWithEmployee[] = allPayments
        .map(p => ({
          ...p,
          employee: employeeMap.get(p.empId)!
        }))
        .filter(p => p.employee)
        .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
      
      setPayments(paymentsWithEmployee);
    } catch (error) {
      console.error('Error loading payments:', error);
    } finally {
      setLoading(false);
    }
  }, [activeEmployees]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments, refreshTrigger]);

  const loadPendingMonths = async (empId: string) => {
    const pending = await getEmployeePendingMonths(empId);
    setPendingMonths(pending);
    return pending;
  };

  const loadPreview = async (empId: string, month: string) => {
    const summary = await calculateMonthlySummary(empId, month);
    setPreview(summary);
    return summary;
  };

  const handleOpenModal = async (employee?: Employee) => {
    setError('');
    setPaymentForm({
      amount: '',
      type: 'salary',
      salaryMonth: getCurrentMonth(),
      paymentDate: format(new Date(), 'yyyy-MM-dd'),
      remark: '',
    });
    
    if (employee) {
      setSelectedEmployee(employee);
      const pending = await loadPendingMonths(employee.id);
      if (pending.length > 0) {
        setPaymentForm(prev => ({ ...prev, salaryMonth: pending[0].month }));
        await loadPreview(employee.id, pending[0].month);
      }
    } else {
      setSelectedEmployee(null);
      setPendingMonths([]);
      setPreview(null);
    }
    
    setShowModal(true);
  };

  const handleEmployeeChange = async (empId: string) => {
    const emp = activeEmployees.find(e => e.id === empId);
    if (emp) {
      setSelectedEmployee(emp);
      const pending = await loadPendingMonths(empId);
      if (pending.length > 0) {
        setPaymentForm(prev => ({ ...prev, salaryMonth: pending[0].month }));
        await loadPreview(empId, pending[0].month);
      } else {
        setPaymentForm(prev => ({ ...prev, salaryMonth: getCurrentMonth() }));
        await loadPreview(empId, getCurrentMonth());
      }
    }
  };

  const handleMonthChange = async (month: string) => {
    setPaymentForm(prev => ({ ...prev, salaryMonth: month }));
    if (selectedEmployee) {
      await loadPreview(selectedEmployee.id, month);
    }
  };

  const handleSubmitPayment = async () => {
    if (!selectedEmployee) {
      setError('Please select an employee');
      return;
    }
    
    if (!paymentForm.amount || parseFloat(paymentForm.amount) <= 0) {
      setError('Please enter a valid amount');
      return;
    }

    const amount = parseDecimal(paymentForm.amount);
    const totalPending = preview?.balance || new Decimal(0);
    
    const validation = validatePayment(totalPending, amount, paymentForm.type);
    if (!validation.valid && paymentForm.type === 'salary') {
      setError(validation.message);
      return;
    }

    try {
      await db.addPayment({
        empId: selectedEmployee.id,
        paymentDate: paymentForm.paymentDate,
        salaryMonth: paymentForm.salaryMonth,
        type: paymentForm.type,
        amount: paymentForm.amount,
        remark: paymentForm.remark,
      });

      triggerRefresh();
      setShowModal(false);
      await loadPayments();
    } catch (error) {
      console.error('Error saving payment:', error);
      setError('Error saving payment');
    }
  };

  const handleDeletePayment = async (payment: Payment) => {
    if (!window.confirm('Are you sure you want to delete this payment? This action will be logged.')) {
      return;
    }

    try {
      await db.deletePayment(payment.id);
      triggerRefresh();
      await loadPayments();
    } catch (error) {
      console.error('Error deleting payment:', error);
    }
  };

  const handleGenerateSlip = async (payment: PaymentWithEmployee) => {
    const summary = await calculateMonthlySummary(payment.empId, payment.salaryMonth);
    const attendance = await db.getAttendance(payment.empId, payment.salaryMonth);
    
    await generateSalarySlip(
      payment.employee,
      payment.salaryMonth,
      summary.earned,
      summary.advance,
      summary.extra,
      summary.paid,
      summary.balance,
      attendance || null,
      settings,
      summary.breakdown
    );
  };

  const filteredPayments = payments.filter(p => {
    const matchesSearch = 
      p.employee.name.toLowerCase().includes(search.toLowerCase()) ||
      p.employee.empCode.toLowerCase().includes(search.toLowerCase());
    const matchesType = filterType === 'all' || p.type === filterType;
    return matchesSearch && matchesType;
  });

  const getTypeColor = (type: string): 'success' | 'warning' | 'info' | 'default' => {
    switch (type) {
      case 'salary': return 'success';
      case 'advance': return 'warning';
      case 'extra': return 'info';
      default: return 'default';
    }
  };

  const columns = [
    {
      key: 'date',
      header: 'Date',
      render: (p: PaymentWithEmployee) => format(new Date(p.paymentDate), 'dd MMM yyyy')
    },
    { key: 'empCode', header: 'Code', render: (p: PaymentWithEmployee) => p.employee.empCode },
    { key: 'name', header: 'Employee', render: (p: PaymentWithEmployee) => p.employee.name },
    { key: 'month', header: 'For Month', render: (p: PaymentWithEmployee) => getMonthName(p.salaryMonth) },
    {
      key: 'type',
      header: 'Type',
      render: (p: PaymentWithEmployee) => (
        <Badge variant={getTypeColor(p.type)}>
          {p.type.charAt(0).toUpperCase() + p.type.slice(1)}
        </Badge>
      )
    },
    {
      key: 'amount',
      header: 'Amount',
      render: (p: PaymentWithEmployee) => (
        <span className="font-semibold text-green-600">
          {formatCurrency(parseDecimal(p.amount))}
        </span>
      )
    },
    { key: 'remark', header: 'Remark', render: (p: PaymentWithEmployee) => p.remark || '-' },
    {
      key: 'actions',
      header: 'Actions',
      render: (p: PaymentWithEmployee) => (
        <div className="flex items-center gap-1">
          <button
            onClick={(e) => { e.stopPropagation(); handleGenerateSlip(p); }}
            className="p-1.5 rounded hover:bg-blue-100 text-blue-600 transition-colors"
            title="Generate Slip"
          >
            <FileText size={16} />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); handleDeletePayment(p); }}
            className="p-1.5 rounded hover:bg-red-100 text-red-600 transition-colors"
            title="Delete"
          >
            <Trash2 size={16} />
          </button>
        </div>
      )
    }
  ];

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
          <h1 className="text-2xl font-bold text-gray-900">Payments</h1>
          <p className="text-gray-500 mt-1">Record and manage employee payments</p>
        </div>
        <Button onClick={() => handleOpenModal()}>
          <Plus size={20} className="mr-2" />
          New Payment
        </Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex-1 min-w-[200px]">
              <Input
                placeholder="Search by name or code..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                icon={<Search size={18} />}
              />
            </div>
            <Select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              options={[
                { value: 'all', label: 'All Types' },
                { value: 'salary', label: 'Salary' },
                { value: 'advance', label: 'Advance' },
                { value: 'extra', label: 'Extra/Bonus' },
                { value: 'adjustment', label: 'Adjustment' },
              ]}
              className="w-40"
            />
          </div>
        </CardHeader>
        <CardBody className="p-0">
          <DataTable
            columns={columns}
            data={filteredPayments}
            keyExtractor={(p) => p.id}
            emptyMessage="No payments found"
          />
        </CardBody>
      </Card>

      {/* Payment Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title="New Payment"
        size="lg"
      >
        <div className="space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
              {error}
            </div>
          )}

          <Select
            label="Employee"
            value={selectedEmployee?.id || ''}
            onChange={(e) => handleEmployeeChange(e.target.value)}
            options={[
              { value: '', label: 'Select Employee' },
              ...activeEmployees.map(e => ({ value: e.id, label: `${e.empCode} - ${e.name}` }))
            ]}
          />

          {selectedEmployee && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <Select
                  label="Payment Type"
                  value={paymentForm.type}
                  onChange={(e) => setPaymentForm({ ...paymentForm, type: e.target.value as typeof paymentForm.type })}
                  options={[
                    { value: 'salary', label: 'Salary Payment' },
                    { value: 'advance', label: 'Advance' },
                    { value: 'extra', label: 'Extra / Bonus' },
                    { value: 'adjustment', label: 'Adjustment' },
                  ]}
                />
                <Select
                  label="For Month"
                  value={paymentForm.salaryMonth}
                  onChange={(e) => handleMonthChange(e.target.value)}
                  options={[
                    ...pendingMonths.map(p => ({ 
                      value: p.month, 
                      label: `${getMonthName(p.month)} (Pending: ${formatCurrency(p.pending)})` 
                    })),
                    { value: getCurrentMonth(), label: getMonthName(getCurrentMonth()) }
                  ]}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Payment Date"
                  type="date"
                  value={paymentForm.paymentDate}
                  onChange={(e) => setPaymentForm({ ...paymentForm, paymentDate: e.target.value })}
                />
                <div>
                  <Input
                    label="Amount (₹)"
                    type="number"
                    value={paymentForm.amount}
                    onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                    placeholder="Enter amount"
                  />
                  {/* Quick amount buttons */}
                  {preview && preview.balance.greaterThan(0) && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <span className="text-xs text-gray-500">Quick amounts:</span>
                      {getSuggestedAmounts(preview.balance).map((amt, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setPaymentForm({ ...paymentForm, amount: amt.toString() })}
                          className="px-2 py-1 text-xs bg-blue-50 text-blue-600 rounded hover:bg-blue-100 transition-colors"
                        >
                          {formatCurrency(amt)}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setPaymentForm({ ...paymentForm, amount: applyRounding(preview.balance).toString() })}
                        className="px-2 py-1 text-xs bg-green-50 text-green-600 rounded hover:bg-green-100 transition-colors font-medium"
                      >
                        Full: {formatCurrency(preview.balance)}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <Input
                label="Remark (Optional)"
                value={paymentForm.remark}
                onChange={(e) => setPaymentForm({ ...paymentForm, remark: e.target.value })}
                placeholder="Add a note"
              />

              {/* Preview */}
              {preview && (
                <div className="bg-gray-50 rounded-lg p-4 space-y-2">
                  <h4 className="font-semibold text-gray-900 mb-3">Payment Preview</h4>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-600">Earned:</span>
                      <span className="font-medium">{formatCurrency(preview.earned)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Extra:</span>
                      <span className="font-medium">{formatCurrency(preview.extra)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Advance:</span>
                      <span className="font-medium text-red-600">-{formatCurrency(preview.advance)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Paid:</span>
                      <span className="font-medium">{formatCurrency(preview.paid)}</span>
                    </div>
                    <div className="col-span-2 border-t pt-2 flex justify-between">
                      <span className="font-semibold text-gray-900">Balance Due:</span>
                      <span className="font-bold text-blue-600">{formatCurrency(preview.balance)}</span>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          <div className="flex justify-end gap-3 pt-4">
            <Button variant="secondary" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button onClick={handleSubmitPayment} disabled={!selectedEmployee}>
              Save Payment
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
