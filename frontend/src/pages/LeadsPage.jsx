import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Download,
  Edit2,
  Trash2,
  Eye,
  Phone,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import api, { getApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Badge, ConfirmDialog, EmptyState, Modal, PageHeader, SkeletonRows } from '../components/UI';
import { formatDate, formatDateTime, formatDuration } from '../utils/format';

const SOURCES = ['Website', 'WhatsApp', 'Facebook', 'Instagram', 'Google Ads', 'Walk-in', 'Referral', 'Other'];
const STATUSES = ['New', 'Contacted', 'Interested', 'Not Interested', 'Follow-up', 'Registered', 'Lost'];
const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];

const emptyForm = {
  student_name: '',
  phone: '',
  email: '',
  city: '',
  course_id: '',
  source: 'Website',
  status: 'New',
  priority: 'Medium',
  assigned_to: '',
  enquiry_date: new Date().toISOString().slice(0, 10),
  notes: '',
  link_existing_student: false,
};

export default function LeadsPage() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [leads, setLeads] = useState([]);
  const [meta, setMeta] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState([]);
  const [telecallers, setTelecallers] = useState([]);

  const [filters, setFilters] = useState({
    search: searchParams.get('search') || '',
    course_id: '',
    source: '',
    status: '',
    assigned_to: '',
    page: 1,
  });

  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkAssignee, setBulkAssignee] = useState('');

  const [formOpen, setFormOpen] = useState(searchParams.get('new') === '1');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [dupInfo, setDupInfo] = useState(null);

  const [detailLead, setDetailLead] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadRefs = useCallback(async () => {
    try {
      const [cRes, tRes] = await Promise.all([api.get('/courses'), api.get('/users/telecallers')]);
      setCourses(cRes.data.data || []);
      setTelecallers(tRes.data.data || []);
    } catch {
      // ignore
    }
  }, []);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    try {
      const params = { ...filters, limit: 15 };
      Object.keys(params).forEach((k) => {
        if (params[k] === '' || params[k] === null) delete params[k];
      });
      const res = await api.get('/leads', { params });
      setLeads(res.data.data || []);
      setMeta(res.data.meta || { page: 1, total: 0, totalPages: 1 });
    } catch (err) {
      showToast(getApiError(err, 'Failed to load leads'), 'error');
    } finally {
      setLoading(false);
    }
  }, [filters, showToast]);

  useEffect(() => {
    loadRefs();
  }, [loadRefs]);

  useEffect(() => {
    loadLeads();
  }, [loadLeads]);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setFormOpen(true);
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setDupInfo(null);
    setFormOpen(true);
  }

  function openEdit(lead) {
    setEditing(lead);
    setForm({
      student_name: lead.student_name || '',
      phone: lead.phone || '',
      email: lead.email || '',
      city: lead.city || '',
      course_id: lead.course_id || '',
      source: lead.source || 'Website',
      status: lead.status || 'New',
      priority: lead.priority || 'Medium',
      assigned_to: lead.assigned_to || '',
      enquiry_date: lead.enquiry_date ? String(lead.enquiry_date).slice(0, 10) : new Date().toISOString().slice(0, 10),
      notes: lead.notes || '',
      link_existing_student: false,
    });
    setDupInfo(null);
    setFormOpen(true);
  }

  async function checkDuplicate() {
    if (!form.phone || form.phone.length < 7) return;
    try {
      const res = await api.get('/leads/check-duplicate', { params: { phone: form.phone } });
      if (res.data.data?.student || res.data.data?.leads?.length) {
        setDupInfo(res.data.data);
      } else {
        setDupInfo(null);
      }
    } catch {
      // ignore
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        course_id: form.course_id ? Number(form.course_id) : null,
        assigned_to: form.assigned_to ? Number(form.assigned_to) : null,
      };
      if (editing) {
        await api.put(`/leads/${editing.id}`, payload);
        showToast('Lead updated successfully');
      } else {
        await api.post('/leads', payload);
        showToast('Lead created successfully');
      }
      setFormOpen(false);
      loadLeads();
    } catch (err) {
      if (err?.response?.status === 409 && err?.response?.data?.errors?.[0]?.code === 'DUPLICATE_PHONE') {
        const st = err.response.data.errors[0].student;
        setDupInfo({ student: st, leads: [] });
        showToast('Existing student found for this phone number. Check the link option to continue.', 'info');
      } else {
        showToast(getApiError(err), 'error');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await api.delete(`/leads/${deleteTarget.id}`);
      showToast('Lead deleted');
      setDeleteTarget(null);
      loadLeads();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  }

  async function openDetail(id) {
    setDetailLoading(true);
    setAiResult(null);
    try {
      const res = await api.get(`/leads/${id}`);
      setDetailLead(res.data.data);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleAiAnalyze(leadId) {
    setAiLoading(true);
    try {
      const res = await api.post('/ai/lead-analysis', { lead_id: leadId });
      setAiResult(res.data.data);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setAiLoading(false);
    }
  }

  async function handleBulkAssign() {
    if (!selectedIds.length || !bulkAssignee) return;
    try {
      await api.post('/leads/bulk-assign', {
        lead_ids: selectedIds,
        assigned_to: Number(bulkAssignee),
      });
      showToast(`Assigned ${selectedIds.length} lead(s)`);
      setSelectedIds([]);
      setBulkAssignee('');
      loadLeads();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  }

  async function handleExportCsv() {
    try {
      const params = { ...filters };
      Object.keys(params).forEach((k) => {
        if (!params[k]) delete params[k];
      });
      const res = await api.get('/leads/export/csv', { params, responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'educall-leads.csv';
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      showToast(getApiError(err, 'Export failed'), 'error');
    }
  }

  function toggleSelect(id) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Lead Management"
        subtitle={`${meta.total} total enquiry record(s)`}
        actions={
          <>
            <button type="button" onClick={handleExportCsv} className="btn-secondary">
              <Download className="w-4 h-4" /> Export CSV
            </button>
            <button type="button" onClick={openCreate} className="btn-primary">
              <Plus className="w-4 h-4" /> New Lead
            </button>
          </>
        }
      />

      {/* Filter Bar */}
      <div className="crm-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value, page: 1 })}
            placeholder="Search name, phone, email, ID..."
            className="crm-input pl-9"
          />
        </div>
        <select
          value={filters.course_id}
          onChange={(e) => setFilters({ ...filters, course_id: e.target.value, page: 1 })}
          className="crm-input"
        >
          <option value="">All Courses</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={filters.source}
          onChange={(e) => setFilters({ ...filters, source: e.target.value, page: 1 })}
          className="crm-input"
        >
          <option value="">All Sources</option>
          {SOURCES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={filters.status}
          onChange={(e) => setFilters({ ...filters, status: e.target.value, page: 1 })}
          className="crm-input"
        >
          <option value="">All Statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        {isAdmin && (
          <select
            value={filters.assigned_to}
            onChange={(e) => setFilters({ ...filters, assigned_to: e.target.value, page: 1 })}
            className="crm-input"
          >
            <option value="">All Telecallers</option>
            <option value="unassigned">Unassigned</option>
            {telecallers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Bulk Assign Toolbar */}
      {isAdmin && selectedIds.length > 0 && (
        <div className="crm-card px-4 py-3 bg-accent-soft border-accent/20 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-medium text-accent">{selectedIds.length} lead(s) selected</span>
          <div className="flex items-center gap-2">
            <select
              value={bulkAssignee}
              onChange={(e) => setBulkAssignee(e.target.value)}
              className="crm-input py-1.5 w-48 text-xs"
            >
              <option value="">Select telecaller...</option>
              {telecallers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <button type="button" onClick={handleBulkAssign} disabled={!bulkAssignee} className="btn-primary py-1.5 text-xs">
              <UserCheck className="w-3.5 h-3.5" /> Assign Selected
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="crm-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50/80 border-b border-slate-200">
              <tr>
                {isAdmin && (
                  <th className="th-cell w-10">
                    <input
                      type="checkbox"
                      checked={leads.length > 0 && selectedIds.length === leads.length}
                      onChange={(e) => setSelectedIds(e.target.checked ? leads.map((l) => l.id) : [])}
                    />
                  </th>
                )}
                <th className="th-cell">Lead</th>
                <th className="th-cell">Contact</th>
                <th className="th-cell">Course</th>
                <th className="th-cell">Source</th>
                <th className="th-cell">Status</th>
                <th className="th-cell">Priority</th>
                <th className="th-cell">Assigned</th>
                <th className="th-cell">Date</th>
                <th className="th-cell text-right">Actions</th>
              </tr>
            </thead>
            {loading ? (
              <SkeletonRows rows={6} cols={isAdmin ? 10 : 9} />
            ) : leads.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={isAdmin ? 10 : 9}>
                    <EmptyState
                      title="No leads found"
                      description="Create your first student enquiry or adjust the search filters."
                      action={
                        <button type="button" onClick={openCreate} className="btn-primary text-xs">
                          <Plus className="w-3.5 h-3.5" /> Add Lead
                        </button>
                      }
                    />
                  </td>
                </tr>
              </tbody>
            ) : (
              <tbody className="divide-y divide-slate-100">
                {leads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-slate-50/70 transition">
                    {isAdmin && (
                      <td className="td-cell">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(lead.id)}
                          onChange={() => toggleSelect(lead.id)}
                        />
                      </td>
                    )}
                    <td className="td-cell">
                      <p className="font-medium text-slate-900">{lead.student_name}</p>
                      <p className="text-[11px] text-slate-400">{lead.lead_code}</p>
                    </td>
                    <td className="td-cell">
                      <p className="text-slate-700">{lead.phone}</p>
                      {lead.email && <p className="text-[11px] text-slate-400 truncate max-w-[180px]">{lead.email}</p>}
                    </td>
                    <td className="td-cell">{lead.course_name || '—'}</td>
                    <td className="td-cell text-xs text-slate-600">{lead.source}</td>
                    <td className="td-cell">
                      <Badge value={lead.status} />
                    </td>
                    <td className="td-cell">
                      <Badge value={lead.priority} />
                    </td>
                    <td className="td-cell text-xs">{lead.assigned_name || <span className="text-slate-400">Unassigned</span>}</td>
                    <td className="td-cell text-xs text-slate-500 whitespace-nowrap">{formatDate(lead.enquiry_date)}</td>
                    <td className="td-cell text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openDetail(lead.id)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          title="View details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(lead)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-accent"
                          title="Edit lead"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(lead)}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"
                            title="Delete lead"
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

        {/* Pagination */}
        {meta.totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span>
              Page {meta.page} of {meta.totalPages} ({meta.total} total)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={filters.page <= 1}
                onClick={() => setFilters({ ...filters, page: filters.page - 1 })}
                className="btn-secondary py-1 px-3 text-xs"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={filters.page >= meta.totalPages}
                onClick={() => setFilters({ ...filters, page: filters.page + 1 })}
                className="btn-secondary py-1 px-3 text-xs"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Lead — ${editing.lead_code}` : 'New Student Enquiry'}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="crm-label">Student Name *</label>
              <input
                required
                value={form.student_name}
                onChange={(e) => setForm({ ...form, student_name: e.target.value })}
                className="crm-input"
              />
            </div>
            <div>
              <label className="crm-label">Phone Number *</label>
              <input
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                onBlur={checkDuplicate}
                className="crm-input"
                placeholder="+91..."
              />
            </div>
            <div>
              <label className="crm-label">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="crm-input"
              />
            </div>
            <div>
              <label className="crm-label">City</label>
              <input
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="crm-input"
              />
            </div>
            <div>
              <label className="crm-label">Interested Course</label>
              <select
                value={form.course_id}
                onChange={(e) => setForm({ ...form, course_id: e.target.value })}
                className="crm-input"
              >
                <option value="">Select course...</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="crm-label">Enquiry Date</label>
              <input
                type="date"
                value={form.enquiry_date}
                onChange={(e) => setForm({ ...form, enquiry_date: e.target.value })}
                className="crm-input"
              />
            </div>
            <div>
              <label className="crm-label">Source</label>
              <select
                value={form.source}
                onChange={(e) => setForm({ ...form, source: e.target.value })}
                className="crm-input"
              >
                {SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="crm-label">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="crm-input"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="crm-label">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="crm-input"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            {isAdmin && (
              <div>
                <label className="crm-label">Assigned Telecaller</label>
                <select
                  value={form.assigned_to}
                  onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}
                  className="crm-input"
                >
                  <option value="">Unassigned</option>
                  {telecallers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {dupInfo?.student && !editing && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 space-y-2">
              <p className="font-medium">
                Existing student detected: {dupInfo.student.full_name} ({dupInfo.student.phone})
              </p>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.link_existing_student}
                  onChange={(e) => setForm({ ...form, link_existing_student: e.target.checked })}
                />
                <span>Link this new enquiry to the existing student record</span>
              </label>
            </div>
          )}

          <div>
            <label className="crm-label">Notes</label>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="crm-input"
              placeholder="Enquiry notes, preferred batch timings, objections..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Lead'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Detail Drawer Modal */}
      <Modal
        open={Boolean(detailLead) || detailLoading}
        onClose={() => setDetailLead(null)}
        title={detailLead ? `${detailLead.student_name} (${detailLead.lead_code})` : 'Loading lead...'}
        size="lg"
      >
        {detailLoading || !detailLead ? (
          <div className="py-10 text-center text-xs text-slate-500">Loading timeline...</div>
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 p-4 rounded-xl border border-slate-100">
              <div>
                <p className="text-slate-400">Phone</p>
                <p className="font-medium text-slate-800 mt-0.5">{detailLead.phone}</p>
              </div>
              <div>
                <p className="text-slate-400">Course</p>
                <p className="font-medium text-slate-800 mt-0.5">{detailLead.course_name || '—'}</p>
              </div>
              <div>
                <p className="text-slate-400">Status</p>
                <div className="mt-1"><Badge value={detailLead.status} /></div>
              </div>
              <div>
                <p className="text-slate-400">Assigned</p>
                <p className="font-medium text-slate-800 mt-0.5">{detailLead.assigned_name || 'Unassigned'}</p>
              </div>
            </div>

            {detailLead.notes && (
              <div>
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Notes</h4>
                <p className="text-sm text-slate-700">{detailLead.notes}</p>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              <span className="text-xs font-semibold text-slate-600">AI Lead Qualification</span>
              <button
                type="button"
                onClick={() => handleAiAnalyze(detailLead.id)}
                disabled={aiLoading}
                className="btn-secondary py-1.5 text-xs"
              >
                <Sparkles className="w-3.5 h-3.5 text-accent" />
                {aiLoading ? 'Analyzing...' : 'Analyze with Gemini AI'}
              </button>
            </div>

            {aiResult && (
              <div className="rounded-xl bg-accent-soft border border-accent/20 p-4 text-xs space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-accent">Suggested Priority: {aiResult.suggested_priority}</span>
                  <span>· Interest: {aiResult.interest_level}</span>
                </div>
                <p className="text-slate-700">{aiResult.reasoning}</p>
                <p className="text-slate-800 font-medium">Next action: {aiResult.recommended_next_action}</p>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div>
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Call History</h4>
                <div className="space-y-2">
                  {detailLead.calls?.length ? (
                    detailLead.calls.map((c) => (
                      <div key={c.id} className="rounded-lg border border-slate-200 p-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-medium flex items-center gap-1 capitalize">
                            <Phone className="w-3 h-3 text-slate-400" /> {c.direction} · {c.status}
                          </span>
                          <span className="text-slate-400">{formatDuration(c.duration_seconds)}</span>
                        </div>
                        {c.notes && <p className="text-slate-600 mt-1">{c.notes}</p>}
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400">No calls logged yet.</p>
                  )}
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Activity Timeline</h4>
                <div className="space-y-2">
                  {detailLead.activities?.length ? (
                    detailLead.activities.map((a) => (
                      <div key={a.id} className="text-xs border-l-2 border-slate-200 pl-3 py-0.5">
                        <p className="text-slate-700">{a.description}</p>
                        <p className="text-[11px] text-slate-400">{formatDateTime(a.created_at)}</p>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400">No activity recorded.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Lead"
        message={`Are you sure you want to delete "${deleteTarget?.student_name}" (${deleteTarget?.lead_code})? This action cannot be undone.`}
      />
    </div>
  );
}
