import { useState, useEffect } from 'react';
import { Save, Building2, FileText, Calculator, Palette, Percent } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useApp } from '@/context/AppContext';
import * as db from '@/db/database';
import { CompanySettings } from '@/types';
import { setGlobalRounding, setStatutoryPercentages } from '@/utils/calculations';

// Use icons (remove unused warning)
void Percent;

export function Settings() {
  const { settings, loadSettings } = useApp();
  const [formData, setFormData] = useState<CompanySettings>(settings);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [activeTab, setActiveTab] = useState<'company' | 'payslip' | 'rounding' | 'statutory'>('company');

  useEffect(() => {
    setFormData({
      ...settings,
      payslipTitle: settings.payslipTitle || 'SALARY SLIP',
      showLogo: settings.showLogo ?? true,
      showSignature: settings.showSignature ?? true,
      authorizedSignatory: settings.authorizedSignatory || 'Authorized Signatory',
      footerNote: settings.footerNote || 'This is a computer-generated document. No signature is required.',
      roundingMethod: settings.roundingMethod || 'round', // Default to round
      roundingPrecision: settings.roundingPrecision ?? 0, // Default to ₹1
    });
  }, [settings]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await db.saveSettings(formData);
      await loadSettings();
      
      // Update global rounding settings immediately
      const precision = formData.roundingPrecision === 0 ? 1 : 
                        formData.roundingPrecision === 1 ? 10 : 100;
      setGlobalRounding(formData.roundingMethod || 'round', precision);
      
      // Update statutory percentages
      setStatutoryPercentages(
        formData.pfPercentage ?? 12,
        formData.esiPercentage ?? 0.75
      );
      
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (error) {
      console.error('Error saving settings:', error);
    } finally {
      setSaving(false);
    }
  };

  const tabs = [
    { id: 'company', label: 'Company Info', icon: Building2 },
    { id: 'payslip', label: 'Payslip Design', icon: FileText },
    { id: 'rounding', label: 'Rounding', icon: Calculator },
    { id: 'statutory', label: 'PF/ESI %', icon: Percent },
  ];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
          <p className="text-gray-500 mt-1">Configure your company details, payslip design, and calculations</p>
        </div>
        <div className="flex items-center gap-4">
          {saved && (
            <span className="text-green-600 text-sm font-medium">
              ✓ Settings saved successfully
            </span>
          )}
          <Button onClick={handleSave} disabled={saving}>
            <Save size={18} className="mr-2" />
            {saving ? 'Saving...' : 'Save All Settings'}
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-gray-200 pb-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as typeof activeTab)}
            className={`flex items-center gap-2 px-4 py-2 rounded-t-lg font-medium transition-colors ${
              activeTab === tab.id
                ? 'bg-blue-50 text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
            }`}
          >
            <tab.icon size={18} />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Company Info Tab */}
      {activeTab === 'company' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center">
                  <Building2 className="h-5 w-5 text-white" />
                </div>
                <h3 className="font-semibold text-gray-900">Company Information</h3>
              </div>
            </CardHeader>
            <CardBody className="space-y-4">
              <Input
                label="Company Name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="Your Company Name"
              />
              <Input
                label="Address"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                placeholder="Company Address"
              />
              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Phone"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="+91 1234567890"
                />
                <Input
                  label="Email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="info@company.com"
                />
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <h3 className="font-semibold text-gray-900">Report Preview</h3>
            </CardHeader>
            <CardBody>
              <div className="bg-gradient-to-r from-blue-500 to-blue-600 text-white p-6 rounded-lg">
                <h2 className="text-xl font-bold">{formData.name || 'Company Name'}</h2>
                <p className="text-blue-100 mt-2">{formData.address || 'Company Address'}</p>
                <p className="text-blue-100 mt-1">
                  Phone: {formData.phone || 'Phone Number'} | Email: {formData.email || 'Email'}
                </p>
              </div>
              <p className="text-sm text-gray-500 mt-4">
                This is how your company information will appear on generated PDF reports.
              </p>
            </CardBody>
          </Card>
        </div>
      )}

      {/* Payslip Design Tab */}
      {activeTab === 'payslip' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-purple-500 to-purple-600 flex items-center justify-center">
                  <Palette className="h-5 w-5 text-white" />
                </div>
                <h3 className="font-semibold text-gray-900">Payslip Customization</h3>
              </div>
            </CardHeader>
            <CardBody className="space-y-4">
              <Input
                label="Payslip Title"
                value={formData.payslipTitle || ''}
                onChange={(e) => setFormData({ ...formData, payslipTitle: e.target.value })}
                placeholder="SALARY SLIP"
              />
              <Input
                label="Authorized Signatory Name"
                value={formData.authorizedSignatory || ''}
                onChange={(e) => setFormData({ ...formData, authorizedSignatory: e.target.value })}
                placeholder="e.g., HR Manager / Accountant"
              />
              <div className="space-y-3">
                <label className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={formData.showSignature ?? true}
                    onChange={(e) => setFormData({ ...formData, showSignature: e.target.checked })}
                    className="h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-sm text-gray-700">Show signature section on payslip</span>
                </label>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Footer Note</label>
                <textarea
                  value={formData.footerNote || ''}
                  onChange={(e) => setFormData({ ...formData, footerNote: e.target.value })}
                  placeholder="Enter footer note for payslip..."
                  rows={3}
                  className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-gray-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                />
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <h3 className="font-semibold text-gray-900">Payslip Preview</h3>
            </CardHeader>
            <CardBody>
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                {/* Mini payslip preview */}
                <div className="bg-blue-500 text-white p-3 text-center">
                  <p className="font-bold text-sm">{formData.name || 'Company Name'}</p>
                  <p className="text-xs text-blue-100">{formData.address || 'Address'}</p>
                </div>
                <div className="bg-gray-800 text-white py-1 text-center">
                  <p className="text-xs font-bold">{formData.payslipTitle || 'SALARY SLIP'}</p>
                </div>
                <div className="p-3 text-xs space-y-2">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Employee:</span>
                    <span>John Doe (EMP001)</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Net Pay:</span>
                    <span className="font-bold text-green-600">₹25,000.00</span>
                  </div>
                  {formData.showSignature && (
                    <div className="border-t pt-2 mt-2 flex justify-between">
                      <div className="text-center">
                        <div className="border-t border-gray-300 w-16 mt-4"></div>
                        <p className="text-[10px] text-gray-500">Employee</p>
                      </div>
                      <div className="text-center">
                        <div className="border-t border-gray-300 w-16 mt-4"></div>
                        <p className="text-[10px] text-gray-500">{formData.authorizedSignatory || 'Signatory'}</p>
                      </div>
                    </div>
                  )}
                </div>
                <div className="bg-gray-50 p-2 text-center">
                  <p className="text-[8px] text-gray-400 italic">{formData.footerNote || 'Footer note'}</p>
                </div>
              </div>
              <p className="text-sm text-gray-500 mt-4">
                Preview of how your payslip will look. Generate a real payslip from the Payments section.
              </p>
            </CardBody>
          </Card>
        </div>
      )}

      {/* Rounding Tab */}
      {activeTab === 'rounding' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-green-500 to-green-600 flex items-center justify-center">
                  <Calculator className="h-5 w-5 text-white" />
                </div>
                <h3 className="font-semibold text-gray-900">Salary Rounding Options</h3>
              </div>
            </CardHeader>
            <CardBody className="space-y-4">
              <Select
                label="Rounding Method"
                value={formData.roundingMethod || 'none'}
                onChange={(e) => setFormData({ ...formData, roundingMethod: e.target.value as CompanySettings['roundingMethod'] })}
                options={[
                  { value: 'none', label: 'No Rounding (Show exact amount)' },
                  { value: 'round', label: 'Round (Standard rounding)' },
                  { value: 'floor', label: 'Round Down (Always lower)' },
                  { value: 'ceil', label: 'Round Up (Always higher)' },
                ]}
              />
              <Select
                label="Round to Nearest"
                value={(formData.roundingPrecision ?? 0).toString()}
                onChange={(e) => setFormData({ ...formData, roundingPrecision: parseInt(e.target.value) })}
                options={[
                  { value: '0', label: 'Nearest Rupee (₹1)' },
                  { value: '1', label: 'Nearest ₹10' },
                  { value: '2', label: 'Nearest ₹100' },
                ]}
              />
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                <p className="text-sm text-yellow-800">
                  <strong>Note:</strong> Rounding settings affect salary calculations for display and payments. 
                  The base earned amount is always calculated precisely before rounding is applied.
                </p>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <h3 className="font-semibold text-gray-900">Rounding Examples</h3>
            </CardHeader>
            <CardBody>
              <div className="space-y-4">
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-sm font-medium text-gray-700 mb-3">If calculated salary is ₹24,567.85:</p>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-gray-500">
                        <th className="pb-2">Method</th>
                        <th className="pb-2">To ₹1</th>
                        <th className="pb-2">To ₹10</th>
                        <th className="pb-2">To ₹100</th>
                      </tr>
                    </thead>
                    <tbody className="text-gray-700">
                      <tr>
                        <td className="py-1">None</td>
                        <td>₹24,567.85</td>
                        <td>₹24,567.85</td>
                        <td>₹24,567.85</td>
                      </tr>
                      <tr>
                        <td className="py-1">Round</td>
                        <td>₹24,568</td>
                        <td>₹24,570</td>
                        <td>₹24,600</td>
                      </tr>
                      <tr>
                        <td className="py-1">Floor</td>
                        <td>₹24,567</td>
                        <td>₹24,560</td>
                        <td>₹24,500</td>
                      </tr>
                      <tr>
                        <td className="py-1">Ceil</td>
                        <td>₹24,568</td>
                        <td>₹24,570</td>
                        <td>₹24,600</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p className="text-sm text-gray-500">
                  <strong>Current Setting:</strong> {
                    formData.roundingMethod === 'none' ? 'No rounding' :
                    `${formData.roundingMethod === 'round' ? 'Standard' : formData.roundingMethod === 'floor' ? 'Round down' : 'Round up'} to nearest ₹${formData.roundingPrecision === 0 ? '1' : formData.roundingPrecision === 1 ? '10' : '100'}`
                  }
                </p>
              </div>
            </CardBody>
          </Card>
        </div>
      )}

      {/* Statutory Tab */}
      {activeTab === 'statutory' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center">
                  <Percent className="h-5 w-5 text-white" />
                </div>
                <h3 className="font-semibold text-gray-900">Statutory Percentages</h3>
              </div>
            </CardHeader>
            <CardBody className="space-y-4">
              <Input
                label="EPF Percentage (%)"
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={formData.pfPercentage ?? 12}
                onChange={(e) => setFormData({ ...formData, pfPercentage: parseFloat(e.target.value) || 12 })}
                placeholder="12"
              />
              <p className="text-xs text-gray-500 -mt-2">
                Default: 12%. EPF = (Basic Earned + DA Earned) × PF%
              </p>
              
              <Input
                label="ESI Percentage (%)"
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={formData.esiPercentage ?? 0.75}
                onChange={(e) => setFormData({ ...formData, esiPercentage: parseFloat(e.target.value) || 0.75 })}
                placeholder="0.75"
              />
              <p className="text-xs text-gray-500 -mt-2">
                Default: 0.75%. ESI = (Basic + DA + HRA + OT) × ESI%
              </p>
              
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mt-4">
                <p className="text-sm text-blue-800">
                  <strong>Note:</strong> These percentages will apply to all employees who have PF/ESI enabled. 
                  Changes will affect all future salary calculations.
                </p>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <h3 className="font-semibold text-gray-900">Current Statutory Settings</h3>
            </CardHeader>
            <CardBody>
              <div className="space-y-4">
                <div className="bg-gray-50 rounded-lg p-4">
                  <h4 className="font-medium text-gray-700 mb-3">Summary</h4>
                  <div className="space-y-3">
                    <div className="flex justify-between items-center border-b border-gray-200 pb-2">
                      <span className="text-gray-600">EPF Rate:</span>
                      <span className="font-bold text-blue-600">{formData.pfPercentage ?? 12}%</span>
                    </div>
                    <div className="flex justify-between items-center border-b border-gray-200 pb-2">
                      <span className="text-gray-600">ESI Rate:</span>
                      <span className="font-bold text-green-600">{formData.esiPercentage ?? 0.75}%</span>
                    </div>
                  </div>
                </div>
                
                <div className="bg-yellow-50 rounded-lg p-4">
                  <h4 className="font-medium text-yellow-800 mb-2">Example Calculation</h4>
                  <p className="text-sm text-yellow-700 mb-2">If Basic Earned = ₹10,000, DA Earned = ₹2,000:</p>
                  <div className="space-y-1 text-sm">
                    <p className="text-yellow-700">
                      <strong>EPF:</strong> (10,000 + 2,000) × {formData.pfPercentage ?? 12}% = ₹{((12000 * (formData.pfPercentage ?? 12)) / 100).toFixed(2)}
                    </p>
                    <p className="text-yellow-700">
                      <strong>ESI:</strong> Gross × {formData.esiPercentage ?? 0.75}%
                    </p>
                  </div>
                </div>
              </div>
            </CardBody>
          </Card>
        </div>
      )}

      {/* Keyboard Shortcuts Card */}
      <Card>
        <CardHeader>
          <h3 className="font-semibold text-gray-900">Keyboard Shortcuts</h3>
        </CardHeader>
        <CardBody>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            {[
              { key: 'F2', action: 'Pending View' },
              { key: 'F4', action: 'Payments' },
              { key: 'F7', action: 'Attendance' },
              { key: 'F8', action: 'Registers' },
              { key: 'F9', action: 'Employees' },
              { key: 'Ctrl+S', action: 'Save' },
              { key: 'Ctrl+E', action: 'Export' },
              { key: 'Esc', action: 'Close Modal / Back' },
            ].map((shortcut) => (
              <div key={shortcut.key} className="flex items-center gap-2">
                <kbd className="px-2 py-1 bg-gray-100 border border-gray-300 rounded text-xs font-mono">
                  {shortcut.key}
                </kbd>
                <span className="text-gray-600">{shortcut.action}</span>
              </div>
            ))}
          </div>
        </CardBody>
      </Card>

      {/* About Card */}
      <Card>
        <CardHeader>
          <h3 className="font-semibold text-gray-900">About PayMaster Pro</h3>
        </CardHeader>
        <CardBody>
          <div className="space-y-2 text-sm text-gray-600">
            <p><strong>Version:</strong> 1.0.0</p>
            <p><strong>Technology:</strong> React + TypeScript + IndexedDB</p>
            <p className="pt-2">
              PayMaster Pro is a complete payroll management system designed for small to medium businesses.
              All data is stored locally in your browser using IndexedDB for offline capability.
            </p>
            <p className="pt-2">
              <strong>Features:</strong>
            </p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li>Employee management with departments</li>
              <li>Monthly and daily wage support</li>
              <li>Attendance tracking with locking</li>
              <li>Payment processing with auto-adjustment</li>
              <li>Customizable payslip design</li>
              <li>Salary rounding options</li>
              <li>Comprehensive reports and registers</li>
              <li>PDF generation for salary slips and reports</li>
              <li>Full audit logging</li>
              <li>Backup and restore functionality</li>
            </ul>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
