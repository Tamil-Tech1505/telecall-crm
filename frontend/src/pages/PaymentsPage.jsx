import { useEffect, useState } from 'react';
import { Plus, Search, Receipt } from 'lucide-react';
import api, { getApiError } from '../services/api';
import { useToast } from '../context/ToastContext';
import { Badge, EmptyState, Modal, PageHeader, SkeletonRows, StatCard } from '../components/UI';
import { formatCurrency, formatDate } from '../utils/format';

export default function PaymentsPage() {
  const { showToast } = useToast();
  const [payments, setPayments] = useState([]);
  const [regs, setRegs] = useState([]);
  const [meta, setMeta] = useState({ totalCollected: 0, paymentCount: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [method, setMethod] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    registration_id: '',
    amount: '',
    payment_type: 'course_fee',
    payment_method: 'UPI',
    reference_number: '',
    payment_date: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  async function load() {
    setLoading(true);
    try {
      const [pRes, rRes] = await Promise.all([
        api.get('/payments', { params: { search: search || undefined, method: method || undefined } }),
        api.get('/registrations'),
      ]);
      setPayments(pRes.data.data || []);
      setMeta(pRes.data.meta || { totalCollected: 0, paymentCount: 0 });
      setRegs((rRes.data.data || []).filter((r) => Number(r.remaining_amount) > 0));
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [search, method]);

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/payments', {
        ...form,
        registration_id: Number(form.registration_id),
        amount: Number(form.amount),
      });
      showToast('Payment recorded and balance updated');
      setModalOpen(false);
      setForm({
        registration_id: '',
        amount: '',
        payment_type: 'course_fee',
        payment_method: 'UPI',
        reference_number: '',
        payment_date: new Date().toISOString().slice(0, 10),
        notes: '',
      });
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
        title="Payments & Receipts"
        subtitle="Record offline/manual payments with transactional balance updates. Online gateways require configuration."
        actions={
          <button type="button" onClick={() => setModalOpen(true)} className="btn-primary">
            <Plus className="w-4 h-4" /> Record Payment
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard label="Total Collected" value={formatCurrency(meta.totalCollected)} icon={Receipt} tone="success" />
        <StatCard label="Total Receipts" value={meta.paymentCount} icon={Receipt} />
        <StatCard label="Pending Registrations" value={regs.length} hint="With remaining fee balance" icon={Receipt} tone="warning" />
      </div>

      <div className="crm-card p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search receipt, ref, student, reg no..." className="crm-input pl-9" />
        </div>
        <select value={method} onChange={(e) => setMethod(e.target.value)} className="crm-input sm:w-44">
          <option value="">All Methods</option>
          <option value="UPI">UPI</option>
          <option value="Cash">Cash</option>
          <option value="Bank Transfer">Bank Transfer</option>
          <option value="Card">Card</option>
          <option value="Other">Other</option>
        </select>
      </div>

      <div className="crm-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50/80 border-b border-slate-200">
              <tr>
                <th className="th-cell">Receipt No.</th>
                <th className="th-cell">Student</th>
                <th className="th-cell">Registration</th>
                <th className="th-cell">Method</th>
                <th className="th-cell">Reference</th>
                <th className="th-cell">Amount</th>
                <th className="th-cell">Reg Status</th>
                <th className="th-cell text-right">Date</th>
              </tr>
            </thead>
            {loading ? (
              <SkeletonRows rows={5} cols={8} />
            ) : payments.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={8}><EmptyState title="No payments recorded yet" description="Record registration fees or partial installments here." /></td>
                </tr>
              </tbody>
            ) : (
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="td-cell font-mono text-xs text-accent font-medium">{p.receipt_number}</td>
                    <td className="td-cell font-medium text-slate-900">{p.student_name}</td>
                    <td className="td-cell text-xs">{p.registration_number} · {p.course_name}</td>
                    <td className="td-cell text-xs">{p.payment_method}</td>
                    <td className="td-cell text-xs font-mono text-slate-500">{p.reference_number || '—'}</td>
                    <td className="td-cell font-semibold text-green-700">{formatCurrency(p.amount)}</td>
                    <td className="td-cell"><Badge value={p.payment_status} /></td>
                    <td className="td-cell text-right text-xs text-slate-500 whitespace-nowrap">{formatDate(p.payment_date)}</td>
                  </tr>
                ))}
              </tbody>
            )}
          </table>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Record Student Payment">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="crm-label">Registration *</label>
            <select required value={form.registration_id} onChange={(e) => setForm({ ...form, registration_id: e.target.value })} className="crm-input">
              <option value="">Select registration with balance due...</option>
              {regs.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.registration_number} — {r.student_name} (Due: {formatCurrency(r.remaining_amount)})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="crm-label">Amount (INR) *</label>
              <input type="number" min="1" step="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">Payment Date *</label>
              <input type="date" required value={form.payment_date} onChange={(e) => setForm({ ...form, payment_date: e.target.value })} className="crm-input" />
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
              <label className="crm-label">Payment Type</label>
              <select value={form.payment_type} onChange={(e) => setForm({ ...form, payment_type: e.target.value })} className="crm-input">
                <option value="course_fee">Course Fee</option>
                <option value="partial_payment">Partial Payment</option>
                <option value="registration_fee">Registration Fee</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
          <div>
            <label className="crm-label">Reference Number</label>
            <input value={form.reference_number} onChange={(e) => setForm({ ...form, reference_number: e.target.value })} className="crm-input" placeholder="UTR / Transaction ID / Receipt ref" />
          </div>
          <div>
            <label className="crm-label">Notes</label>
            <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="crm-input" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Recording...' : 'Record Payment'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
