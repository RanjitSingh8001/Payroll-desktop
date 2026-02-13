import { useState } from 'react';
import { format } from 'date-fns';
import { Download, Upload, Database, AlertTriangle, CheckCircle } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import * as db from '@/db/database';

export function Backup() {
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleExport = async () => {
    setExporting(true);
    setMessage(null);
    try {
      const data = await db.exportDatabase();
      const blob = new Blob([data], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `payroll_backup_${format(new Date(), 'yyyyMMdd_HHmmss')}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setMessage({ type: 'success', text: 'Backup exported successfully!' });
    } catch (error) {
      console.error('Export error:', error);
      setMessage({ type: 'error', text: 'Failed to export backup.' });
    } finally {
      setExporting(false);
    }
  };

  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const confirmed = window.confirm(
      'WARNING: Importing a backup will replace ALL existing data. This action cannot be undone. Are you sure you want to continue?'
    );

    if (!confirmed) {
      event.target.value = '';
      return;
    }

    setImporting(true);
    setMessage(null);

    try {
      const text = await file.text();
      await db.importDatabase(text);
      setMessage({ type: 'success', text: 'Backup restored successfully! Refreshing page...' });
      setTimeout(() => {
        window.location.reload();
      }, 2000);
    } catch (error) {
      console.error('Import error:', error);
      setMessage({ type: 'error', text: 'Failed to restore backup. Invalid file format.' });
    } finally {
      setImporting(false);
      event.target.value = '';
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Backup & Restore</h1>
          <p className="text-gray-500 mt-1">Export and import your payroll data</p>
        </div>
      </div>

      {message && (
        <div
          className={`flex items-center gap-3 p-4 rounded-lg ${
            message.type === 'success'
              ? 'bg-green-50 border border-green-200 text-green-800'
              : 'bg-red-50 border border-red-200 text-red-800'
          }`}
        >
          {message.type === 'success' ? (
            <CheckCircle className="h-5 w-5" />
          ) : (
            <AlertTriangle className="h-5 w-5" />
          )}
          {message.text}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center">
                <Download className="h-5 w-5 text-white" />
              </div>
              <div>
                <h3 className="font-semibold text-gray-900">Export Backup</h3>
                <p className="text-sm text-gray-500">Download all data as JSON file</p>
              </div>
            </div>
          </CardHeader>
          <CardBody>
            <p className="text-sm text-gray-600 mb-4">
              Create a complete backup of all your payroll data including employees, 
              attendance, payments, and settings. The backup file can be used to restore 
              data or transfer to another device.
            </p>
            <ul className="text-sm text-gray-500 mb-6 space-y-1">
              <li>• Departments and Employees</li>
              <li>• Salary History</li>
              <li>• Attendance Records</li>
              <li>• All Payments</li>
              <li>• Monthly Summaries</li>
              <li>• Company Settings</li>
            </ul>
            <Button onClick={handleExport} disabled={exporting} className="w-full">
              <Download size={18} className="mr-2" />
              {exporting ? 'Exporting...' : 'Export Backup'}
            </Button>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center">
                <Upload className="h-5 w-5 text-white" />
              </div>
              <div>
                <h3 className="font-semibold text-gray-900">Restore Backup</h3>
                <p className="text-sm text-gray-500">Import data from backup file</p>
              </div>
            </div>
          </CardHeader>
          <CardBody>
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
              <div className="flex gap-2">
                <AlertTriangle className="h-5 w-5 text-yellow-600 flex-shrink-0 mt-0.5" />
                <div className="text-sm text-yellow-800">
                  <strong>Warning:</strong> Restoring a backup will permanently replace 
                  all existing data. Make sure to export your current data before 
                  proceeding.
                </div>
              </div>
            </div>
            <p className="text-sm text-gray-600 mb-6">
              Select a previously exported backup file to restore all data. 
              Only valid PayMaster Pro backup files are accepted.
            </p>
            <label className="block">
              <input
                type="file"
                accept=".json"
                onChange={handleImport}
                disabled={importing}
                className="hidden"
              />
              <Button
                variant="outline"
                className="w-full"
                disabled={importing}
                onClick={() => {
                  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
                  input?.click();
                }}
              >
                <Upload size={18} className="mr-2" />
                {importing ? 'Restoring...' : 'Select Backup File'}
              </Button>
            </label>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <Database className="h-5 w-5 text-gray-400" />
            <h3 className="font-semibold text-gray-900">Data Storage Information</h3>
          </div>
        </CardHeader>
        <CardBody>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
            <div>
              <h4 className="font-medium text-gray-900 mb-2">Storage Technology</h4>
              <p className="text-gray-600">
                PayMaster Pro uses IndexedDB, a browser-based database that stores 
                data locally on your device. This allows the application to work 
                completely offline.
              </p>
            </div>
            <div>
              <h4 className="font-medium text-gray-900 mb-2">Best Practices</h4>
              <ul className="text-gray-600 space-y-1">
                <li>• Export backups regularly (daily/weekly)</li>
                <li>• Store backups in multiple locations</li>
                <li>• Test restore process periodically</li>
                <li>• Keep historical backups for audit</li>
              </ul>
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
