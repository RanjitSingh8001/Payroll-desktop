import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { Department, Employee, CompanySettings } from '../types';
import * as db from '../db/database';
import { getCurrentMonth } from '../utils/calculations';

interface AppContextType {
  departments: Department[];
  employees: Employee[];
  activeEmployees: Employee[];
  settings: CompanySettings;
  currentMonth: string;
  refreshTrigger: number;
  loadDepartments: () => Promise<void>;
  loadEmployees: () => Promise<void>;
  loadSettings: () => Promise<void>;
  setCurrentMonth: (month: string) => void;
  triggerRefresh: () => void;
}

const AppContext = createContext<AppContextType | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [settings, setSettings] = useState<CompanySettings>({
    name: 'Your Company Name',
    address: '123 Business Street, City, State 12345',
    phone: '+91 1234567890',
    email: 'info@company.com',
  });
  const [currentMonth, setCurrentMonth] = useState(getCurrentMonth());
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const loadDepartments = useCallback(async () => {
    const depts = await db.getAllDepartments();
    setDepartments(depts);
  }, []);

  const loadEmployees = useCallback(async () => {
    const emps = await db.getAllEmployees();
    setEmployees(emps);
  }, []);

  const loadSettings = useCallback(async () => {
    const s = await db.getSettings();
    setSettings(s);
  }, []);

  const triggerRefresh = useCallback(() => {
    setRefreshTrigger(prev => prev + 1);
  }, []);

  useEffect(() => {
    loadDepartments();
    loadEmployees();
    loadSettings();
  }, [loadDepartments, loadEmployees, loadSettings]);

  const activeEmployees = employees.filter(e => e.active);

  return (
    <AppContext.Provider
      value={{
        departments,
        employees,
        activeEmployees,
        settings,
        currentMonth,
        refreshTrigger,
        loadDepartments,
        loadEmployees,
        loadSettings,
        setCurrentMonth,
        triggerRefresh,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
