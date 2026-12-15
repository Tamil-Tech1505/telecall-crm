import { useEffect, useState } from 'react';
import { Plus, Search, Edit2, Trash2, BookOpen } from 'lucide-react';
import api, { getApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Badge, ConfirmDialog, EmptyState, Modal, PageHeader, SkeletonRows } from '../components/UI';
import { formatCurrency } from '../utils/format';

const emptyCourse = {
  name: '',
  code: '',
  description: '',
  duration: '',
  fee: 0,
  mode: 'online',
  status: 'active',
};

export default function CoursesPage() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyCourse);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  async function loadCourses() {
    setLoading(true);
    try {
      const params = {};
      if (search) params.search = search;
      if (status) params.status = status;
      const res = await api.get('/courses', { params });
      setCourses(res.data.data || []);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCourses();
  }, [search, status]);

  function openCreate() {
    setEditing(null);
    setForm(emptyCourse);
    setModalOpen(true);
  }

  function openEdit(c) {
    setEditing(c);
    setForm({
      name: c.name,
      code: c.code,
      description: c.description || '',
      duration: c.duration,
      fee: Number(c.fee),
      mode: c.mode,
      status: c.status,
    });
    setModalOpen(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/courses/${editing.id}`, form);
        showToast('Course updated');
      } else {
        await api.post('/courses', form);
        showToast('Course created');
      }
      setModalOpen(false);
      loadCourses();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await api.delete(`/courses/${deleteTarget.id}`);
      showToast('Course deleted');
      setDeleteTarget(null);
      loadCourses();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Course Management"
        subtitle="Manage active programs, durations, delivery modes and fees."
        actions={
          isAdmin && (
            <button type="button" onClick={openCreate} className="btn-primary">
              <Plus className="w-4 h-4" /> Add Course
            </button>
          )
        }
      />

      <div className="crm-card p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search courses by name or code..."
            className="crm-input pl-9"
          />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="crm-input sm:w-44">
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      <div className="crm-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50/80 border-b border-slate-200">
              <tr>
                <th className="th-cell">Course</th>
                <th className="th-cell">Code</th>
                <th className="th-cell">Duration</th>
                <th className="th-cell">Mode</th>
                <th className="th-cell">Fee</th>
                <th className="th-cell">Leads / Regs</th>
                <th className="th-cell">Status</th>
                {isAdmin && <th className="th-cell text-right">Actions</th>}
              </tr>
            </thead>
            {loading ? (
              <SkeletonRows rows={5} cols={isAdmin ? 8 : 7} />
            ) : courses.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={isAdmin ? 8 : 7}>
                    <EmptyState title="No courses found" description="Add courses to start assigning student enquiries." />
                  </td>
                </tr>
              </tbody>
            ) : (
              <tbody className="divide-y divide-slate-100">
                {courses.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="td-cell">
                      <div className="flex items-start gap-2.5">
                        <div className="p-2 rounded-lg bg-accent-soft text-accent mt-0.5">
                          <BookOpen className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="font-medium text-slate-900">{c.name}</p>
                          {c.description && <p className="text-xs text-slate-500 line-clamp-1 max-w-md">{c.description}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="td-cell font-mono text-xs text-slate-600">{c.code}</td>
                    <td className="td-cell">{c.duration}</td>
                    <td className="td-cell capitalize">{c.mode}</td>
                    <td className="td-cell font-medium text-slate-900">{formatCurrency(c.fee)}</td>
                    <td className="td-cell text-xs text-slate-600">
                      {c.lead_count || 0} leads · {c.registration_count || 0} regs
                    </td>
                    <td className="td-cell">
                      <Badge value={c.status} />
                    </td>
                    {isAdmin && (
                      <td className="td-cell text-right whitespace-nowrap">
                        <button type="button" onClick={() => openEdit(c)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-accent">
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(c)} className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            )}
          </table>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Course' : 'Add New Course'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="crm-label">Course Name *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">Course Code *</label>
              <input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">Duration *</label>
              <input required value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} placeholder="e.g. 6 Months" className="crm-input" />
            </div>
            <div>
              <label className="crm-label">Course Fee (INR) *</label>
              <input type="number" min="0" required value={form.fee} onChange={(e) => setForm({ ...form, fee: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">Mode</label>
              <select value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })} className="crm-input">
                <option value="online">Online</option>
                <option value="offline">Offline</option>
                <option value="hybrid">Hybrid</option>
              </select>
            </div>
            <div>
              <label className="crm-label">Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="crm-input">
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>
          <div>
            <label className="crm-label">Description</label>
            <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="crm-input" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving...' : 'Save Course'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Course"
        message={`Delete "${deleteTarget?.name}"? Courses linked to existing leads or registrations cannot be deleted.`}
      />
    </div>
  );
}
