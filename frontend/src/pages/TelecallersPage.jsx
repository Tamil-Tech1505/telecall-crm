import { useEffect, useState } from 'react';
import { Plus, Edit2 } from 'lucide-react';
import api, { getApiError } from '../services/api';
import { useToast } from '../context/ToastContext';
import { Badge, Modal, PageHeader, SkeletonRows } from '../components/UI';
import { formatDateTime } from '../utils/format';

export default function TelecallersPage() {
  const { showToast } = useToast();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'telecaller',
    phone: '',
    status: 'active',
  });

  async function load() {
    setLoading(true);
    try {
      const res = await api.get('/users');
      setUsers(res.data.data || []);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function openCreate() {
    setEditing(null);
    setForm({ name: '', email: '', password: '', role: 'telecaller', phone: '', status: 'active' });
    setModalOpen(true);
  }

  function openEdit(u) {
    setEditing(u);
    setForm({ name: u.name, email: u.email, password: '', role: u.role, phone: u.phone || '', status: u.status });
    setModalOpen(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/users/${editing.id}`, form);
        showToast('User updated');
      } else {
        await api.post('/users', form);
        showToast('User created');
      }
      setModalOpen(false);
      load();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Telecallers & Users"
        subtitle="Manage admin and telecaller accounts, workload and status."
        actions={
          <button type="button" onClick={openCreate} className="btn-primary">
            <Plus className="w-4 h-4" /> Add User
          </button>
        }
      />

      <div className="crm-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50/80 border-b border-slate-200">
              <tr>
                <th className="th-cell">Name</th>
                <th className="th-cell">Role</th>
                <th className="th-cell">Phone</th>
                <th className="th-cell">Assigned Leads</th>
                <th className="th-cell">Calls</th>
                <th className="th-cell">Status</th>
                <th className="th-cell">Last Login</th>
                <th className="th-cell text-right">Action</th>
              </tr>
            </thead>
            {loading ? (
              <SkeletonRows rows={4} cols={8} />
            ) : (
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="td-cell">
                      <p className="font-medium text-slate-900">{u.name}</p>
                      <p className="text-[11px] text-slate-500">{u.email}</p>
                    </td>
                    <td className="td-cell text-xs uppercase font-medium text-accent">{u.role}</td>
                    <td className="td-cell text-xs">{u.phone || '—'}</td>
                    <td className="td-cell text-xs">{u.assigned_leads} ({u.registered_leads} reg)</td>
                    <td className="td-cell text-xs">{u.total_calls}</td>
                    <td className="td-cell"><Badge value={u.status} /></td>
                    <td className="td-cell text-xs text-slate-500">{formatDateTime(u.last_login_at)}</td>
                    <td className="td-cell text-right">
                      <button type="button" onClick={() => openEdit(u)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-accent">
                        <Edit2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            )}
          </table>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit User' : 'Create User'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="crm-label">Full Name *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">Email *</label>
              <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">{editing ? 'New Password (leave blank to keep)' : 'Password (min 8 chars) *'}</label>
              <input type="password" required={!editing} minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">Phone</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">Role</label>
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="crm-input">
                <option value="telecaller">Telecaller</option>
                <option value="admin">Admin</option>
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
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving...' : 'Save User'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
