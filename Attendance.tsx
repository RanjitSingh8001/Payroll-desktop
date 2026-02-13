import { useState, useEffect, useCallback } from 'react';
import { Save, Lock, AlertCircle, MessageSquare, Filter, SortAsc } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { MonthPicker } from '@/components/ui/MonthPicker';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { useApp } from '@/context/AppContext';
import * as db from '@/db/database';
import { Attendance as AttendanceType, Employee } from '@/types';
import { getDaysInMonthFromString } from '@/utils/calculations';

interface AttendanceRow extends AttendanceType {
  employee: Employee;
  remark?: string;
}

export function Attendance() {
  const { activeEmployees, currentMonth, setCurrentMonth, triggerRefresh, departments } = useApp();
  const [attendanceData, setAttendanceData] = useState<AttendanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const [remarkModal, setRemarkModal] = useState<{ empId: string; open: boolean }>({ empId: '', open: false });
  const [currentRemark, setCurrentRemark] = useState('');
  
  // Filter and sort states
  const [filterDept, setFilterDept] = useState('all');
  const [filterPfEsi, setFilterPfEsi] = useState('all'); // 'all', 'with', 'without'
  const [sortBy, setSortBy] = useState('empCode'); // 'empCode', 'name', 'department'

  const daysInMonth = getDaysInMonthFromString(currentMonth);

  const loadAttendance = useCallback(async () => {
    setLoading(true);
    try {
      const monthAttendance = await db.getMonthlyAttendance(currentMonth);
      const rows: AttendanceRow[] = [];

      for (const emp of activeEmployees) {
        // Skip employees who joined after this month
        const joinMonth = emp.joinDate.substring(0, 7);
        if (joinMonth > currentMonth) continue;

        const existing = monthAttendance.find(a => a.empId === emp.id);
        
        if (existing) {
          // Recalculate payable days based on employee type
          const hasPfEsi = emp.epfApplicable === true || emp.esiApplicable === true;
          let payableDays = existing.payableDays;
          
          // Ensure correct calculation based on employee type
          if (hasPfEsi) {
            // With PF/ESI: Total Payable = Duty + Off + Leave (OT separate)
            payableDays = (existing.dutyDays || 0) + (existing.offDays || 0) + (existing.leaveDays || 0);
          } else {
            // Without PF/ESI: Total Payable = Duty + Off + Leave + OT
            payableDays = (existing.dutyDays || 0) + (existing.offDays || 0) + (existing.leaveDays || 0) + (existing.otDays || 0);
          }
          
          rows.push({ ...existing, employee: emp, remark: existing.remark || '', payableDays });
        } else {
          rows.push({
            id: '',
            empId: emp.id,
            month: currentMonth,
            dutyDays: 0,
            offDays: 0,
            otDays: 0,
            daysInMonth: daysInMonth,
            absentDays: 0,
            payableDays: 0,
            leaveDays: 0,
            unpaidLeaveDays: 0,
            locked: false,
            dailyData: {},
            employee: emp,
            remark: '',
          });
        }
      }

      setAttendanceData(rows);
      setHasChanges(false);
    } catch (error) {
      console.error('Error loading attendance:', error);
    } finally {
      setLoading(false);
    }
  }, [currentMonth, activeEmployees, daysInMonth]);

  // Filter and sort attendance data
  const filteredData = attendanceData
    .filter(row => {
      // Department filter
      if (filterDept !== 'all' && row.employee.departmentId !== filterDept) return false;
      // PF/ESI filter
      const hasPfEsi = row.employee.epfApplicable || row.employee.esiApplicable;
      if (filterPfEsi === 'with' && !hasPfEsi) return false;
      if (filterPfEsi === 'without' && hasPfEsi) return false;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'name') return a.employee.name.localeCompare(b.employee.name);
      if (sortBy === 'department') {
        const deptA = departments.find(d => d.id === a.employee.departmentId)?.name || '';
        const deptB = departments.find(d => d.id === b.employee.departmentId)?.name || '';
        return deptA.localeCompare(deptB);
      }
      return a.employee.empCode.localeCompare(b.employee.empCode);
    });

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  // Calculate totals from individual fields - different for PF/ESI vs non-PF/ESI employees
  const calculateTotals = (dutyDays: number, offDays: number, leaveDays: number, otDays: number, unpaidLeaveDays: number, hasPfEsi: boolean) => {
    let payableDays: number;
    
    if (hasPfEsi) {
      // With PF/ESI: Total Payable Days = Duty + Off + Paid Leave (OT is separate)
      payableDays = dutyDays + offDays + leaveDays;
    } else {
      // Without PF/ESI: Total Payable Days = Duty + Off + Paid Leave + OT Days (OT included)
      payableDays = dutyDays + offDays + leaveDays + otDays;
    }
    
    // Absent = Days in month - Duty - Off - Leave - OT - Unpaid Leave
    const absentDays = Math.max(0, daysInMonth - dutyDays - offDays - leaveDays - otDays - unpaidLeaveDays);
    return { payableDays, absentDays };
  };

  const updateField = (empId: string, field: string, value: number) => {
    setAttendanceData(prev => prev.map(row => {
      if (row.empId !== empId || row.locked) return row;
      
      const updated = { ...row, [field]: value };
      
      // Check if employee has PF/ESI
      const hasPfEsi = row.employee.epfApplicable === true || row.employee.esiApplicable === true;
      
      // Recalculate totals based on employee type
      const { payableDays, absentDays } = calculateTotals(
        field === 'dutyDays' ? value : row.dutyDays,
        field === 'offDays' ? value : row.offDays,
        field === 'leaveDays' ? value : row.leaveDays,
        field === 'otDays' ? value : row.otDays,
        field === 'unpaidLeaveDays' ? value : row.unpaidLeaveDays,
        hasPfEsi
      );
      
      return {
        ...updated,
        payableDays,
        absentDays,
        daysInMonth,
      };
    }));
    setHasChanges(true);
  };

  const updateRemark = (empId: string, remark: string) => {
    setAttendanceData(prev => prev.map(row => {
      if (row.empId !== empId || row.locked) return row;
      return { ...row, remark };
    }));
    setHasChanges(true);
  };

  const openRemarkModal = (empId: string) => {
    const row = attendanceData.find(r => r.empId === empId);
    setCurrentRemark(row?.remark || '');
    setRemarkModal({ empId, open: true });
  };

  const saveRemark = () => {
    updateRemark(remarkModal.empId, currentRemark);
    setRemarkModal({ empId: '', open: false });
    setCurrentRemark('');
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      for (const row of attendanceData) {
        if (row.locked) continue;
        
        await db.saveAttendance({
          id: row.id || undefined,
          empId: row.empId,
          month: currentMonth,
          dutyDays: row.dutyDays,
          offDays: row.offDays,
          otDays: row.otDays,
          daysInMonth: daysInMonth,
          absentDays: row.absentDays,
          payableDays: row.payableDays,
          leaveDays: row.leaveDays,
          unpaidLeaveDays: row.unpaidLeaveDays,
          locked: false,
          dailyData: row.dailyData,
          remark: row.remark,
        });
      }
      triggerRefresh();
      setHasChanges(false);
      await loadAttendance();
    } catch (error) {
      console.error('Error saving attendance:', error);
    } finally {
      setSaving(false);
    }
  };

  const handleLockMonth = async () => {
    if (!window.confirm('Are you sure you want to lock this month? This action cannot be undone.')) {
      return;
    }

    try {
      for (const row of attendanceData) {
        if (!row.locked) {
          await db.lockAttendance(row.empId, currentMonth);
        }
      }
      triggerRefresh();
      await loadAttendance();
    } catch (error) {
      console.error('Error locking attendance:', error);
    }
  };

  const getDepartmentName = (deptId: string) => {
    return departments.find(d => d.id === deptId)?.name || 'Unknown';
  };

  const allLocked = attendanceData.length > 0 && attendanceData.every(a => a.locked);

  // Get summary totals from filtered data
  const summaryTotals = filteredData.reduce((acc, row) => ({
    dutyDays: acc.dutyDays + row.dutyDays,
    offDays: acc.offDays + row.offDays,
    leaveDays: acc.leaveDays + row.leaveDays,
    unpaidLeaveDays: acc.unpaidLeaveDays + row.unpaidLeaveDays,
    otDays: acc.otDays + row.otDays,
    absentDays: acc.absentDays + row.absentDays,
    payableDays: acc.payableDays + row.payableDays,
  }), { dutyDays: 0, offDays: 0, leaveDays: 0, unpaidLeaveDays: 0, otDays: 0, absentDays: 0, payableDays: 0 });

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
          <h1 className="text-2xl font-bold text-gray-900">Attendance Entry</h1>
          <p className="text-gray-500 mt-1">Enter attendance data for each employee</p>
        </div>
        <div className="flex items-center gap-4">
          <MonthPicker value={currentMonth} onChange={setCurrentMonth} />
          {!allLocked && (
            <>
              <Button 
                variant="secondary" 
                onClick={handleLockMonth}
                disabled={attendanceData.length === 0}
              >
                <Lock size={18} className="mr-2" />
                Lock Month
              </Button>
              <Button 
                onClick={handleSave} 
                disabled={saving || !hasChanges}
              >
                <Save size={18} className="mr-2" />
                {saving ? 'Saving...' : 'Save All'}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Info Banner */}
      <div className="bg-blue-50 border border-blue-200 text-blue-800 px-4 py-3 rounded-lg text-sm">
        <div className="space-y-1">
          <p><strong>With PF/ESI:</strong> Total Payable Days = Duty + Off + Paid Leave. OT Days calculated separately.</p>
          <p><strong>Without PF/ESI:</strong> Total Payable Days = Duty + Off + Paid Leave + OT Days. No DA, HRA.</p>
        </div>
      </div>

      {allLocked && (
        <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 px-4 py-3 rounded-lg flex items-center gap-2">
          <AlertCircle size={20} />
          <span>This month's attendance is locked and cannot be modified.</span>
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-600">
                Month: <span className="font-semibold">{new Date(currentMonth + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</span>
                <span className="ml-4">Days in Month: <span className="font-semibold">{daysInMonth}</span></span>
              </p>
              <p className="text-sm text-gray-500">
                Showing: <span className="font-semibold">{filteredData.length}</span> of {attendanceData.length} employees
              </p>
            </div>
            {/* Filter and Sort Options */}
            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-gray-100">
              <div className="flex items-center gap-2">
                <Filter size={16} className="text-gray-500" />
                <Select
                  value={filterDept}
                  onChange={(e) => setFilterDept(e.target.value)}
                  options={[
                    { value: 'all', label: 'All Departments' },
                    ...departments.map(d => ({ value: d.id, label: d.name }))
                  ]}
                  className="w-40"
                />
                <Select
                  value={filterPfEsi}
                  onChange={(e) => setFilterPfEsi(e.target.value)}
                  options={[
                    { value: 'all', label: 'All Employees' },
                    { value: 'with', label: 'With PF/ESI' },
                    { value: 'without', label: 'Without PF/ESI' },
                  ]}
                  className="w-40"
                />
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <SortAsc size={16} className="text-gray-500" />
                <Select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  options={[
                    { value: 'empCode', label: 'Sort by Code' },
                    { value: 'name', label: 'Sort by Name' },
                    { value: 'department', label: 'Sort by Department' },
                  ]}
                  className="w-40"
                />
              </div>
            </div>
          </div>
        </CardHeader>
        <CardBody className="p-0 overflow-x-auto">
          {attendanceData.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              No active employees found for this month
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gradient-to-r from-gray-50 to-gray-100 border-b border-gray-200">
                  <th className="px-4 py-3 text-left font-semibold text-gray-600">Employee</th>
                  <th className="px-3 py-3 text-center font-semibold text-gray-600">Type</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-600">Department</th>
                  <th className="px-3 py-3 text-center font-semibold text-gray-600 bg-green-50">
                    Duty Days
                  </th>
                  <th className="px-3 py-3 text-center font-semibold text-gray-600 bg-blue-50">
                    Off Days
                  </th>
                  <th className="px-3 py-3 text-center font-semibold text-gray-600 bg-yellow-50">
                    Paid Leave
                  </th>
                  <th className="px-3 py-3 text-center font-semibold text-gray-600 bg-orange-50">
                    Unpaid Leave
                  </th>
                  <th className="px-3 py-3 text-center font-semibold text-gray-600 bg-purple-50">
                    OT Days
                  </th>
                  <th className="px-3 py-3 text-center font-semibold text-gray-600 bg-red-50">
                    Absent
                  </th>
                  <th className="px-3 py-3 text-center font-semibold text-blue-700 bg-blue-100">
                    Total Payable
                  </th>
                  <th className="px-3 py-3 text-center font-semibold text-gray-600">
                    Month Days
                  </th>
                  <th className="px-3 py-3 text-center font-semibold text-gray-600">
                    Status
                  </th>
                  <th className="px-3 py-3 text-left font-semibold text-gray-600 min-w-[200px]">
                    Remarks
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredData.map((row) => {
                  const hasPfEsi = row.employee.epfApplicable || row.employee.esiApplicable;
                  return (
                  <tr key={row.empId} className={row.locked ? 'bg-gray-50' : 'hover:bg-blue-50/30'}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-gray-900">{row.employee.name}</div>
                      <div className="text-xs text-gray-500">{row.employee.empCode}</div>
                    </td>
                    <td className="px-3 py-3 text-center">
                      {hasPfEsi ? (
                        <div className="flex flex-col items-center gap-0.5">
                          {row.employee.epfApplicable && (
                            <Badge variant="info" className="text-[10px] px-1.5 py-0">PF</Badge>
                          )}
                          {row.employee.esiApplicable && (
                            <Badge variant="warning" className="text-[10px] px-1.5 py-0">ESI</Badge>
                          )}
                        </div>
                      ) : (
                        <span className="text-gray-400 text-xs">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {getDepartmentName(row.employee.departmentId)}
                    </td>
                    <td className="px-2 py-2 text-center bg-green-50/50">
                      <input
                        type="number"
                        min="0"
                        max="99"
                        value={row.dutyDays || ''}
                        onChange={(e) => updateField(row.empId, 'dutyDays', parseInt(e.target.value) || 0)}
                        disabled={row.locked}
                        className="w-16 px-2 py-1.5 text-center border border-gray-300 rounded-md focus:ring-2 focus:ring-green-500 focus:border-green-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
                        placeholder="0"
                      />
                    </td>
                    <td className="px-2 py-2 text-center bg-blue-50/50">
                      <input
                        type="number"
                        min="0"
                        max="99"
                        value={row.offDays || ''}
                        onChange={(e) => updateField(row.empId, 'offDays', parseInt(e.target.value) || 0)}
                        disabled={row.locked}
                        className="w-16 px-2 py-1.5 text-center border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
                        placeholder="0"
                      />
                    </td>
                    <td className="px-2 py-2 text-center bg-yellow-50/50">
                      <input
                        type="number"
                        min="0"
                        max="99"
                        value={row.leaveDays || ''}
                        onChange={(e) => updateField(row.empId, 'leaveDays', parseInt(e.target.value) || 0)}
                        disabled={row.locked}
                        className="w-16 px-2 py-1.5 text-center border border-gray-300 rounded-md focus:ring-2 focus:ring-yellow-500 focus:border-yellow-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
                        placeholder="0"
                      />
                    </td>
                    <td className="px-2 py-2 text-center bg-orange-50/50">
                      <input
                        type="number"
                        min="0"
                        max="99"
                        value={row.unpaidLeaveDays || ''}
                        onChange={(e) => updateField(row.empId, 'unpaidLeaveDays', parseInt(e.target.value) || 0)}
                        disabled={row.locked}
                        className="w-16 px-2 py-1.5 text-center border border-gray-300 rounded-md focus:ring-2 focus:ring-orange-500 focus:border-orange-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
                        placeholder="0"
                      />
                    </td>
                    <td className="px-2 py-2 text-center bg-purple-50/50">
                      <input
                        type="number"
                        min="0"
                        max="99"
                        value={row.otDays || ''}
                        onChange={(e) => updateField(row.empId, 'otDays', parseInt(e.target.value) || 0)}
                        disabled={row.locked}
                        className="w-16 px-2 py-1.5 text-center border border-gray-300 rounded-md focus:ring-2 focus:ring-purple-500 focus:border-purple-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
                        placeholder="0"
                      />
                    </td>
                    <td className="px-3 py-2 text-center bg-red-50/50">
                      <span className="font-medium text-red-600">{row.absentDays || '-'}</span>
                    </td>
                    <td className="px-3 py-2 text-center bg-blue-100/50">
                      <div className="flex flex-col items-center">
                        <span className={`font-bold text-lg ${row.payableDays > daysInMonth ? 'text-green-600' : 'text-blue-700'}`}>
                          {row.payableDays || 0}
                        </span>
                        {!hasPfEsi && row.otDays > 0 && (
                          <span className="text-[10px] text-purple-600 font-medium">(incl. {row.otDays} OT)</span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-center text-gray-500">
                      {daysInMonth}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <Badge variant={row.locked ? 'warning' : 'success'}>
                        {row.locked ? 'Locked' : 'Open'}
                      </Badge>
                    </td>
                    <td className="px-2 py-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={row.remark || ''}
                          onChange={(e) => updateRemark(row.empId, e.target.value)}
                          disabled={row.locked}
                          className="flex-1 px-2 py-1.5 text-sm border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
                          placeholder="Add remarks..."
                        />
                        <button
                          onClick={() => openRemarkModal(row.empId)}
                          disabled={row.locked}
                          className={`p-1.5 rounded transition-colors ${
                            row.remark 
                              ? 'bg-blue-100 text-blue-600 hover:bg-blue-200' 
                              : 'bg-gray-100 text-gray-400 hover:bg-gray-200'
                          } disabled:opacity-50 disabled:cursor-not-allowed`}
                          title="Edit remark"
                        >
                          <MessageSquare size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
              {/* Totals Row */}
              <tfoot>
                <tr className="bg-gray-100 border-t-2 border-gray-300 font-semibold">
                  <td className="px-4 py-3 text-gray-900" colSpan={3}>
                    TOTAL ({filteredData.length} employees)
                  </td>
                  <td className="px-3 py-3 text-center text-green-700 bg-green-100">
                    {summaryTotals.dutyDays}
                  </td>
                  <td className="px-3 py-3 text-center text-blue-700 bg-blue-100">
                    {summaryTotals.offDays}
                  </td>
                  <td className="px-3 py-3 text-center text-yellow-700 bg-yellow-100">
                    {summaryTotals.leaveDays}
                  </td>
                  <td className="px-3 py-3 text-center text-orange-700 bg-orange-100">
                    {summaryTotals.unpaidLeaveDays}
                  </td>
                  <td className="px-3 py-3 text-center text-purple-700 bg-purple-100">
                    {summaryTotals.otDays}
                  </td>
                  <td className="px-3 py-3 text-center text-red-700 bg-red-100">
                    {summaryTotals.absentDays}
                  </td>
                  <td className="px-3 py-3 text-center text-blue-800 bg-blue-200 text-lg">
                    {summaryTotals.payableDays}
                  </td>
                  <td className="px-3 py-3 text-center text-gray-500">
                    -
                  </td>
                  <td className="px-3 py-3 text-center">
                    -
                  </td>
                  <td className="px-3 py-3">
                    -
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </CardBody>
      </Card>

      {/* Remark Modal */}
      <Modal
        isOpen={remarkModal.open}
        onClose={() => setRemarkModal({ empId: '', open: false })}
        title="Edit Remark"
        size="md"
      >
        <div className="space-y-4">
          <textarea
            value={currentRemark}
            onChange={(e) => setCurrentRemark(e.target.value)}
            className="w-full h-32 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none"
            placeholder="Enter remarks for this employee's attendance..."
          />
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setRemarkModal({ empId: '', open: false })}>
              Cancel
            </Button>
            <Button onClick={saveRemark}>
              Save Remark
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
