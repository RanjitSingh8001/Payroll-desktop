import { useState, useEffect, useCallback } from 'react';
import { AppProvider } from '@/context/AppContext';
import { Sidebar, ViewType } from '@/components/layout/Sidebar';
import { Dashboard } from '@/components/views/Dashboard';
import { Employees } from '@/components/views/Employees';
import { Departments } from '@/components/views/Departments';
import { Attendance } from '@/components/views/Attendance';
import { Payments } from '@/components/views/Payments';
import { Registers } from '@/components/views/Registers';
import { Pending } from '@/components/views/Pending';
import { Reports } from '@/components/views/Reports';
import { Settings } from '@/components/views/Settings';
import { Backup } from '@/components/views/Backup';
import { AuditLog } from '@/components/views/AuditLog';
import { format } from 'date-fns';
import { Clock } from 'lucide-react';
import { loadRoundingSettings } from '@/utils/calculations';

function AppContent() {
  const [currentView, setCurrentView] = useState<ViewType>('dashboard');
  const [currentTime, setCurrentTime] = useState(new Date());

  // Load rounding settings on startup
  useEffect(() => {
    loadRoundingSettings();
  }, []);

  // Update clock every minute
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  // Keyboard shortcuts
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    // Skip if user is typing in an input
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement ||
      e.target instanceof HTMLSelectElement
    ) {
      return;
    }

    switch (e.key) {
      case 'F2':
        e.preventDefault();
        setCurrentView('pending');
        break;
      case 'F4':
        e.preventDefault();
        setCurrentView('payments');
        break;
      case 'F7':
        e.preventDefault();
        setCurrentView('attendance');
        break;
      case 'F8':
        e.preventDefault();
        setCurrentView('registers');
        break;
      case 'F9':
        e.preventDefault();
        setCurrentView('employees');
        break;
    }
  }, []);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const renderView = () => {
    switch (currentView) {
      case 'dashboard':
        return <Dashboard />;
      case 'employees':
        return <Employees />;
      case 'departments':
        return <Departments />;
      case 'attendance':
        return <Attendance />;
      case 'payments':
        return <Payments />;
      case 'registers':
        return <Registers />;
      case 'pending':
        return <Pending />;
      case 'reports':
        return <Reports />;
      case 'settings':
        return <Settings />;
      case 'backup':
        return <Backup />;
      case 'audit':
        return <AuditLog />;
      default:
        return <Dashboard />;
    }
  };

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      <Sidebar currentView={currentView} onViewChange={setCurrentView} />
      
      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        {/* Header */}
        <header className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-4">
            <nav className="text-sm text-gray-500">
              <span className="text-gray-400">Home</span>
              <span className="mx-2">/</span>
              <span className="text-gray-900 font-medium capitalize">{currentView}</span>
            </nav>
          </div>
          <div className="flex items-center gap-4 text-sm text-gray-600">
            <div className="flex items-center gap-2">
              <Clock size={16} />
              <span>{format(currentTime, 'dd MMM yyyy, HH:mm')}</span>
            </div>
          </div>
        </header>

        {/* Main Content - Single scrollable area */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden">
          {renderView()}
        </main>

        {/* Status Bar */}
        <footer className="bg-white border-t border-gray-200 px-6 py-2 flex items-center justify-between text-xs text-gray-500 flex-shrink-0">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 bg-green-500 rounded-full"></span>
              System Ready
            </span>
            <span>|</span>
            <span>Data stored locally in browser</span>
          </div>
          <div className="flex items-center gap-4">
            <span>Press F1 for help</span>
            <span>|</span>
            <span>PayMaster Pro v1.0.0</span>
          </div>
        </footer>
      </div>
    </div>
  );
}

export function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
