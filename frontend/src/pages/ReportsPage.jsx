import { useEffect, useState } from 'react';
import { Download, BarChart3, Users, IndianRupee, PhoneCall } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import api, { getApiError } from '../services/api';
import { useToast } from '../context/ToastContext';
import { PageHeader, StatCard } from '../components/UI';
import { formatCurrency } from '../utils/format';

export default function ReportsPage() {
  const { showToast } = useToast();
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 90);
    return d.toISOString().slice(0, 10);
  });
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  async function loadReports() {
    setLoading(true);
    try {
      const res = await api.get('/reports', { params: { from, to } });
      setData(res.data.data);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReports();
  }, [from, to]);

  async function handleExport(type) {
    try {
      const res = await api.get('/reports/export/csv', { params: { type, from, to }, responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `educall-report-${type}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  }

  const s = data?.summary || {};

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Real-time SQL reporting across enquiries, calls, registrations and revenue."
        actions={
          <>
            <button type="button" onClick={() => handleExport('courses')} className="btn-secondary text-xs">
              <Download className="w-3.5 h-3.5" /> Courses CSV
            </button>
            <button type="button" onClick={() => handleExport('telecallers')} className="btn-secondary text-xs">
              <Download className="w-3.5 h-3.5" /> Telecallers CSV
            </button>
          </>
        }
      />

      <div className="crm-card p-4 flex flex-wrap items-center gap-3">
        <div>
          <label className="crm-label">From</label>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="crm-input" />
        </div>
        <div>
          <label className="crm-label">To</label>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="crm-input" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Enquiries" value={loading ? '—' : s.totalEnquiries} icon={Users} tone="accent" />
        <StatCard label="Calls Logged" value={loading ? '—' : s.totalCalls} icon={PhoneCall} />
        <StatCard label="Conversion Rate" value={loading ? '—' : `${s.conversionRate}%`} hint={`${s.convertedLeads || 0} converted`} icon={BarChart3} tone="success" />
        <StatCard label="Revenue Collected" value={loading ? '—' : formatCurrency(s.totalRevenue)} icon={IndianRupee} tone="success" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="crm-card p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">Lead Sources</h3>
          <div className="h-64">
            {data?.leadSources?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.leadSources}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="source" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Leads" fill="#4F46E5" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="registered" name="Registered" fill="#16A34A" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">No source data in range</div>
            )}
          </div>
        </div>

        <div className="crm-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">Course-wise Registrations</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="th-cell">Course</th>
                  <th className="th-cell">Regs</th>
                  <th className="th-cell text-right">Collected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.courseRegistrations || []).map((c) => (
                  <tr key={c.code}>
                    <td className="td-cell text-xs font-medium text-slate-900">{c.course}</td>
                    <td className="td-cell text-xs">{c.registrations}</td>
                    <td className="td-cell text-xs text-right font-medium text-green-700">{formatCurrency(c.collected_revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="crm-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">Telecaller Performance</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-100">
              <tr>
                <th className="th-cell">Name</th>
                <th className="th-cell">Role</th>
                <th className="th-cell">Leads Assigned</th>
                <th className="th-cell">Calls Logged</th>
                <th className="th-cell">Follow-ups Done</th>
                <th className="th-cell">Registrations</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.telecallerPerformance || []).map((t) => (
                <tr key={t.id}>
                  <td className="td-cell font-medium text-slate-900">{t.name}</td>
                  <td className="td-cell text-xs capitalize">{t.role}</td>
                  <td className="td-cell">{t.leads_assigned}</td>
                  <td className="td-cell">{t.calls_logged}</td>
                  <td className="td-cell">{t.followups_completed}</td>
                  <td className="td-cell font-semibold text-green-700">{t.registrations}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
