import { useState } from 'react';
import { Plus, Edit, Trash2, Building2 } from 'lucide-react';
import { Card, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useApp } from '@/context/AppContext';
import * as db from '@/db/database';
import { Department } from '@/types';

export function Departments() {
  const { departments, employees, loadDepartments } = useApp();
  const [showModal, setShowModal] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [deptName, setDeptName] = useState('');
  const [error, setError] = useState('');
  const [deleteError, setDeleteError] = useState('');

  const handleOpenModal = (dept?: Department) => {
    if (dept) {
      setEditingDept(dept);
      setDeptName(dept.name);
    } else {
      setEditingDept(null);
      setDeptName('');
    }
    setError('');
    setShowModal(true);
  };

  const handleSubmit = async () => {
    if (!deptName.trim()) {
      setError('Department name is required');
      return;
    }

    try {
      if (editingDept) {
        await db.updateDepartment(editingDept.id, deptName.trim());
      } else {
        await db.addDepartment(deptName.trim());
      }
      await loadDepartments();
      setShowModal(false);
      setDeptName('');
      setEditingDept(null);
    } catch (err) {
      setError('Error saving department');
    }
  };

  const handleDelete = async (dept: Department) => {
    const empCount = employees.filter(e => e.departmentId === dept.id).length;
    if (empCount > 0) {
      setDeleteError(`Cannot delete "${dept.name}" - ${empCount} employees are assigned to this department.`);
      return;
    }

    const success = await db.deleteDepartment(dept.id);
    if (success) {
      await loadDepartments();
      setDeleteError('');
    } else {
      setDeleteError('Error deleting department');
    }
  };

  const getEmployeeCount = (deptId: string) => {
    return employees.filter(e => e.departmentId === deptId).length;
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Departments</h1>
          <p className="text-gray-500 mt-1">Organize your workforce by departments</p>
        </div>
        <Button onClick={() => handleOpenModal()}>
          <Plus size={20} className="mr-2" />
          Add Department
        </Button>
      </div>

      {deleteError && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
          {deleteError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {departments.length === 0 ? (
          <Card className="col-span-full">
            <CardBody className="text-center py-12">
              <Building2 className="mx-auto h-12 w-12 text-gray-300 mb-4" />
              <p className="text-gray-500">No departments found. Add your first department.</p>
            </CardBody>
          </Card>
        ) : (
          departments.map((dept) => (
            <Card key={dept.id} className="hover:shadow-lg transition-shadow">
              <CardBody>
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center">
                      <Building2 className="h-6 w-6 text-white" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-900 text-lg">{dept.name}</h3>
                      <p className="text-sm text-gray-500 mt-1">
                        {getEmployeeCount(dept.id)} employees
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => handleOpenModal(dept)}
                      className="p-2 rounded-lg hover:bg-blue-50 text-blue-600 transition-colors"
                      title="Edit"
                    >
                      <Edit size={18} />
                    </button>
                    <button
                      onClick={() => handleDelete(dept)}
                      className="p-2 rounded-lg hover:bg-red-50 text-red-600 transition-colors"
                      title="Delete"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              </CardBody>
            </Card>
          ))
        )}
      </div>

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editingDept ? 'Edit Department' : 'Add Department'}
        size="sm"
      >
        <div className="space-y-4">
          <Input
            label="Department Name"
            value={deptName}
            onChange={(e) => setDeptName(e.target.value)}
            placeholder="e.g., Engineering, Sales, HR"
            error={error}
            autoFocus
          />
          <div className="flex justify-end gap-3 pt-4">
            <Button variant="secondary" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button onClick={handleSubmit}>
              {editingDept ? 'Update' : 'Add'} Department
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
