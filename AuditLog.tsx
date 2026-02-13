import { useState, useEffect, useCallback } from 'react';
import { format } from 'date-fns';
import { History, Search, RefreshCw } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import * as db from '@/db/database';
import { AuditLog as AuditLogType } from '@/types';

export function AuditLog() {
  const [logs, setLogs] = useState<AuditLogType[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(100);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const allLogs = await db.getAuditLogs(limit);
      setLogs(allLogs);
    } catch (error) {
      console.error('Error loading audit logs:', error);
    } finally {
      setLoading(false);
    }
  }, [limit]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const filteredLogs = logs.filter(
    (log) =>
      log.action.toLowerCase().includes(search.toLowerCase()) ||
      log.details.toLowerCase().includes(search.toLowerCase())
  );

  const getActionColor = (action: string): 'success' | 'warning' | 'danger' | 'info' | 'default' => {
    if (action.includes('CREATED')) return 'success';
    if (action.includes('UPDATED') || action.includes('CHANGED')) return 'warning';
    if (action.includes('DELETED')) return 'danger';
    if (action.includes('LOCKED')) return 'info';
    return 'default';
  };

  const formatAction = (action: string): string => {
    return action.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  };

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
          <h1 className="text-2xl font-bold text-gray-900">Audit Log</h1>
          <p className="text-gray-500 mt-1">Track all system activities and changes</p>
        </div>
        <Button variant="secondary" onClick={loadLogs}>
          <RefreshCw size={18} className="mr-2" />
          Refresh
        </Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex-1 min-w-[200px] max-w-md">
              <Input
                placeholder="Search logs..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                icon={<Search size={18} />}
              />
            </div>
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <span>Showing: {filteredLogs.length} of {logs.length}</span>
              <select
                value={limit}
                onChange={(e) => setLimit(parseInt(e.target.value))}
                className="border border-gray-300 rounded-lg px-2 py-1"
              >
                <option value={50}>Last 50</option>
                <option value={100}>Last 100</option>
                <option value={500}>Last 500</option>
                <option value={1000}>Last 1000</option>
              </select>
            </div>
          </div>
        </CardHeader>
        <CardBody className="p-0">
          {filteredLogs.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <History className="mx-auto h-12 w-12 text-gray-300 mb-4" />
              <p>No audit logs found</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {filteredLogs.map((log) => (
                <div
                  key={log.id}
                  className="px-6 py-4 hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-1">
                        <Badge variant={getActionColor(log.action)}>
                          {formatAction(log.action)}
                        </Badge>
                        <span className="text-xs text-gray-400">
                          {format(new Date(log.timestamp), 'dd MMM yyyy HH:mm:ss')}
                        </span>
                      </div>
                      <p className="text-sm text-gray-700">{log.details}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <h3 className="font-semibold text-gray-900">Audit Log Information</h3>
        </CardHeader>
        <CardBody>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
            <div>
              <h4 className="font-medium text-gray-900 mb-2">What is Tracked</h4>
              <ul className="text-gray-600 space-y-1">
                <li>• Employee creation, updates, and status changes</li>
                <li>• Department modifications</li>
                <li>• Salary revisions</li>
                <li>• Attendance entries and locks</li>
                <li>• All payment transactions</li>
                <li>• Monthly summary locks</li>
                <li>• Backup and restore operations</li>
                <li>• Settings changes</li>
              </ul>
            </div>
            <div>
              <h4 className="font-medium text-gray-900 mb-2">Action Types</h4>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Badge variant="success">Created</Badge>
                  <span className="text-gray-600">New records added</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="warning">Updated</Badge>
                  <span className="text-gray-600">Existing records modified</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="danger">Deleted</Badge>
                  <span className="text-gray-600">Records removed</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="info">Locked</Badge>
                  <span className="text-gray-600">Records permanently locked</span>
                </div>
              </div>
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
