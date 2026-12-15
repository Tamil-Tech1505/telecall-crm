import { useEffect, useState } from 'react';
import { Plus, Search, Eye, Edit2 } from 'lucide-react';
import api, { getApiError } from '../services/api';
import { useToast } from '../context/ToastContext';
import { Badge, EmptyState, Modal, PageHeader, SkeletonRows } from '../components/UI';
import { formatCurrency, formatDate } from '../utils/format';

const emptyStudent = {
  full_name: '',
  dob: '',
  gender: '',
  phone: '',
  email: '',
  address: '',
  city: '',
  state: '',
  pin_code: '',
  qualification: '',
  institution_name: '',
  year_of_passing: '',
  notes: '',
};

export default function StudentsPage() {
  const { showToast } = useToast();
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyStudent);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState(null);

  async function loadStudents() {
    setLoading(true);
    try {
      const res = await api.get('/students', { params: { search: search || undefined, limit: 50 } });
      setStudents(res.data.data || []);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadStudents();
  }, [search]);

  function openCreate() {
    setEditing(null);
    setForm(emptyStudent);
    setModalOpen(true);
  }

  function openEdit(s) {
    setEditing(s);
    setForm({
      full_name: s.full_name || '',
      dob: s.dob ? String(s.dob).slice(0, 10) : '',
      gender: s.gender || '',
      phone: s.phone || '',
      email: s.email || '',
      address: s.address || '',
      city: s.city || '',
      state: s.state || '',
      pin_code: s.pin_code || '',
      qualification: s.qualification || '',
      institution_name: s.institution_name || '',
      year_of_passing: s.year_of_passing || '',
      notes: s.notes || '',
    });
    setModalOpen(true);
  }

  async function openProfile(id) {
    try {
      const res = await api.get(`/students/${id}`);
      setProfile(res.data.data);
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/students/${editing.id}`, form);
        showToast('Student updated');
      } else {
        await api.post('/students', form);
        showToast('Student created');
      }
      setModalOpen(false);
      loadStudents();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Students"
        subtitle="Unified student profiles linked to enquiries, registrations, documents and payments."
        actions={
          <button type="button" onClick={openCreate} className="btn-primary">
            <Plus className="w-4 h-4" /> Add Student
          </button>
        }
      />

      <div className="crm-card p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, code, phone, email, city..."
            className="crm-input pl-9"
          />
        </div>
      </div>

      <div className="crm-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50/80 border-b border-slate-200">
              <tr>
                <th className="th-cell">Student</th>
                <th className="th-cell">Phone</th>
                <th className="th-cell">City</th>
                <th className="th-cell">Qualification</th>
                <th className="th-cell">Registrations</th>
                <th className="th-cell">Docs</th>
                <th className="th-cell text-right">Actions</th>
              </tr>
            </thead>
            {loading ? (
              <SkeletonRows rows={5} cols={7} />
            ) : students.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={7}>
                    <EmptyState title="No students yet" description="Students are created directly here or through the registration workflow." />
                  </td>
                </tr>
              </tbody>
            ) : (
              <tbody className="divide-y divide-slate-100">
                {students.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="td-cell">
                      <p className="font-medium text-slate-900">{s.full_name}</p>
                      <p className="text-[11px] text-slate-400">{s.student_code}</p>
                    </td>
                    <td className="td-cell">
                      <p>{s.phone}</p>
                      {s.email && <p className="text-[11px] text-slate-400">{s.email}</p>}
                    </td>
                    <td className="td-cell">{s.city || '—'}</td>
                    <td className="td-cell">{s.qualification || '—'}</td>
                    <td className="td-cell">{s.registration_count || 0}</td>
                    <td className="td-cell">{s.document_count || 0}</td>
                    <td className="td-cell text-right whitespace-nowrap">
                      <button type="button" onClick={() => openProfile(s.id)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900">
                        <Eye className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => openEdit(s)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-accent">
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Student Profile' : 'Add Student'} size="lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="crm-label">Full Name *</label>
              <input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">Phone *</label>
              <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">Email</label>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">Date of Birth</label>
              <input type="date" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">Gender</label>
              <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className="crm-input">
                <option value="">Select...</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
                <option value="prefer_not_to_say">Prefer not to say</option>
              </select>
            </div>
            <div>
              <label className="crm-label">Qualification</label>
              <input value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">Institution Name</label>
              <input value={form.institution_name} onChange={(e) => setForm({ ...form, institution_name: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">Year of Passing</label>
              <input type="number" value={form.year_of_passing} onChange={(e) => setForm({ ...form, year_of_passing: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">City</label>
              <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">State</label>
              <input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">PIN Code</label>
              <input value={form.pin_code} onChange={(e) => setForm({ ...form, pin_code: e.target.value })} className="crm-input" />
            </div>
            <div className="sm:col-span-2">
              <label className="crm-label">Address</label>
              <textarea rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="crm-input" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving...' : 'Save Student'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(profile)} onClose={() => setProfile(null)} title={profile ? `${profile.full_name} (${profile.student_code})` : ''} size="lg">
        {profile && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-100">
              <div><p className="text-slate-400">Phone</p><p className="font-medium text-slate-900">{profile.phone}</p></div>
              <div><p className="text-slate-400">Email</p><p className="font-medium text-slate-900">{profile.email || '—'}</p></div>
              <div><p className="text-slate-400">City</p><p className="font-medium text-slate-900">{profile.city || '—'}</p></div>
              <div><p className="text-slate-400">Qualification</p><p className="font-medium text-slate-900">{profile.qualification || '—'}</p></div>
              <div><p className="text-slate-400">Institution</p><p className="font-medium text-slate-900">{profile.institution_name || '—'}</p></div>
              <div><p className="text-slate-400">Passing Year</p><p className="font-medium text-slate-900">{profile.year_of_passing || '—'}</p></div>
            </div>

            <div>
              <h4 className="font-semibold text-slate-600 uppercase tracking-wider mb-2">Registrations ({profile.registrations?.length || 0})</h4>
              {profile.registrations?.length ? (
                <div className="space-y-2">
                  {profile.registrations.map((r) => (
                    <div key={r.id} className="rounded-lg border border-slate-200 p-3 flex items-center justify-between">
                      <div>
                        <p className="font-medium text-slate-900">{r.course_name} ({r.registration_number})</p>
                        <p className="text-slate-500">Registered {formatDate(r.registration_date)} · Paid {formatCurrency(r.amount_paid)} / {formatCurrency(r.net_fee)}</p>
                      </div>
                      <div className="flex gap-1.5"><Badge value={r.status} /><Badge value={r.payment_status} /></div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-slate-400">No registrations yet.</p>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
