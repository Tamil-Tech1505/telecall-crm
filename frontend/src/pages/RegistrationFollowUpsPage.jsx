import { useEffect, useState } from 'react';
import { Plus, CheckCircle2, Trash2, Calendar, List, Search } from 'lucide-react';
import api, { getApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Badge, ConfirmDialog, EmptyState, Modal, PageHeader, SkeletonRows } from '../components/UI';
import { formatCurrency, formatDate } from '../utils/format';

const BUCKETS = [
  { key: '', label: 'All' },
  { key: 'today', label: "Today's" },
  { key: 'overdue', label: 'Overdue' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'completed', label: 'Completed' },
];

const STAGES = [
  { key: 'document_collection', label: 'Document Collection' },
  { key: 'fee_payment', label: 'Fee Payment' },
  { key: 'verification', label: 'Verification' },
  { key: 'batch_confirmation', label: 'Batch Confirmation' },
  { key: 'onboarding', label: 'Onboarding' },
  { key: 'other', label: 'Other' },
];

function stageLabel(key) {
  return STAGES.find((s) => s.key === key)?.label || key;
}

export default function RegistrationFollowUpsPage() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState([]);
  const [counts, setCounts] = useState({ today: 0, overdue: 0, upcoming: 0, completed: 0 });
  const [registrations, setRegistrations] = useState([]);
  const [telecallers, setTelecallers] = useState([]);
  const [bucket, setBucket] = useState('');
  const [stageFilter, setStageFilter] = useState('');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('list');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [form, setForm] = useState({
    registration_id: '',
    assigned_to: '',
    stage: 'document_collection',
    follow_up_date: new Date().toISOString().slice(0, 10),
    follow_up_time: '11:00',
    priority: 'Medium',
    status: 'Pending',
    notes: '',
  });

  async function load() {
    setLoading(true);
    try {
      const [rfRes, rRes, tRes] = await Promise.all([
        api.get('/registration-followups', {
          params: {
            bucket: bucket || undefined,
            stage: stageFilter || undefined,
            search: search || undefined,
          },
        }),
        api.get('/registrations'),
        api.get('/users/telecallers'),
      ]);
      setItems(rfRes.data.data || []);
      setCounts(rfRes.data.meta?.counts || {});
      setRegistrations(rRes.data.data || []);
      setTelecallers(tRes.data.data || []);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [bucket, stageFilter, search]);

  async function handleCreate(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/registration-followups', {
        ...form,
        registration_id: Number(form.registration_id),
        assigned_to: form.assigned_to ? Number(form.assigned_to) : null,
      });
      showToast('Registration follow-up scheduled');
      setModalOpen(false);
      setForm({
        registration_id: '',
        assigned_to: '',
        stage: 'document_collection',
        follow_up_date: new Date().toISOString().slice(0, 10),
        follow_up_time: '11:00',
        priority: 'Medium',
        status: 'Pending',
        notes: '',
      });
      load();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function markCompleted(item) {
    try {
      await api.put(`/registration-followups/${item.id}`, {
        registration_id: item.registration_id,
        assigned_to: item.assigned_to,
        stage: item.stage,
        follow_up_date: String(item.follow_up_date).slice(0, 10),
        follow_up_time: String(item.follow_up_time).slice(0, 5),
        priority: item.priority,
        status: 'Completed',
        notes: item.notes || '',
      });
      showToast('Registration follow-up marked completed');
      load();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await api.delete(`/registration-followups/${deleteTarget.id}`);
      showToast('Registration follow-up deleted');
      setDeleteTarget(null);
      load();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  }

  const grouped = items.reduce((acc, item) => {
    const key = String(item.follow_up_date).slice(0, 10);
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  return (
    <div className="space-y-5">
      <PageHeader
        title="Registration Follow-ups"
        subtitle="Dedicated post-registration tracking for documents, pending fees, verification and batch onboarding."
        actions={
          <>
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${viewMode === 'list' ? 'bg-accent text-white' : 'text-slate-600'}`}
              >
                <List className="w-3.5 h-3.5" /> List
              </button>
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${viewMode === 'calendar' ? 'bg-accent text-white' : 'text-slate-600'}`}
              >
                <Calendar className="w-3.5 h-3.5" /> Agenda
              </button>
            </div>
            <button type="button" onClick={() => setModalOpen(true)} className="btn-primary">
              <Plus className="w-4 h-4" /> Schedule Reg. Follow-up
            </button>
          </>
        }
      />

      {/* Bucket Tabs */}
      <div className="flex flex-wrap gap-2">
        {BUCKETS.map((b) => {
          const count = b.key ? counts[b.key] || 0 : null;
          return (
            <button
              key={b.key}
              type="button"
              onClick={() => setBucket(b.key)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium border transition ${
                bucket === b.key
                  ? 'bg-navy text-white border-navy'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {b.label}
              {count !== null && <span className="ml-1.5 opacity-80">({count})</span>}
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="crm-card p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by student, phone, registration no. or course..."
            className="crm-input pl-9"
          />
        </div>
        <select value={stageFilter} onChange={(e) => setStageFilter(e.target.value)} className="crm-input sm:w-56">
          <option value="">All Stages</option>
          {STAGES.map((s) => (
            <option key={s.key} value={s.key}>{s.label}</option>
          ))}
        </select>
      </div>

      {viewMode === 'list' ? (
        <div className="crm-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50/80 border-b border-slate-200">
                <tr>
                  <th className="th-cell">Registration</th>
                  <th className="th-cell">Student</th>
                  <th className="th-cell">Stage</th>
                  <th className="th-cell">Balance Due</th>
                  <th className="th-cell">Date & Time</th>
                  <th className="th-cell">Assigned</th>
                  <th className="th-cell">Priority</th>
                  <th className="th-cell">Status</th>
                  <th className="th-cell text-right">Actions</th>
                </tr>
              </thead>
              {loading ? (
                <SkeletonRows rows={5} cols={9} />
              ) : items.length === 0 ? (
                <tbody>
                  <tr>
                    <td colSpan={9}>
                      <EmptyState
                        title="No registration follow-ups yet"
                        description="Track document collection, pending fee payments, verification and batch onboarding separately from lead enquiries."
                      />
                    </td>
                  </tr>
                </tbody>
              ) : (
                <tbody className="divide-y divide-slate-100">
                  {items.map((rf) => (
                    <tr key={rf.id} className="hover:bg-slate-50/70">
                      <td className="td-cell">
                        <p className="font-mono text-xs text-accent font-medium">{rf.registration_number}</p>
                        <p className="text-[11px] text-slate-500">{rf.course_name}</p>
                      </td>
                      <td className="td-cell">
                        <p className="font-medium text-slate-900">{rf.student_name}</p>
                        <p className="text-[11px] text-slate-500">{rf.phone}</p>
                      </td>
                      <td className="td-cell">
                        <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-accent">
                          {stageLabel(rf.stage)}
                        </span>
                      </td>
                      <td className="td-cell text-xs">
                        <span className={Number(rf.remaining_amount) > 0 ? 'font-medium text-red-600' : 'text-green-700 font-medium'}>
                          {Number(rf.remaining_amount) > 0 ? formatCurrency(rf.remaining_amount) : 'Paid'}
                        </span>
                      </td>
                      <td className="td-cell text-xs whitespace-nowrap">
                        <p className="font-medium text-slate-800">{formatDate(rf.follow_up_date)}</p>
                        <p className="text-slate-500">{String(rf.follow_up_time || '').slice(0, 5)}</p>
                      </td>
                      <td className="td-cell text-xs">{rf.assigned_name || '—'}</td>
                      <td className="td-cell"><Badge value={rf.priority} /></td>
                      <td className="td-cell"><Badge value={rf.status} /></td>
                      <td className="td-cell text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {rf.status === 'Pending' && (
                            <button
                              type="button"
                              onClick={() => markCompleted(rf)}
                              className="inline-flex items-center gap-1 rounded-lg border border-green-200 bg-green-50 px-2 py-1 text-xs font-medium text-green-700 hover:bg-green-100"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Done
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(rf)}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"
                              title="Delete"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              )}
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Object.keys(grouped).length === 0 ? (
            <div className="md:col-span-3 crm-card">
              <EmptyState title="No scheduled dates" description="Nothing on the agenda for the selected filter." />
            </div>
          ) : (
            Object.entries(grouped).map(([date, dayItems]) => (
              <div key={date} className="crm-card p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-sm font-semibold text-slate-900">{formatDate(date)}</span>
                  <span className="text-xs text-slate-400">{dayItems.length} task(s)</span>
                </div>
                {dayItems.map((rf) => (
                  <div key={rf.id} className="rounded-xl border border-slate-200/80 p-3 bg-slate-50/50 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-accent">{String(rf.follow_up_time).slice(0, 5)}</span>
                      <Badge value={rf.priority} />
                    </div>
                    <p className="text-sm font-medium text-slate-900">{rf.student_name}</p>
                    <p className="text-xs text-slate-500">{rf.registration_number} · {stageLabel(rf.stage)}</p>
                    {rf.notes && <p className="text-xs text-slate-600">{rf.notes}</p>}
                  </div>
                ))}
              </div>
            ))
          )}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Schedule Registration Follow-up">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="crm-label">Registration *</label>
            <select required value={form.registration_id} onChange={(e) => setForm({ ...form, registration_id: e.target.value })} className="crm-input">
              <option value="">Select registration...</option>
              {registrations.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.registration_number} — {r.student_name} ({r.course_name}, Due: {formatCurrency(r.remaining_amount)})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="crm-label">Follow-up Stage</label>
              <select value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value })} className="crm-input">
                {STAGES.map((s) => (
                  <option key={s.key} value={s.key}>{s.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="crm-label">Priority</label>
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="crm-input">
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </select>
            </div>
            <div>
              <label className="crm-label">Date *</label>
              <input type="date" required value={form.follow_up_date} onChange={(e) => setForm({ ...form, follow_up_date: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">Time *</label>
              <input type="time" required value={form.follow_up_time} onChange={(e) => setForm({ ...form, follow_up_time: e.target.value })} className="crm-input" />
            </div>
            {isAdmin && (
              <div className="sm:col-span-2">
                <label className="crm-label">Assign To</label>
                <select value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })} className="crm-input">
                  <option value="">Registration owner / Me</option>
                  {telecallers.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div>
            <label className="crm-label">Notes</label>
            <textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="crm-input" placeholder="e.g. Collect ID proof, confirm balance installment date..." />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving...' : 'Schedule'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Registration Follow-up"
        message={`Delete this follow-up for "${deleteTarget?.student_name}" (${deleteTarget?.registration_number})?`}
      />
    </div>
  );
}
