import { 
  LayoutDashboard, 
  Users, 
  Building2, 
  Calendar, 
  CreditCard, 
  FileText, 
  Settings, 
  ClipboardList,
  TrendingUp,
  Database,
  History
} from 'lucide-react';
import { cn } from '@/utils/cn';

export type ViewType = 
  | 'dashboard' 
  | 'employees' 
  | 'departments' 
  | 'attendance' 
  | 'payments' 
  | 'registers'
  | 'pending'
  | 'reports'
  | 'settings'
  | 'backup'
  | 'audit';

interface SidebarProps {
  currentView: ViewType;
  onViewChange: (view: ViewType) => void;
}

const menuItems: Array<{ id: ViewType; label: string; icon: typeof LayoutDashboard; shortcut?: string }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'employees', label: 'Employees', icon: Users, shortcut: 'F9' },
  { id: 'departments', label: 'Departments', icon: Building2 },
  { id: 'attendance', label: 'Attendance', icon: Calendar, shortcut: 'F7' },
  { id: 'payments', label: 'Payments', icon: CreditCard, shortcut: 'F4' },
  { id: 'registers', label: 'Registers', icon: ClipboardList, shortcut: 'F8' },
  { id: 'pending', label: 'Pending', icon: TrendingUp, shortcut: 'F2' },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'audit', label: 'Audit Log', icon: History },
  { id: 'backup', label: 'Backup', icon: Database },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({ currentView, onViewChange }: SidebarProps) {
  return (
    <aside className="w-64 bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900 text-white flex flex-col h-screen flex-shrink-0">
      {/* Logo Header - Fixed */}
      <div className="p-6 flex-shrink-0">
        <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent">
          PayMaster Pro
        </h1>
        <p className="text-slate-400 text-sm mt-1">Payroll Management</p>
      </div>
      
      {/* Navigation - Scrollable */}
      <nav className="flex-1 px-3 py-2 overflow-y-auto overflow-x-hidden sidebar-scroll">
        <ul className="space-y-1">
          {menuItems.map((item) => (
            <li key={item.id}>
              <button
                onClick={() => onViewChange(item.id)}
                className={cn(
                  'w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-all duration-200',
                  'hover:bg-white/10',
                  currentView === item.id
                    ? 'bg-gradient-to-r from-blue-600 to-blue-700 shadow-lg shadow-blue-900/30'
                    : 'text-slate-300 hover:text-white'
                )}
              >
                <item.icon size={20} />
                <span className="font-medium flex-1 text-left">{item.label}</span>
                {item.shortcut && (
                  <span className="text-xs text-slate-500 bg-slate-800 px-1.5 py-0.5 rounded">
                    {item.shortcut}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      
      {/* Footer - Fixed */}
      <div className="p-4 border-t border-slate-700 flex-shrink-0">
        <p className="text-xs text-slate-500 text-center">
          © 2024 PayMaster Pro
        </p>
      </div>
    </aside>
  );
}
