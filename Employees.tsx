import { useState } from 'react';
import { Plus, Search, Edit, UserCheck, UserX, IndianRupee, History, TrendingUp, ChevronDown, ChevronUp } from 'lucide-react';
import { format } from 'date-fns';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { DataTable } from '@/components/ui/DataTable';
import { useApp } from '@/context/AppContext';
import * as db from '@/db/database';
import { Employee, SalaryHistory, HRAMode, OTRateType } from '@/types';
import { formatCurrency, parseDecimal, getCurrentMonth, getMonthName } from '@/utils/calculations';

export function Employees() {
  const { employees, departments, loadEmployees, triggerRefresh } = useApp();
  const [search, setSearch] = useState('');
  const [filterDept, setFilterDept] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [showModal, setShowModal] = useState(false);
  const [showSalaryModal, setShowSalaryModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showIncrementModal, setShowIncrementModal] = useState(false);
  const [showEffectiveFromModal, setShowEffectiveFromModal] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [salaryHistory, setSalaryHistory] = useState<SalaryHistory[]>([]);
  const [salaryStructureExpanded, setSalaryStructureExpanded] = useState(true);
  const [statutoryExpanded, setStatutoryExpanded] = useState(true);

  // Form state
  const [formData, setFormData] = useState({
    empCode: '',
    name: '',
    mobile: '',
    departmentId: '',
    salaryType: 'monthly' as 'monthly' | 'daily',
    joinDate: format(new Date(), 'yyyy-MM-dd'),
    // Salary structure
    basicMonthly: '',
    daMonthly: '',
    otherAllowance: '',
    hraMode: 'auto' as HRAMode,
    hraAmount: '',
    otRate: '',
    otRateType: 'per_day' as OTRateType,
    // Statutory
    epfApplicable: false,
    uanNumber: '',
    esiApplicable: false,
    esiNumber: '',
  });

  const [salaryFormData, setSalaryFormData] = useState({
    basicMonthly: '',
    daMonthly: '',
    otherAllowance: '',
    hraMode: 'auto' as HRAMode,
    hraAmount: '',
    otRate: '',
    otRateType: 'per_day' as OTRateType,
    effectiveFrom: getCurrentMonth() + '-01',
  });

  const [incrementFormData, setIncrementFormData] = useState({
    type: 'percentage' as 'percentage' | 'fixed',
    value: '',
    effectiveMonth: getCurrentMonth(),
    effectiveYear: new Date().getFullYear().toString(),
  });

  const [effectiveFromData, setEffectiveFromData] = useState({
    month: getCurrentMonth(),
  });

  const [pendingSalaryEdit, setPendingSalaryEdit] = useState<Partial<typeof formData> | null>(null);

  const [errors, setErrors] = useState<Record<string, string>>({});

  // Filter employees
  const filteredEmployees = employees.filter((emp) => {
    const matchesSearch = 
      emp.name.toLowerCase().includes(search.toLowerCase()) ||
      emp.empCode.toLowerCase().includes(search.toLowerCase()) ||
      emp.mobile.includes(search);
    const matchesDept = !filterDept || emp.departmentId === filterDept;
    const matchesStatus = 
      filterStatus === 'all' || 
      (filterStatus === 'active' && emp.active) ||
      (filterStatus === 'inactive' && !emp.active);
    return matchesSearch && matchesDept && matchesStatus;
  });

  const resetForm = () => {
    setFormData({
      empCode: '',
      name: '',
      mobile: '',
      departmentId: departments[0]?.id || '',
      salaryType: 'monthly',
      joinDate: format(new Date(), 'yyyy-MM-dd'),
      basicMonthly: '',
      daMonthly: '',
      otherAllowance: '',
      hraMode: 'auto',
      hraAmount: '',
      otRate: '',
      otRateType: 'per_day',
      epfApplicable: false,
      uanNumber: '',
      esiApplicable: false,
      esiNumber: '',
    });
    setErrors({});
    setEditingEmployee(null);
    setPendingSalaryEdit(null);
  };

  const handleOpenModal = async (employee?: Employee) => {
    if (employee) {
      setEditingEmployee(employee);
      // Load current salary structure
      const history = await db.getSalaryHistory(employee.id);
      const currentSalary = history[0];
      
      setFormData({
        empCode: employee.empCode,
        name: employee.name,
        mobile: employee.mobile,
        departmentId: employee.departmentId,
        salaryType: employee.salaryType,
        joinDate: employee.joinDate,
        basicMonthly: currentSalary?.basicMonthly || currentSalary?.salaryAmount || '',
        daMonthly: currentSalary?.daMonthly || '',
        otherAllowance: currentSalary?.otherAllowance || '',
        hraMode: currentSalary?.hraMode || 'auto',
        hraAmount: currentSalary?.hraAmount || '',
        otRate: currentSalary?.otRate || '',
        otRateType: currentSalary?.otRateType || 'per_day',
        epfApplicable: employee.epfApplicable || false,
        uanNumber: employee.uanNumber || '',
        esiApplicable: employee.esiApplicable || false,
        esiNumber: employee.esiNumber || '',
      });
    } else {
      resetForm();
      setFormData(prev => ({ ...prev, departmentId: departments[0]?.id || '' }));
    }
    setShowModal(true);
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!formData.empCode.trim()) newErrors.empCode = 'Employee code is required';
    if (!formData.name.trim()) newErrors.name = 'Name is required';
    if (!formData.mobile.trim()) newErrors.mobile = 'Mobile is required';
    if (!formData.departmentId) newErrors.departmentId = 'Department is required';
    if (!formData.joinDate) newErrors.joinDate = 'Join date is required';
    if (!editingEmployee && !formData.basicMonthly) newErrors.basicMonthly = 'Basic salary is required';
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;

    try {
      if (editingEmployee) {
        // Check if salary structure changed
        const history = await db.getSalaryHistory(editingEmployee.id);
        const currentSalary = history[0];
        
        const salaryChanged = 
          formData.basicMonthly !== (currentSalary?.basicMonthly || currentSalary?.salaryAmount || '') ||
          formData.daMonthly !== (currentSalary?.daMonthly || '') ||
          formData.otherAllowance !== (currentSalary?.otherAllowance || '') ||
          formData.hraMode !== (currentSalary?.hraMode || 'auto') ||
          formData.hraAmount !== (currentSalary?.hraAmount || '') ||
          formData.otRate !== (currentSalary?.otRate || '') ||
          formData.otRateType !== (currentSalary?.otRateType || 'per_day');

        // Update employee basic info and statutory
        await db.updateEmployee(editingEmployee.id, {
          empCode: formData.empCode,
          name: formData.name,
          mobile: formData.mobile,
          departmentId: formData.departmentId,
          salaryType: formData.salaryType,
          joinDate: formData.joinDate,
          epfApplicable: formData.epfApplicable,
          uanNumber: formData.uanNumber,
          esiApplicable: formData.esiApplicable,
          esiNumber: formData.esiNumber,
        });

        if (salaryChanged && formData.basicMonthly) {
          // Show effective from dialog
          setPendingSalaryEdit({
            basicMonthly: formData.basicMonthly,
            daMonthly: formData.daMonthly,
            otherAllowance: formData.otherAllowance,
            hraMode: formData.hraMode,
            hraAmount: formData.hraAmount,
            otRate: formData.otRate,
            otRateType: formData.otRateType,
          });
          setEffectiveFromData({ month: getCurrentMonth() });
          setShowModal(false);
          setShowEffectiveFromModal(true);
          return;
        }
      } else {
        // Calculate total salary for legacy field
        const totalSalary = parseDecimal(formData.basicMonthly)
          .plus(parseDecimal(formData.daMonthly))
          .plus(parseDecimal(formData.otherAllowance));

        const newEmp = await db.addEmployee({
          empCode: formData.empCode,
          name: formData.name,
          mobile: formData.mobile,
          departmentId: formData.departmentId,
          salaryType: formData.salaryType,
          joinDate: formData.joinDate,
          active: true,
          epfApplicable: formData.epfApplicable,
          uanNumber: formData.uanNumber,
          esiApplicable: formData.esiApplicable,
          esiNumber: formData.esiNumber,
        });

        // Add initial salary with structure
        await db.addSalaryRevision(
          newEmp.id,
          totalSalary.toString(),
          formData.joinDate,
          {
            basicMonthly: formData.basicMonthly,
            daMonthly: formData.daMonthly,
            otherAllowance: formData.otherAllowance,
            hraMode: formData.hraMode,
            hraAmount: formData.hraAmount,
            otRate: formData.otRate,
            otRateType: formData.otRateType,
          }
        );
      }

      await loadEmployees();
      triggerRefresh();
      setShowModal(false);
      resetForm();
    } catch (error) {
      console.error('Error saving employee:', error);
    }
  };

  const handleEffectiveFromSubmit = async () => {
    if (!editingEmployee || !pendingSalaryEdit) return;

    const totalSalary = parseDecimal(pendingSalaryEdit.basicMonthly || '0')
      .plus(parseDecimal(pendingSalaryEdit.daMonthly || '0'))
      .plus(parseDecimal(pendingSalaryEdit.otherAllowance || '0'));

    await db.addSalaryRevision(
      editingEmployee.id,
      totalSalary.toString(),
      effectiveFromData.month + '-01',
      {
        basicMonthly: pendingSalaryEdit.basicMonthly,
        daMonthly: pendingSalaryEdit.daMonthly,
        otherAllowance: pendingSalaryEdit.otherAllowance,
        hraMode: pendingSalaryEdit.hraMode as HRAMode,
        hraAmount: pendingSalaryEdit.hraAmount,
        otRate: pendingSalaryEdit.otRate,
        otRateType: pendingSalaryEdit.otRateType as OTRateType,
      }
    );

    await loadEmployees();
    triggerRefresh();
    setShowEffectiveFromModal(false);
    setPendingSalaryEdit(null);
    resetForm();
  };

  const handleToggleStatus = async (emp: Employee) => {
    await db.toggleEmployeeStatus(emp.id);
    await loadEmployees();
    triggerRefresh();
  };

  const handleOpenSalaryModal = async (emp: Employee) => {
    setSelectedEmployee(emp);
    const history = await db.getSalaryHistory(emp.id);
    const current = history[0];
    
    setSalaryFormData({
      basicMonthly: current?.basicMonthly || current?.salaryAmount || '',
      daMonthly: current?.daMonthly || '',
      otherAllowance: current?.otherAllowance || '',
      hraMode: current?.hraMode || 'auto',
      hraAmount: current?.hraAmount || '',
      otRate: current?.otRate || '',
      otRateType: current?.otRateType || 'per_day',
      effectiveFrom: getCurrentMonth() + '-01',
    });
    setShowSalaryModal(true);
  };

  const handleSalarySubmit = async () => {
    if (!selectedEmployee || !salaryFormData.basicMonthly) return;

    const totalSalary = parseDecimal(salaryFormData.basicMonthly)
      .plus(parseDecimal(salaryFormData.daMonthly))
      .plus(parseDecimal(salaryFormData.otherAllowance));

    try {
      await db.addSalaryRevision(
        selectedEmployee.id,
        totalSalary.toString(),
        salaryFormData.effectiveFrom,
        {
          basicMonthly: salaryFormData.basicMonthly,
          daMonthly: salaryFormData.daMonthly,
          otherAllowance: salaryFormData.otherAllowance,
          hraMode: salaryFormData.hraMode,
          hraAmount: salaryFormData.hraAmount,
          otRate: salaryFormData.otRate,
          otRateType: salaryFormData.otRateType,
        }
      );
      triggerRefresh();
      setShowSalaryModal(false);
    } catch (error) {
      console.error('Error saving salary revision:', error);
    }
  };

  const handleViewHistory = async (emp: Employee) => {
    setSelectedEmployee(emp);
    const history = await db.getSalaryHistory(emp.id);
    setSalaryHistory(history);
    setShowHistoryModal(true);
  };

  const handleOpenIncrementModal = async (emp: Employee) => {
    setSelectedEmployee(emp);
    setIncrementFormData({
      type: 'percentage',
      value: '',
      effectiveMonth: getCurrentMonth(),
      effectiveYear: new Date().getFullYear().toString(),
    });
    setShowIncrementModal(true);
  };

  const handleIncrementSubmit = async () => {
    if (!selectedEmployee || !incrementFormData.value) return;

    const history = await db.getSalaryHistory(selectedEmployee.id);
    const current = history[0];
    if (!current) return;

    const currentBasic = parseDecimal(current.basicMonthly || current.salaryAmount || '0');
    const currentDA = parseDecimal(current.daMonthly || '0');
    
    let newBasic = currentBasic;
    let newDA = currentDA;

    if (incrementFormData.type === 'percentage') {
      const pct = parseDecimal(incrementFormData.value).dividedBy(100);
      newBasic = currentBasic.plus(currentBasic.times(pct));
      newDA = currentDA.plus(currentDA.times(pct));
    } else {
      // Fixed amount - add to basic only
      newBasic = currentBasic.plus(parseDecimal(incrementFormData.value));
    }

    const totalSalary = newBasic.plus(newDA).plus(parseDecimal(current.otherAllowance || '0'));

    await db.addSalaryRevision(
      selectedEmployee.id,
      totalSalary.toString(),
      incrementFormData.effectiveMonth + '-01',
      {
        basicMonthly: newBasic.toString(),
        daMonthly: newDA.toString(),
        otherAllowance: current.otherAllowance,
        hraMode: current.hraMode,
        hraAmount: current.hraAmount,
        otRate: current.otRate,
        otRateType: current.otRateType,
      }
    );

    triggerRefresh();
    setShowIncrementModal(false);
  };

  const getDepartmentName = (deptId: string) => {
    return departments.find(d => d.id === deptId)?.name || 'Unknown';
  };

  const years = Array.from({ length: 5 }, (_, i) => {
    const year = new Date().getFullYear() + i;
    return { value: year.toString(), label: year.toString() };
  });

  const months = Array.from({ length: 12 }, (_, i) => {
    const date = new Date(2024, i, 1);
    return { 
      value: format(date, 'yyyy-MM').replace('2024', incrementFormData.effectiveYear), 
      label: format(date, 'MMMM') 
    };
  });

  const columns = [
    { key: 'empCode', header: 'Code' },
    { key: 'name', header: 'Name' },
    { 
      key: 'department', 
      header: 'Department',
      render: (emp: Employee) => getDepartmentName(emp.departmentId)
    },
    { 
      key: 'salaryType', 
      header: 'Type',
      render: (emp: Employee) => (
        <Badge variant={emp.salaryType === 'monthly' ? 'info' : 'default'}>
          {emp.salaryType === 'monthly' ? 'Monthly' : 'Daily'}
        </Badge>
      )
    },
    { key: 'mobile', header: 'Mobile' },
    { 
      key: 'joinDate', 
      header: 'Joined',
      render: (emp: Employee) => format(new Date(emp.joinDate), 'dd MMM yyyy')
    },
    {
      key: 'statutory',
      header: 'PF/ESI',
      render: (emp: Employee) => (
        <div className="flex gap-1">
          {emp.epfApplicable && <Badge variant="info" className="text-[10px]">PF</Badge>}
          {emp.esiApplicable && <Badge variant="warning" className="text-[10px]">ESI</Badge>}
          {!emp.epfApplicable && !emp.esiApplicable && <span className="text-gray-400">-</span>}
        </div>
      )
    },
    {
      key: 'status',
      header: 'Status',
      render: (emp: Employee) => (
        <Badge variant={emp.active ? 'success' : 'danger'}>
          {emp.active ? 'Active' : 'Inactive'}
        </Badge>
      )
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (emp: Employee) => (
        <div className="flex items-center gap-1">
          <button
            onClick={(e) => { e.stopPropagation(); handleOpenModal(emp); }}
            className="p-1.5 rounded hover:bg-blue-100 text-blue-600 transition-colors"
            title="Edit"
          >
            <Edit size={16} />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); handleOpenSalaryModal(emp); }}
            className="p-1.5 rounded hover:bg-green-100 text-green-600 transition-colors"
            title="Salary Revision"
          >
            <IndianRupee size={16} />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); handleOpenIncrementModal(emp); }}
            className="p-1.5 rounded hover:bg-orange-100 text-orange-600 transition-colors"
            title="Apply Increment"
          >
            <TrendingUp size={16} />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); handleViewHistory(emp); }}
            className="p-1.5 rounded hover:bg-purple-100 text-purple-600 transition-colors"
            title="View Salary History"
          >
            <History size={16} />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); handleToggleStatus(emp); }}
            className={`p-1.5 rounded transition-colors ${
              emp.active 
                ? 'hover:bg-red-100 text-red-600' 
                : 'hover:bg-green-100 text-green-600'
            }`}
            title={emp.active ? 'Deactivate' : 'Activate'}
          >
            {emp.active ? <UserX size={16} /> : <UserCheck size={16} />}
          </button>
        </div>
      )
    }
  ];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Employees</h1>
          <p className="text-gray-500 mt-1">Manage your workforce</p>
        </div>
        <Button onClick={() => handleOpenModal()}>
          <Plus size={20} className="mr-2" />
          Add Employee
        </Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex-1 min-w-[200px]">
              <Input
                placeholder="Search by name, code, or mobile..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                icon={<Search size={18} />}
              />
            </div>
            <Select
              value={filterDept}
              onChange={(e) => setFilterDept(e.target.value)}
              options={[
                { value: '', label: 'All Departments' },
                ...departments.map(d => ({ value: d.id, label: d.name }))
              ]}
              className="w-48"
            />
            <Select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              options={[
                { value: 'all', label: 'All Status' },
                { value: 'active', label: 'Active' },
                { value: 'inactive', label: 'Inactive' },
              ]}
              className="w-40"
            />
          </div>
        </CardHeader>
        <CardBody className="p-0">
          <DataTable
            columns={columns}
            data={filteredEmployees}
            keyExtractor={(emp) => emp.id}
            emptyMessage="No employees found"
          />
        </CardBody>
      </Card>

      {/* Add/Edit Employee Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => { setShowModal(false); resetForm(); }}
        title={editingEmployee ? 'Edit Employee' : 'Add New Employee'}
        size="xl"
      >
        <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-2">
          {/* Basic Info */}
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Employee Code"
              value={formData.empCode}
              onChange={(e) => setFormData({ ...formData, empCode: e.target.value })}
              error={errors.empCode}
              placeholder="EMP001"
            />
            <Input
              label="Full Name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              error={errors.name}
              placeholder="John Doe"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Mobile Number"
              value={formData.mobile}
              onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
              error={errors.mobile}
              placeholder="+91 9876543210"
            />
            <Select
              label="Department"
              value={formData.departmentId}
              onChange={(e) => setFormData({ ...formData, departmentId: e.target.value })}
              options={departments.map(d => ({ value: d.id, label: d.name }))}
              error={errors.departmentId}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Select
              label="Salary Type"
              value={formData.salaryType}
              onChange={(e) => setFormData({ ...formData, salaryType: e.target.value as 'monthly' | 'daily' })}
              options={[
                { value: 'monthly', label: 'Monthly Salary' },
                { value: 'daily', label: 'Daily Wage' },
              ]}
            />
            <Input
              label="Join Date"
              type="date"
              value={formData.joinDate}
              onChange={(e) => setFormData({ ...formData, joinDate: e.target.value })}
              error={errors.joinDate}
            />
          </div>

          {/* Salary Structure Section */}
          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={() => setSalaryStructureExpanded(!salaryStructureExpanded)}
              className="w-full flex items-center justify-between px-4 py-3 bg-gradient-to-r from-blue-50 to-indigo-50 hover:bg-blue-100 transition-colors"
            >
              <span className="font-semibold text-gray-900">Salary Structure</span>
              {salaryStructureExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
            </button>
            {salaryStructureExpanded && (
              <div className="p-4 space-y-4">
                <div className={`grid ${(formData.epfApplicable || formData.esiApplicable) ? 'grid-cols-2' : 'grid-cols-1'} gap-4`}>
                  <Input
                    label="Basic Monthly Salary (₹)"
                    type="number"
                    value={formData.basicMonthly}
                    onChange={(e) => setFormData({ ...formData, basicMonthly: e.target.value })}
                    error={errors.basicMonthly}
                    placeholder="15000"
                  />
                  {/* DA only visible if PF/ESI is selected */}
                  {(formData.epfApplicable || formData.esiApplicable) && (
                    <Input
                      label="DA Monthly Salary (₹)"
                      type="number"
                      value={formData.daMonthly}
                      onChange={(e) => setFormData({ ...formData, daMonthly: e.target.value })}
                      placeholder="5000"
                    />
                  )}
                </div>
                <Input
                  label="Other Allowance Monthly (₹) - Optional"
                  type="number"
                  value={formData.otherAllowance}
                  onChange={(e) => setFormData({ ...formData, otherAllowance: e.target.value })}
                  placeholder="0"
                />
                {/* HRA only visible if PF/ESI is selected */}
                {(formData.epfApplicable || formData.esiApplicable) && (
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-gray-700">HRA Mode</label>
                    <div className="flex items-center gap-6">
                      <label className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="hraMode"
                          checked={formData.hraMode === 'auto'}
                          onChange={() => setFormData({ ...formData, hraMode: 'auto', hraAmount: '' })}
                          className="h-4 w-4 text-blue-600"
                        />
                        <span className="text-sm">Auto 35% of Basic</span>
                      </label>
                      <label className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="hraMode"
                          checked={formData.hraMode === 'manual'}
                          onChange={() => setFormData({ ...formData, hraMode: 'manual' })}
                          className="h-4 w-4 text-blue-600"
                        />
                        <span className="text-sm">Manual Amount</span>
                      </label>
                      {formData.hraMode === 'manual' && (
                        <Input
                          type="number"
                          value={formData.hraAmount}
                          onChange={(e) => setFormData({ ...formData, hraAmount: e.target.value })}
                          placeholder="HRA Amount"
                          className="w-32"
                        />
                      )}
                    </div>
                  </div>
                )}
                {/* OT Rate - show different info based on PF/ESI */}
                {(formData.epfApplicable || formData.esiApplicable) && (
                  <div className="grid grid-cols-2 gap-4">
                    <Input
                      label="OT Rate (₹) - Leave blank for auto"
                      type="number"
                      value={formData.otRate}
                      onChange={(e) => setFormData({ ...formData, otRate: e.target.value })}
                      placeholder="Auto: Basic/Days"
                    />
                    <Select
                      label="OT Rate Type"
                      value={formData.otRateType}
                      onChange={(e) => setFormData({ ...formData, otRateType: e.target.value as OTRateType })}
                      options={[
                        { value: 'per_day', label: 'Per Day' },
                        { value: 'per_hour', label: 'Per Hour' },
                      ]}
                    />
                  </div>
                )}
                <p className="text-xs text-gray-500 bg-blue-50 p-2 rounded">
                  {(formData.epfApplicable || formData.esiApplicable) ? (
                    <>
                      <strong>With PF/ESI:</strong> Employee gets Basic + DA + HRA + OT (separate).<br/>
                      <strong>OT Formula:</strong> (Basic Earned + DA Earned + HRA Earned) ÷ Days in Month × OT Days
                    </>
                  ) : (
                    <>
                      <strong>Without PF/ESI:</strong> Employee gets Basic only. No DA, HRA.<br/>
                      OT Days are included in Total Payable Days = Duty + Off + Leave + OT Days
                    </>
                  )}
                </p>
              </div>
            )}
          </div>

          {/* Statutory Eligibility Section */}
          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={() => setStatutoryExpanded(!statutoryExpanded)}
              className="w-full flex items-center justify-between px-4 py-3 bg-gradient-to-r from-green-50 to-emerald-50 hover:bg-green-100 transition-colors"
            >
              <span className="font-semibold text-gray-900">Statutory Eligibility</span>
              {statutoryExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
            </button>
            {statutoryExpanded && (
              <div className="p-4 space-y-4">
                <div className="flex items-start gap-4">
                  <label className="flex items-center gap-2 pt-2">
                    <input
                      type="checkbox"
                      checked={formData.epfApplicable}
                      onChange={(e) => setFormData({ ...formData, epfApplicable: e.target.checked, uanNumber: e.target.checked ? formData.uanNumber : '' })}
                      className="h-5 w-5 rounded border-gray-300 text-blue-600"
                    />
                    <span className="text-sm font-medium">EPF Applicable</span>
                  </label>
                  {formData.epfApplicable && (
                    <Input
                      label="UAN Number"
                      value={formData.uanNumber}
                      onChange={(e) => setFormData({ ...formData, uanNumber: e.target.value })}
                      placeholder="100123456789"
                      className="flex-1"
                    />
                  )}
                </div>
                <div className="flex items-start gap-4">
                  <label className="flex items-center gap-2 pt-2">
                    <input
                      type="checkbox"
                      checked={formData.esiApplicable}
                      onChange={(e) => setFormData({ ...formData, esiApplicable: e.target.checked, esiNumber: e.target.checked ? formData.esiNumber : '' })}
                      className="h-5 w-5 rounded border-gray-300 text-blue-600"
                    />
                    <span className="text-sm font-medium">ESI Applicable</span>
                  </label>
                  {formData.esiApplicable && (
                    <Input
                      label="ESI Number"
                      value={formData.esiNumber}
                      onChange={(e) => setFormData({ ...formData, esiNumber: e.target.value })}
                      placeholder="1234567890123"
                      className="flex-1"
                    />
                  )}
                </div>
                <p className="text-xs text-gray-500 bg-yellow-50 p-2 rounded">
                  <strong>With PF/ESI:</strong> Get Basic + DA + HRA + OT (separate). Total Payable = Duty + Off + Leave.<br/>
                  <strong>EPF</strong> = 12% of (Basic + DA) | <strong>ESI</strong> = 0.75% of (Basic + DA + HRA + OT)<br/>
                  <strong>Without PF/ESI:</strong> Get Basic only. No DA, HRA. Total Payable = Duty + Off + Leave + OT.
                </p>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t">
            <Button variant="secondary" onClick={() => { setShowModal(false); resetForm(); }}>
              Cancel
            </Button>
            <Button onClick={handleSubmit}>
              {editingEmployee ? 'Update' : 'Add'} Employee
            </Button>
          </div>
        </div>
      </Modal>

      {/* Effective From Modal (for salary changes) */}
      <Modal
        isOpen={showEffectiveFromModal}
        onClose={() => { setShowEffectiveFromModal(false); setPendingSalaryEdit(null); }}
        title="Apply Changes From Which Month?"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Salary changes will be applied from the selected month onwards. Past months will not be affected.
          </p>
          <Input
            label="Effective From Month"
            type="month"
            value={effectiveFromData.month}
            onChange={(e) => setEffectiveFromData({ month: e.target.value })}
          />
          <div className="flex justify-end gap-3 pt-4">
            <Button variant="secondary" onClick={() => { setShowEffectiveFromModal(false); setPendingSalaryEdit(null); }}>
              Cancel
            </Button>
            <Button onClick={handleEffectiveFromSubmit}>
              Apply Changes
            </Button>
          </div>
        </div>
      </Modal>

      {/* Salary Revision Modal */}
      <Modal
        isOpen={showSalaryModal}
        onClose={() => setShowSalaryModal(false)}
        title={`Salary Revision - ${selectedEmployee?.name}`}
        size="lg"
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-600 bg-blue-50 p-3 rounded">
            Add a new salary revision. This will only affect future months.
          </p>
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Basic Monthly (₹)"
              type="number"
              value={salaryFormData.basicMonthly}
              onChange={(e) => setSalaryFormData({ ...salaryFormData, basicMonthly: e.target.value })}
              placeholder="15000"
            />
            <Input
              label="DA Monthly (₹)"
              type="number"
              value={salaryFormData.daMonthly}
              onChange={(e) => setSalaryFormData({ ...salaryFormData, daMonthly: e.target.value })}
              placeholder="5000"
            />
          </div>
          <Input
            label="Other Allowance (₹)"
            type="number"
            value={salaryFormData.otherAllowance}
            onChange={(e) => setSalaryFormData({ ...salaryFormData, otherAllowance: e.target.value })}
            placeholder="0"
          />
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="OT Rate (₹)"
              type="number"
              value={salaryFormData.otRate}
              onChange={(e) => setSalaryFormData({ ...salaryFormData, otRate: e.target.value })}
              placeholder="500"
            />
            <Select
              label="OT Rate Type"
              value={salaryFormData.otRateType}
              onChange={(e) => setSalaryFormData({ ...salaryFormData, otRateType: e.target.value as OTRateType })}
              options={[
                { value: 'per_day', label: 'Per Day' },
                { value: 'per_hour', label: 'Per Hour' },
              ]}
            />
          </div>
          <Input
            label="Effective From"
            type="date"
            value={salaryFormData.effectiveFrom}
            onChange={(e) => setSalaryFormData({ ...salaryFormData, effectiveFrom: e.target.value })}
          />
          <div className="flex justify-end gap-3 pt-4">
            <Button variant="secondary" onClick={() => setShowSalaryModal(false)}>
              Cancel
            </Button>
            <Button onClick={handleSalarySubmit}>
              Add Revision
            </Button>
          </div>
        </div>
      </Modal>

      {/* Increment Modal */}
      <Modal
        isOpen={showIncrementModal}
        onClose={() => setShowIncrementModal(false)}
        title={`Apply Increment - ${selectedEmployee?.name}`}
        size="md"
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">Increment Type</label>
            <div className="flex gap-4">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  checked={incrementFormData.type === 'percentage'}
                  onChange={() => setIncrementFormData({ ...incrementFormData, type: 'percentage' })}
                  className="h-4 w-4 text-blue-600"
                />
                <span>Percentage (%)</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  checked={incrementFormData.type === 'fixed'}
                  onChange={() => setIncrementFormData({ ...incrementFormData, type: 'fixed' })}
                  className="h-4 w-4 text-blue-600"
                />
                <span>Fixed Amount (₹)</span>
              </label>
            </div>
          </div>
          <Input
            label={incrementFormData.type === 'percentage' ? 'Percentage (%)' : 'Amount (₹)'}
            type="number"
            value={incrementFormData.value}
            onChange={(e) => setIncrementFormData({ ...incrementFormData, value: e.target.value })}
            placeholder={incrementFormData.type === 'percentage' ? '10' : '2000'}
          />
          <div className="grid grid-cols-2 gap-4">
            <Select
              label="Effective Year"
              value={incrementFormData.effectiveYear}
              onChange={(e) => setIncrementFormData({ ...incrementFormData, effectiveYear: e.target.value })}
              options={years}
            />
            <Select
              label="Effective Month"
              value={incrementFormData.effectiveMonth}
              onChange={(e) => setIncrementFormData({ ...incrementFormData, effectiveMonth: e.target.value })}
              options={months.map(m => ({ value: `${incrementFormData.effectiveYear}-${m.value.split('-')[1]}`, label: m.label }))}
            />
          </div>
          <p className="text-sm text-gray-500 bg-yellow-50 p-2 rounded">
            This will create a new salary revision effective from {getMonthName(incrementFormData.effectiveMonth)}. 
            Past months will not be affected.
          </p>
          <div className="flex justify-end gap-3 pt-4">
            <Button variant="secondary" onClick={() => setShowIncrementModal(false)}>
              Cancel
            </Button>
            <Button onClick={handleIncrementSubmit}>
              Apply Increment
            </Button>
          </div>
        </div>
      </Modal>

      {/* Salary History Modal */}
      <Modal
        isOpen={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
        title={`Salary History - ${selectedEmployee?.name}`}
        size="lg"
      >
        <div className="space-y-4">
          {salaryHistory.length === 0 ? (
            <p className="text-center text-gray-500 py-8">No salary history found</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {salaryHistory.map((item) => (
                <div key={item.id} className="py-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-gray-500">
                      Effective from {format(new Date(item.effectiveFrom), 'dd MMM yyyy')}
                    </span>
                    <Badge variant="info">
                      {selectedEmployee?.salaryType === 'monthly' ? 'Monthly' : 'Daily'}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                    <div>
                      <span className="text-gray-500">Basic:</span>
                      <span className="ml-2 font-medium">{formatCurrency(parseDecimal(item.basicMonthly || item.salaryAmount))}</span>
                    </div>
                    {item.daMonthly && (
                      <div>
                        <span className="text-gray-500">DA:</span>
                        <span className="ml-2 font-medium">{formatCurrency(parseDecimal(item.daMonthly))}</span>
                      </div>
                    )}
                    {item.otherAllowance && (
                      <div>
                        <span className="text-gray-500">Other:</span>
                        <span className="ml-2 font-medium">{formatCurrency(parseDecimal(item.otherAllowance))}</span>
                      </div>
                    )}
                    {item.otRate && (
                      <div>
                        <span className="text-gray-500">OT:</span>
                        <span className="ml-2 font-medium">{formatCurrency(parseDecimal(item.otRate))}/{item.otRateType === 'per_hour' ? 'hr' : 'day'}</span>
                      </div>
                    )}
                  </div>
                  <div className="mt-2 text-sm">
                    <span className="text-gray-500">Total:</span>
                    <span className="ml-2 font-semibold text-blue-600">
                      {formatCurrency(parseDecimal(item.salaryAmount))}
                    </span>
                    <span className="text-gray-400 ml-2">
                      (HRA: {item.hraMode === 'auto' ? '35% of Basic' : formatCurrency(parseDecimal(item.hraAmount || '0'))})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="flex justify-end pt-4">
            <Button variant="secondary" onClick={() => setShowHistoryModal(false)}>
              Close
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
