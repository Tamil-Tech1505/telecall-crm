import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, CheckCircle2, Calendar, List } from 'lucide-react';
import api, { getApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Badge, EmptyState, Modal, PageHeader, SkeletonRows } from '../components/UI';
import { formatDate } from '../utils/format';

const BUCKETS = [
  { key: '', label: 'All' },
  { key: 'today', label: "Today's" },
  { key: 'overdue', label: 'Overdue' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'completed', label: 'Completed' },
];

export default function FollowUpsPage() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [items, setItems] = useState([]);
  const [counts, setCounts] = useState({ today: 0, overdue: 0, upcoming: 0, completed: 0 });
  const [leads, setLeads] = useState([]);
  const [telecallers, setTelecallers] = useState([]);
  const [bucket, setBucket] = useState('');
  const [viewMode, setViewMode] = useState('list');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(searchParams.get('new') === '1');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    lead_id: '',
    assigned_to: '',
    follow_up_date: new Date().toISOString().slice(0, 10),
    follow_up_time: '11:00',
    priority: 'Medium',
    status: 'Pending',
    notes: '',
  });

  async function load() {
    setLoading(true);
    try {
      const [fRes, lRes, tRes] = await Promise.all([
        api.get('/followups', { params: { bucket: bucket || undefined } }),
        api.get('/leads', { params: { limit: 100 } }),
        api.get('/users/telecallers'),
      ]);
      setItems(fRes.data.data || []);
      setCounts(fRes.data.meta?.counts || {});
      setLeads(lRes.data.data || []);
      setTelecallers(tRes.data.data || []);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [bucket]);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setModalOpen(true);
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  async function handleCreate(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/followups', {
        ...form,
        lead_id: form.lead_id ? Number(form.lead_id) : null,
        assigned_to: form.assigned_to ? Number(form.assigned_to) : null,
      });
      showToast('Follow-up scheduled');
      setModalOpen(false);
      load();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function markCompleted(item) {
    try {
      await api.put(`/followups/${item.id}`, {
        assigned_to: item.assigned_to,
        follow_up_date: String(item.follow_up_date).slice(0, 10),
        follow_up_time: String(item.follow_up_time).slice(0, 5),
        priority: item.priority,
        status: 'Completed',
        notes: item.notes || '',
      });
      showToast('Follow-up marked completed');
      load();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  }

  // Group items by date for calendar-style agenda view
  const grouped = items.reduce((acc, item) => {
    const key = String(item.follow_up_date).slice(0, 10);
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  return (
    <div className="space-y-5">
      <PageHeader
        title="Follow-ups"
        subtitle="Stay on top of scheduled callbacks, reminders and overdue enquiries."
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
              <Plus className="w-4 h-4" /> Schedule Follow-up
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

      {viewMode === 'list' ? (
        <div className="crm-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50/80 border-b border-slate-200">
                <tr>
                  <th className="th-cell">Contact</th>
                  <th className="th-cell">Course</th>
                  <th className="th-cell">Date & Time</th>
                  <th className="th-cell">Assigned</th>
                  <th className="th-cell">Priority</th>
                  <th className="th-cell">Status</th>
                  <th className="th-cell">Notes</th>
                  <th className="th-cell text-right">Action</th>
                </tr>
              </thead>
              {loading ? (
                <SkeletonRows rows={5} cols={8} />
              ) : items.length === 0 ? (
                <tbody>
                  <tr>
                    <td colSpan={8}>
                      <EmptyState title="No follow-ups in this view" description="Schedule a callback to keep leads moving through the funnel." />
                    </td>
                  </tr>
                </tbody>
              ) : (
                <tbody className="divide-y divide-slate-100">
                  {items.map((f) => (
                    <tr key={f.id} className="hover:bg-slate-50/70">
                      <td className="td-cell">
                        <p className="font-medium text-slate-900">{f.contact_name || '—'}</p>
                        <p className="text-[11px] text-slate-500">{f.phone || ''}</p>
                      </td>
                      <td className="td-cell text-xs">{f.course_name || '—'}</td>
                      <td className="td-cell text-xs whitespace-nowrap">
                        <p className="font-medium text-slate-800">{formatDate(f.follow_up_date)}</p>
                        <p className="text-slate-500">{String(f.follow_up_time || '').slice(0, 5)}</p>
                      </td>
                      <td className="td-cell text-xs">{f.assigned_name || '—'}</td>
                      <td className="td-cell"><Badge value={f.priority} /></td>
                      <td className="td-cell"><Badge value={f.status} /></td>
                      <td className="td-cell text-xs text-slate-600 max-w-xs truncate">{f.notes || '—'}</td>
                      <td className="td-cell text-right">
                        {f.status === 'Pending' && (
                          <button
                            type="button"
                            onClick={() => markCompleted(f)}
                            className="inline-flex items-center gap-1 rounded-lg border border-green-200 bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700 hover:bg-green-100"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Done
                          </button>
                        )}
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
                {dayItems.map((f) => (
                  <div key={f.id} className="rounded-xl border border-slate-200/80 p-3 bg-slate-50/50 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-accent">{String(f.follow_up_time).slice(0, 5)}</span>
                      <Badge value={f.priority} />
                    </div>
                    <p className="text-sm font-medium text-slate-900">{f.contact_name || 'Contact'}</p>
                    {f.notes && <p className="text-xs text-slate-600">{f.notes}</p>}
                  </div>
                ))}
              </div>
            ))
          )}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Schedule Follow-up">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="crm-label">Lead / Enquiry</label>
            <select value={form.lead_id} onChange={(e) => setForm({ ...form, lead_id: e.target.value })} className="crm-input">
              <option value="">Select lead...</option>
              {leads.map((l) => (
                <option key={l.id} value={l.id}>{l.student_name} ({l.phone})</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="crm-label">Date *</label>
              <input type="date" required value={form.follow_up_date} onChange={(e) => setForm({ ...form, follow_up_date: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">Time *</label>
              <input type="time" required value={form.follow_up_time} onChange={(e) => setForm({ ...form, follow_up_time: e.target.value })} className="crm-input" />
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
            {isAdmin && (
              <div>
                <label className="crm-label">Assigned Telecaller</label>
                <select value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })} className="crm-input">
                  <option value="">Me</option>
                  {telecallers.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div>
            <label className="crm-label">Notes</label>
            <textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="crm-input" placeholder="Callback agenda..." />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving...' : 'Schedule'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
