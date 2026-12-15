import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, Printer, CheckCircle2, Link2, ExternalLink } from 'lucide-react';
import api, { getApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Badge, EmptyState, Modal, PageHeader, SkeletonRows } from '../components/UI';
import { formatCurrency, formatDate } from '../utils/format';

export default function RegistrationsPage() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [regs, setRegs] = useState([]);
  const [courses, setCourses] = useState([]);
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(searchParams.get('new') === '1');
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState(null);

  const [form, setForm] = useState({
    lead_id: '',
    course_id: '',
    batch: '',
    registration_date: new Date().toISOString().slice(0, 10),
    discount: 0,
    initial_payment: 0,
    payment_method: 'UPI',
    payment_reference: '',
    status: 'Submitted',
    notes: '',
    student: {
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
    },
  });

  async function load() {
    setLoading(true);
    try {
      const [rRes, cRes, lRes] = await Promise.all([
        api.get('/registrations', { params: { search: search || undefined, status: statusFilter || undefined } }),
        api.get('/courses', { params: { status: 'active' } }),
        api.get('/leads', { params: { limit: 100 } }),
      ]);
      setRegs(rRes.data.data || []);
      setCourses(cRes.data.data || []);
      setLeads(lRes.data.data || []);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [search, statusFilter]);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setModalOpen(true);
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  function handleSelectLead(leadId) {
    const lead = leads.find((l) => String(l.id) === String(leadId));
    setForm((prev) => ({
      ...prev,
      lead_id: leadId,
      course_id: lead?.course_id || prev.course_id,
      student: {
        ...prev.student,
        full_name: lead?.student_name || prev.student.full_name,
        phone: lead?.phone || prev.student.phone,
        email: lead?.email || prev.student.email,
        city: lead?.city || prev.student.city,
      },
    }));
  }

  const selectedCourse = courses.find((c) => String(c.id) === String(form.course_id));
  const courseFee = Number(selectedCourse?.fee || 0);
  const netFee = Math.max(courseFee - Number(form.discount || 0), 0);
  const balance = Math.max(netFee - Number(form.initial_payment || 0), 0);

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/registrations', {
        lead_id: form.lead_id ? Number(form.lead_id) : null,
        course_id: Number(form.course_id),
        batch: form.batch || null,
        registration_date: form.registration_date,
        course_fee: courseFee,
        discount: Number(form.discount || 0),
        initial_payment: Number(form.initial_payment || 0),
        payment_method: form.payment_method,
        payment_reference: form.payment_reference || null,
        status: form.status,
        notes: form.notes || null,
        student: {
          ...form.student,
          year_of_passing: form.student.year_of_passing ? Number(form.student.year_of_passing) : null,
        },
      });
      showToast('Student registration saved successfully');
      setModalOpen(false);
      load();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusUpdate(reg, nextStatus) {
    try {
      await api.put(`/registrations/${reg.id}`, { status: nextStatus });
      showToast(`Registration marked ${nextStatus}`);
      setDetail(null);
      load();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  }

  async function openDetail(id) {
    try {
      const res = await api.get(`/registrations/${id}`);
      setDetail(res.data.data);
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Student Registrations"
        subtitle="Complete enrollment workflow with fee calculation, receipts and direct online self-registration."
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                const url = `${window.location.origin}/register`;
                navigator.clipboard?.writeText(url);
                showToast('Public registration link copied!');
              }}
              className="btn-secondary text-xs"
            >
              <Link2 className="w-3.5 h-3.5" /> Copy Student Form Link
            </button>
            <a href="/register" target="_blank" rel="noreferrer" className="btn-secondary text-xs">
              <ExternalLink className="w-3.5 h-3.5" /> Open Form
            </a>
            <button type="button" onClick={() => setModalOpen(true)} className="btn-primary">
              <Plus className="w-4 h-4" /> New Registration
            </button>
          </>
        }
      />

      <div className="crm-card p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by reg number, student, phone or course..."
            className="crm-input pl-9"
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="crm-input sm:w-48">
          <option value="">All Statuses</option>
          <option value="Draft">Draft</option>
          <option value="Submitted">Submitted</option>
          <option value="Verified">Verified</option>
          <option value="Approved">Approved</option>
          <option value="Rejected">Rejected</option>
        </select>
      </div>

      <div className="crm-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50/80 border-b border-slate-200">
              <tr>
                <th className="th-cell">Reg No.</th>
                <th className="th-cell">Student</th>
                <th className="th-cell">Course</th>
                <th className="th-cell">Net Fee</th>
                <th className="th-cell">Paid / Balance</th>
                <th className="th-cell">Payment</th>
                <th className="th-cell">Status</th>
                <th className="th-cell text-right">Date</th>
              </tr>
            </thead>
            {loading ? (
              <SkeletonRows rows={5} cols={8} />
            ) : regs.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={8}>
                    <EmptyState title="No registrations yet" description="Convert interested leads into confirmed student registrations." />
                  </td>
                </tr>
              </tbody>
            ) : (
              <tbody className="divide-y divide-slate-100">
                {regs.map((r) => (
                  <tr key={r.id} onClick={() => openDetail(r.id)} className="hover:bg-slate-50/70 cursor-pointer">
                    <td className="td-cell font-mono text-xs text-accent font-medium">{r.registration_number}</td>
                    <td className="td-cell">
                      <p className="font-medium text-slate-900">{r.student_name}</p>
                      <p className="text-[11px] text-slate-500">{r.phone}</p>
                    </td>
                    <td className="td-cell text-xs">{r.course_name}</td>
                    <td className="td-cell font-medium">{formatCurrency(r.net_fee)}</td>
                    <td className="td-cell text-xs">
                      <span className="text-green-700 font-medium">{formatCurrency(r.amount_paid)}</span>
                      <span className="text-slate-400"> / </span>
                      <span className="text-red-600">{formatCurrency(r.remaining_amount)}</span>
                    </td>
                    <td className="td-cell"><Badge value={r.payment_status} /></td>
                    <td className="td-cell"><Badge value={r.status} /></td>
                    <td className="td-cell text-right text-xs text-slate-500 whitespace-nowrap">{formatDate(r.registration_date)}</td>
                  </tr>
                ))}
              </tbody>
            )}
          </table>
        </div>
      </div>

      {/* Create Registration Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Student Registration Form" size="xl">
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-100">
            <div>
              <label className="crm-label">Convert from Lead (Optional)</label>
              <select value={form.lead_id} onChange={(e) => handleSelectLead(e.target.value)} className="crm-input">
                <option value="">Select lead to autofill...</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>{l.student_name} — {l.phone}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="crm-label">Registration Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="crm-input">
                <option value="Draft">Save as Draft</option>
                <option value="Submitted">Submit Registration</option>
                {isAdmin && <option value="Approved">Approve Immediately</option>}
              </select>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">A. Personal Details</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="crm-label">Full Name *</label>
                <input required value={form.student.full_name} onChange={(e) => setForm({ ...form, student: { ...form.student, full_name: e.target.value } })} className="crm-input" />
              </div>
              <div>
                <label className="crm-label">Phone Number *</label>
                <input required value={form.student.phone} onChange={(e) => setForm({ ...form, student: { ...form.student, phone: e.target.value } })} className="crm-input" />
              </div>
              <div>
                <label className="crm-label">Email</label>
                <input type="email" value={form.student.email} onChange={(e) => setForm({ ...form, student: { ...form.student, email: e.target.value } })} className="crm-input" />
              </div>
              <div>
                <label className="crm-label">Date of Birth</label>
                <input type="date" value={form.student.dob} onChange={(e) => setForm({ ...form, student: { ...form.student, dob: e.target.value } })} className="crm-input" />
              </div>
              <div>
                <label className="crm-label">Gender</label>
                <select value={form.student.gender} onChange={(e) => setForm({ ...form, student: { ...form.student, gender: e.target.value } })} className="crm-input">
                  <option value="">Select...</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="crm-label">City</label>
                <input value={form.student.city} onChange={(e) => setForm({ ...form, student: { ...form.student, city: e.target.value } })} className="crm-input" />
              </div>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">B. Educational Details</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="crm-label">Qualification</label>
                <input value={form.student.qualification} onChange={(e) => setForm({ ...form, student: { ...form.student, qualification: e.target.value } })} className="crm-input" />
              </div>
              <div>
                <label className="crm-label">Institution Name</label>
                <input value={form.student.institution_name} onChange={(e) => setForm({ ...form, student: { ...form.student, institution_name: e.target.value } })} className="crm-input" />
              </div>
              <div>
                <label className="crm-label">Year of Passing</label>
                <input type="number" value={form.student.year_of_passing} onChange={(e) => setForm({ ...form, student: { ...form.student, year_of_passing: e.target.value } })} className="crm-input" />
              </div>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">C. Course & Payment Details</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="crm-label">Course *</label>
                <select required value={form.course_id} onChange={(e) => setForm({ ...form, course_id: e.target.value })} className="crm-input">
                  <option value="">Select course...</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} — {formatCurrency(c.fee)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="crm-label">Batch</label>
                <input value={form.batch} onChange={(e) => setForm({ ...form, batch: e.target.value })} placeholder="e.g. Weekend Cohort" className="crm-input" />
              </div>
              <div>
                <label className="crm-label">Registration Date</label>
                <input type="date" value={form.registration_date} onChange={(e) => setForm({ ...form, registration_date: e.target.value })} className="crm-input" />
              </div>
              <div>
                <label className="crm-label">Discount (INR)</label>
                <input type="number" min="0" value={form.discount} onChange={(e) => setForm({ ...form, discount: e.target.value })} className="crm-input" />
              </div>
              <div>
                <label className="crm-label">Initial Amount Paid (INR)</label>
                <input type="number" min="0" max={netFee} value={form.initial_payment} onChange={(e) => setForm({ ...form, initial_payment: e.target.value })} className="crm-input" />
              </div>
              <div>
                <label className="crm-label">Payment Method</label>
                <select value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value })} className="crm-input">
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Card">Card</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="crm-label">Payment Reference</label>
                <input value={form.payment_reference} onChange={(e) => setForm({ ...form, payment_reference: e.target.value })} className="crm-input" placeholder="UTR / receipt ref" />
              </div>
            </div>

            <div className="mt-3 rounded-xl bg-accent-soft border border-accent/15 px-4 py-3 flex flex-wrap gap-6 text-xs">
              <span>Course Fee: <strong>{formatCurrency(courseFee)}</strong></span>
              <span>Net Fee: <strong>{formatCurrency(netFee)}</strong></span>
              <span>Remaining Balance: <strong className="text-red-600">{formatCurrency(balance)}</strong></span>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Submitting...' : 'Save Registration'}</button>
          </div>
        </form>
      </Modal>

      {/* Printable Detail Modal */}
      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={detail ? `Registration ${detail.registration_number}` : ''} size="lg">
        {detail && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-xl">
              <div><p className="text-slate-400">Student</p><p className="font-semibold text-slate-900">{detail.student_name}</p></div>
              <div><p className="text-slate-400">Phone</p><p className="font-medium">{detail.phone}</p></div>
              <div><p className="text-slate-400">Course</p><p className="font-medium">{detail.course_name}</p></div>
              <div><p className="text-slate-400">Net Fee</p><p className="font-semibold">{formatCurrency(detail.net_fee)}</p></div>
              <div><p className="text-slate-400">Paid</p><p className="font-semibold text-green-700">{formatCurrency(detail.amount_paid)}</p></div>
              <div><p className="text-slate-400">Remaining</p><p className="font-semibold text-red-600">{formatCurrency(detail.remaining_amount)}</p></div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <Badge value={detail.status} />
                <Badge value={detail.payment_status} />
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => window.print()} className="btn-secondary py-1.5 text-xs">
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
                {isAdmin && detail.status !== 'Approved' && (
                  <button type="button" onClick={() => handleStatusUpdate(detail, 'Approved')} className="btn-primary py-1.5 text-xs">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
