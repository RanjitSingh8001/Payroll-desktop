import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { Department, Employee, SalaryHistory, Attendance, Payment, MonthlySummary, AuditLog, CompanySettings, DailyAttendance } from '../types';

interface PayrollDB extends DBSchema {
  departments: {
    key: string;
    value: Department;
    indexes: { 'by-name': string };
  };
  employees: {
    key: string;
    value: Employee;
    indexes: { 
      'by-code': string; 
      'by-department': string;
      'by-active': number;
    };
  };
  salaryHistory: {
    key: string;
    value: SalaryHistory;
    indexes: { 'by-emp': string; 'by-emp-date': [string, string] };
  };
  attendance: {
    key: string;
    value: Attendance;
    indexes: { 'by-emp': string; 'by-month': string; 'by-emp-month': [string, string] };
  };
  dailyAttendance: {
    key: string;
    value: DailyAttendance;
    indexes: { 'by-emp': string; 'by-date': string; 'by-emp-date': [string, string] };
  };
  payments: {
    key: string;
    value: Payment;
    indexes: { 'by-emp': string; 'by-month': string; 'by-date': string };
  };
  monthlySummary: {
    key: string;
    value: MonthlySummary;
    indexes: { 'by-emp': string; 'by-month': string; 'by-emp-month': [string, string] };
  };
  auditLog: {
    key: string;
    value: AuditLog;
    indexes: { 'by-timestamp': string };
  };
  settings: {
    key: string;
    value: CompanySettings & { id: string };
  };
}

let dbInstance: IDBPDatabase<PayrollDB> | null = null;

export async function getDB(): Promise<IDBPDatabase<PayrollDB>> {
  if (dbInstance) return dbInstance;

  dbInstance = await openDB<PayrollDB>('payroll-db', 2, {
    upgrade(db, oldVersion) {
      // Version 1 stores
      if (oldVersion < 1) {
        // Departments
        const deptStore = db.createObjectStore('departments', { keyPath: 'id' });
        deptStore.createIndex('by-name', 'name');

        // Employees
        const empStore = db.createObjectStore('employees', { keyPath: 'id' });
        empStore.createIndex('by-code', 'empCode', { unique: true });
        empStore.createIndex('by-department', 'departmentId');
        empStore.createIndex('by-active', 'active');

        // Salary History
        const salaryStore = db.createObjectStore('salaryHistory', { keyPath: 'id' });
        salaryStore.createIndex('by-emp', 'empId');
        salaryStore.createIndex('by-emp-date', ['empId', 'effectiveFrom']);

        // Attendance
        const attStore = db.createObjectStore('attendance', { keyPath: 'id' });
        attStore.createIndex('by-emp', 'empId');
        attStore.createIndex('by-month', 'month');
        attStore.createIndex('by-emp-month', ['empId', 'month'], { unique: true });

        // Payments
        const payStore = db.createObjectStore('payments', { keyPath: 'id' });
        payStore.createIndex('by-emp', 'empId');
        payStore.createIndex('by-month', 'salaryMonth');
        payStore.createIndex('by-date', 'paymentDate');

        // Monthly Summary
        const summaryStore = db.createObjectStore('monthlySummary', { keyPath: 'id' });
        summaryStore.createIndex('by-emp', 'empId');
        summaryStore.createIndex('by-month', 'month');
        summaryStore.createIndex('by-emp-month', ['empId', 'month'], { unique: true });

        // Audit Log
        const auditStore = db.createObjectStore('auditLog', { keyPath: 'id' });
        auditStore.createIndex('by-timestamp', 'timestamp');

        // Settings
        db.createObjectStore('settings', { keyPath: 'id' });
      }

      // Version 2 - Add daily attendance
      if (oldVersion < 2) {
        if (!db.objectStoreNames.contains('dailyAttendance')) {
          const dailyAttStore = db.createObjectStore('dailyAttendance', { keyPath: 'id' });
          dailyAttStore.createIndex('by-emp', 'empId');
          dailyAttStore.createIndex('by-date', 'date');
          dailyAttStore.createIndex('by-emp-date', ['empId', 'date'], { unique: true });
        }
      }
    },
  });

  return dbInstance;
}

export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

// Audit logging
export async function logAudit(action: string, details: string): Promise<void> {
  const db = await getDB();
  await db.add('auditLog', {
    id: generateId(),
    timestamp: new Date().toISOString(),
    action,
    details,
  });
}

// Department operations
export async function getAllDepartments(): Promise<Department[]> {
  const db = await getDB();
  return db.getAll('departments');
}

export async function addDepartment(name: string): Promise<Department> {
  const db = await getDB();
  const dept: Department = {
    id: generateId(),
    name,
    createdAt: new Date().toISOString(),
  };
  await db.add('departments', dept);
  await logAudit('DEPARTMENT_CREATED', `Department "${name}" created`);
  return dept;
}

export async function updateDepartment(id: string, name: string): Promise<void> {
  const db = await getDB();
  const dept = await db.get('departments', id);
  if (dept) {
    dept.name = name;
    await db.put('departments', dept);
    await logAudit('DEPARTMENT_UPDATED', `Department updated to "${name}"`);
  }
}

export async function deleteDepartment(id: string): Promise<boolean> {
  const db = await getDB();
  const employees = await db.getAllFromIndex('employees', 'by-department', id);
  if (employees.length > 0) return false;
  await db.delete('departments', id);
  await logAudit('DEPARTMENT_DELETED', `Department ${id} deleted`);
  return true;
}

// Employee operations
export async function getAllEmployees(): Promise<Employee[]> {
  const db = await getDB();
  return db.getAll('employees');
}

export async function getActiveEmployees(): Promise<Employee[]> {
  const db = await getDB();
  const all = await db.getAll('employees');
  return all.filter(e => e.active);
}

export async function getEmployee(id: string): Promise<Employee | undefined> {
  const db = await getDB();
  return db.get('employees', id);
}

export async function addEmployee(emp: Omit<Employee, 'id' | 'createdAt'>): Promise<Employee> {
  const db = await getDB();
  const employee: Employee = {
    ...emp,
    id: generateId(),
    createdAt: new Date().toISOString(),
  };
  await db.add('employees', employee);
  await logAudit('EMPLOYEE_CREATED', `Employee "${emp.name}" (${emp.empCode}) created`);
  return employee;
}

export async function updateEmployee(id: string, updates: Partial<Employee>): Promise<void> {
  const db = await getDB();
  const emp = await db.get('employees', id);
  if (emp) {
    const updated = { ...emp, ...updates };
    await db.put('employees', updated);
    await logAudit('EMPLOYEE_UPDATED', `Employee ${emp.empCode} updated: ${JSON.stringify(updates)}`);
  }
}

export async function toggleEmployeeStatus(id: string): Promise<void> {
  const db = await getDB();
  const emp = await db.get('employees', id);
  if (emp) {
    emp.active = !emp.active;
    await db.put('employees', emp);
    await logAudit('EMPLOYEE_STATUS_CHANGED', `Employee ${emp.empCode} ${emp.active ? 'activated' : 'deactivated'}`);
  }
}

// Salary History operations
export async function getSalaryHistory(empId: string): Promise<SalaryHistory[]> {
  const db = await getDB();
  const history = await db.getAllFromIndex('salaryHistory', 'by-emp', empId);
  return history.sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
}

export async function getCurrentSalary(empId: string, asOfDate?: string): Promise<SalaryHistory | undefined> {
  const db = await getDB();
  const history = await db.getAllFromIndex('salaryHistory', 'by-emp', empId);
  const date = asOfDate || new Date().toISOString().split('T')[0];
  const applicable = history.filter(s => s.effectiveFrom <= date);
  applicable.sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  return applicable[0];
}

export async function addSalaryRevision(
  empId: string, 
  amount: string, 
  effectiveFrom: string,
  structure?: {
    basicMonthly?: string;
    daMonthly?: string;
    otherAllowance?: string;
    hraMode?: 'auto' | 'manual';
    hraAmount?: string;
    otRate?: string;
    otRateType?: 'per_day' | 'per_hour';
  }
): Promise<SalaryHistory> {
  const db = await getDB();
  const revision: SalaryHistory = {
    id: generateId(),
    empId,
    salaryAmount: amount,
    effectiveFrom,
    createdAt: new Date().toISOString(),
    basicMonthly: structure?.basicMonthly,
    daMonthly: structure?.daMonthly,
    otherAllowance: structure?.otherAllowance,
    hraMode: structure?.hraMode,
    hraAmount: structure?.hraAmount,
    otRate: structure?.otRate,
    otRateType: structure?.otRateType,
  };
  await db.add('salaryHistory', revision);
  await logAudit('SALARY_REVISION', `Salary revision for emp ${empId}: ₹${amount} effective from ${effectiveFrom}`);
  return revision;
}

// Attendance operations
export async function getAttendance(empId: string, month: string): Promise<Attendance | undefined> {
  const db = await getDB();
  const all = await db.getAllFromIndex('attendance', 'by-emp-month', [empId, month]);
  return all[0];
}

export async function getMonthlyAttendance(month: string): Promise<Attendance[]> {
  const db = await getDB();
  return db.getAllFromIndex('attendance', 'by-month', month);
}

export async function getEmployeeAttendance(empId: string): Promise<Attendance[]> {
  const db = await getDB();
  return db.getAllFromIndex('attendance', 'by-emp', empId);
}

export async function saveAttendance(attendance: Omit<Attendance, 'id'> & { id?: string }): Promise<Attendance> {
  const db = await getDB();
  const existing = await getAttendance(attendance.empId, attendance.month);
  
  if (existing) {
    if (existing.locked) {
      throw new Error('Attendance is locked and cannot be modified');
    }
    const updated = { ...existing, ...attendance };
    await db.put('attendance', updated);
    await logAudit('ATTENDANCE_UPDATED', `Attendance updated for emp ${attendance.empId} month ${attendance.month}`);
    return updated;
  } else {
    const newAtt: Attendance = {
      ...attendance,
      id: generateId(),
      leaveDays: attendance.leaveDays || 0,
      unpaidLeaveDays: attendance.unpaidLeaveDays || 0,
    };
    await db.add('attendance', newAtt);
    await logAudit('ATTENDANCE_CREATED', `Attendance created for emp ${attendance.empId} month ${attendance.month}`);
    return newAtt;
  }
}

export async function lockAttendance(empId: string, month: string): Promise<void> {
  const db = await getDB();
  const att = await getAttendance(empId, month);
  if (att) {
    att.locked = true;
    await db.put('attendance', att);
    await logAudit('ATTENDANCE_LOCKED', `Attendance locked for emp ${empId} month ${month}`);
  }
}

// Daily Attendance operations
export async function getDailyAttendance(empId: string, date: string): Promise<DailyAttendance | undefined> {
  const db = await getDB();
  const all = await db.getAllFromIndex('dailyAttendance', 'by-emp-date', [empId, date]);
  return all[0];
}

export async function getMonthDailyAttendance(empId: string, month: string): Promise<DailyAttendance[]> {
  const db = await getDB();
  const all = await db.getAllFromIndex('dailyAttendance', 'by-emp', empId);
  return all.filter(d => d.date.startsWith(month));
}

export async function saveDailyAttendance(daily: Omit<DailyAttendance, 'id'> & { id?: string }): Promise<DailyAttendance> {
  const db = await getDB();
  const existing = await getDailyAttendance(daily.empId, daily.date);
  
  if (existing) {
    const updated = { ...existing, ...daily };
    await db.put('dailyAttendance', updated);
    return updated;
  } else {
    const newDaily: DailyAttendance = {
      ...daily,
      id: generateId(),
    };
    await db.add('dailyAttendance', newDaily);
    return newDaily;
  }
}

export async function deleteDailyAttendance(empId: string, date: string): Promise<void> {
  const db = await getDB();
  const existing = await getDailyAttendance(empId, date);
  if (existing) {
    await db.delete('dailyAttendance', existing.id);
  }
}

// Payment operations
export async function getAllPayments(): Promise<Payment[]> {
  const db = await getDB();
  return db.getAll('payments');
}

export async function getEmployeePayments(empId: string): Promise<Payment[]> {
  const db = await getDB();
  const payments = await db.getAllFromIndex('payments', 'by-emp', empId);
  return payments.sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
}

export async function getMonthlyPayments(month: string): Promise<Payment[]> {
  const db = await getDB();
  return db.getAllFromIndex('payments', 'by-month', month);
}

export async function addPayment(payment: Omit<Payment, 'id' | 'createdAt'>): Promise<Payment> {
  const db = await getDB();
  const newPayment: Payment = {
    ...payment,
    id: generateId(),
    createdAt: new Date().toISOString(),
  };
  await db.add('payments', newPayment);
  await logAudit('PAYMENT_CREATED', `Payment ₹${payment.amount} (${payment.type}) for emp ${payment.empId}`);
  return newPayment;
}

export async function updatePayment(id: string, updates: Partial<Payment>): Promise<void> {
  const db = await getDB();
  const payment = await db.get('payments', id);
  if (payment) {
    const updated = { ...payment, ...updates };
    await db.put('payments', updated);
    await logAudit('PAYMENT_UPDATED', `Payment ${id} updated: ${JSON.stringify(updates)}`);
  }
}

export async function deletePayment(id: string): Promise<void> {
  const db = await getDB();
  const payment = await db.get('payments', id);
  if (payment) {
    await db.delete('payments', id);
    await logAudit('PAYMENT_DELETED', `Payment ${id} deleted: ₹${payment.amount}`);
  }
}

// Monthly Summary operations
export async function getMonthlySummary(empId: string, month: string): Promise<MonthlySummary | undefined> {
  const db = await getDB();
  const all = await db.getAllFromIndex('monthlySummary', 'by-emp-month', [empId, month]);
  return all[0];
}

export async function getEmployeeSummaries(empId: string): Promise<MonthlySummary[]> {
  const db = await getDB();
  const summaries = await db.getAllFromIndex('monthlySummary', 'by-emp', empId);
  return summaries.sort((a, b) => b.month.localeCompare(a.month));
}

export async function getAllMonthlySummaries(month: string): Promise<MonthlySummary[]> {
  const db = await getDB();
  return db.getAllFromIndex('monthlySummary', 'by-month', month);
}

export async function saveMonthlySummary(summary: Omit<MonthlySummary, 'id'> & { id?: string }): Promise<MonthlySummary> {
  const db = await getDB();
  const existing = await getMonthlySummary(summary.empId, summary.month);
  
  if (existing) {
    if (existing.locked) {
      throw new Error('Monthly summary is locked and cannot be modified');
    }
    const updated = { ...existing, ...summary };
    await db.put('monthlySummary', updated);
    return updated;
  } else {
    const newSummary: MonthlySummary = {
      ...summary,
      id: generateId(),
    };
    await db.add('monthlySummary', newSummary);
    return newSummary;
  }
}

export async function lockMonthlySummary(empId: string, month: string): Promise<void> {
  const db = await getDB();
  const summary = await getMonthlySummary(empId, month);
  if (summary) {
    summary.locked = true;
    await db.put('monthlySummary', summary);
    await logAudit('SUMMARY_LOCKED', `Monthly summary locked for emp ${empId} month ${month}`);
  }
}

// Settings
export async function getSettings(): Promise<CompanySettings> {
  const db = await getDB();
  const settings = await db.get('settings', 'company');
  return settings || {
    name: 'Your Company Name',
    address: '123 Business Street, City, State 12345',
    phone: '+91 1234567890',
    email: 'info@company.com',
    payslipTitle: 'SALARY SLIP',
    showLogo: true,
    showSignature: true,
    authorizedSignatory: 'Authorized Signatory',
    footerNote: 'This is a computer-generated document.',
    roundingMethod: 'round',
    roundingPrecision: 1, // 0=₹1, 1=₹10, 2=₹100
  };
}

export async function saveSettings(settings: CompanySettings): Promise<void> {
  const db = await getDB();
  await db.put('settings', { ...settings, id: 'company' });
  await logAudit('SETTINGS_UPDATED', 'Company settings updated');
}

// Audit Log
export async function getAuditLogs(limit?: number): Promise<AuditLog[]> {
  const db = await getDB();
  const logs = await db.getAll('auditLog');
  logs.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  return limit ? logs.slice(0, limit) : logs;
}

// Backup & Restore
export async function exportDatabase(): Promise<string> {
  const db = await getDB();
  const data = {
    departments: await db.getAll('departments'),
    employees: await db.getAll('employees'),
    salaryHistory: await db.getAll('salaryHistory'),
    attendance: await db.getAll('attendance'),
    dailyAttendance: await db.getAll('dailyAttendance'),
    payments: await db.getAll('payments'),
    monthlySummary: await db.getAll('monthlySummary'),
    auditLog: await db.getAll('auditLog'),
    settings: await db.getAll('settings'),
    exportDate: new Date().toISOString(),
  };
  await logAudit('DATABASE_EXPORTED', 'Full database backup created');
  return JSON.stringify(data, null, 2);
}

export async function importDatabase(jsonData: string): Promise<void> {
  const db = await getDB();
  const data = JSON.parse(jsonData);
  
  const tx = db.transaction(
    ['departments', 'employees', 'salaryHistory', 'attendance', 'dailyAttendance', 'payments', 'monthlySummary', 'settings'],
    'readwrite'
  );
  
  // Clear existing data
  await Promise.all([
    tx.objectStore('departments').clear(),
    tx.objectStore('employees').clear(),
    tx.objectStore('salaryHistory').clear(),
    tx.objectStore('attendance').clear(),
    tx.objectStore('dailyAttendance').clear(),
    tx.objectStore('payments').clear(),
    tx.objectStore('monthlySummary').clear(),
    tx.objectStore('settings').clear(),
  ]);
  
  // Import new data
  for (const dept of data.departments || []) {
    await tx.objectStore('departments').add(dept);
  }
  for (const emp of data.employees || []) {
    await tx.objectStore('employees').add(emp);
  }
  for (const salary of data.salaryHistory || []) {
    await tx.objectStore('salaryHistory').add(salary);
  }
  for (const att of data.attendance || []) {
    await tx.objectStore('attendance').add(att);
  }
  for (const daily of data.dailyAttendance || []) {
    await tx.objectStore('dailyAttendance').add(daily);
  }
  for (const pay of data.payments || []) {
    await tx.objectStore('payments').add(pay);
  }
  for (const summary of data.monthlySummary || []) {
    await tx.objectStore('monthlySummary').add(summary);
  }
  for (const setting of data.settings || []) {
    await tx.objectStore('settings').add(setting);
  }
  
  await tx.done;
  await logAudit('DATABASE_IMPORTED', 'Database restored from backup');
}
