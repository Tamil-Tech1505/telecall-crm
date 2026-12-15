import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  UserPlus,
  GraduationCap,
  ClipboardCheck,
  PhoneIncoming,
  PhoneOutgoing,
  CalendarClock,
  TrendingUp,
  AlertCircle,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import api, { getApiError } from '../services/api';
import { Badge, PageHeader, StatCard } from '../components/UI';
import { formatCurrency, formatDate, formatDateTime } from '../utils/format';

const FUNNEL_COLORS = ['#4F46E5', '#6366F1', '#818CF8', '#16A34A', '#F59E0B', '#DC2626', '#94A3B8'];

export default function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadDashboard() {
    setLoading(true);
    setError('');
    try {
      const [statsRes, actRes] = await Promise.all([
        api.get('/dashboard/stats'),
        api.get('/dashboard/activity', { params: { limit: 8 } }),
      ]);
      setStats(statsRes.data.data);
      setActivities(actRes.data.data || []);
    } catch (err) {
      setError(getApiError(err, 'Failed to load dashboard metrics.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 bg-slate-200/70 rounded-lg animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="crm-card p-5 h-28 animate-pulse bg-white" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="crm-card h-72 animate-pulse" />
          <div className="crm-card h-72 animate-pulse" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="crm-card p-8 text-center max-w-lg mx-auto mt-10">
        <div className="w-12 h-12 rounded-xl bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-3">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h3 className="text-base font-semibold text-slate-900">Unable to load dashboard</h3>
        <p className="text-sm text-slate-500 mt-1">{error}</p>
        <button type="button" onClick={loadDashboard} className="btn-primary mt-5">
          <RefreshCw className="w-4 h-4" /> Retry
        </button>
      </div>
    );
  }

  const s = stats?.summary || {};
  const charts = stats?.charts || {};

  return (
    <div className="space-y-6">
      <PageHeader
        title="Telecalling Dashboard"
        subtitle="Live enquiry, calling and follow-up metrics from your MySQL database."
        actions={
          <button type="button" onClick={loadDashboard} className="btn-secondary text-xs">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Leads" value={s.totalLeads ?? 0} hint="All tracked enquiries" icon={Users} tone="accent" />
        <StatCard label="New Enquiries" value={s.newEnquiries ?? 0} hint="Awaiting first contact" icon={UserPlus} />
        <StatCard label="Total Students" value={s.totalStudents ?? 0} hint="Unique student records" icon={GraduationCap} />
        <StatCard
          label="Today's Follow-ups"
          value={s.todayFollowUps ?? 0}
          hint={`${s.overdueFollowUps ?? 0} overdue`}
          icon={ClipboardCheck}
          tone="success"
        />
        <StatCard label="Inbound Calls" value={s.inboundCalls ?? 0} hint="Logged incoming calls" icon={PhoneIncoming} />
        <StatCard label="Outbound Calls" value={s.outboundCalls ?? 0} hint="Logged outgoing calls" icon={PhoneOutgoing} />
        <StatCard
          label="Pending Follow-ups"
          value={s.pendingFollowUps ?? 0}
          hint={`${s.todayFollowUps ?? 0} today · ${s.overdueFollowUps ?? 0} overdue`}
          icon={CalendarClock}
          tone={s.overdueFollowUps > 0 ? 'danger' : 'warning'}
        />
        <StatCard
          label="Conversion Rate"
          value={`${s.conversionRate ?? 0}%`}
          hint="Registered / Total leads"
          icon={TrendingUp}
          tone="success"
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="crm-card p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Daily Enquiries</h3>
            <p className="text-xs text-slate-500">Last 14 days enquiry volume</p>
          </div>
          <div className="h-64">
            {charts.dailyEnquiries?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={charts.dailyEnquiries}>
                  <defs>
                    <linearGradient id="enqGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#4F46E5" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="count" stroke="#4F46E5" strokeWidth={2} fill="url(#enqGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">No enquiry trend data yet</div>
            )}
          </div>
        </div>

        <div className="crm-card p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Weekly Call Activity</h3>
            <p className="text-xs text-slate-500">Inbound vs outbound calls (last 7 days)</p>
          </div>
          <div className="h-64">
            {charts.weeklyCalls?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.weeklyCalls}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="inbound" name="Inbound" fill="#1E293B" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="outbound" name="Outbound" fill="#4F46E5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">No call activity logged yet</div>
            )}
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="crm-card p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Course-wise Enquiries</h3>
            <p className="text-xs text-slate-500">Top requested programs</p>
          </div>
          <div className="h-56">
            {charts.courseEnquiries?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.courseEnquiries} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis type="category" dataKey="course" width={110} tick={{ fontSize: 10, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="enquiries" fill="#4F46E5" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">No course enquiries yet</div>
            )}
          </div>
        </div>

        <div className="crm-card p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Lead Conversion Funnel</h3>
            <p className="text-xs text-slate-500">Distribution by stage</p>
          </div>
          <div className="h-56">
            {charts.leadFunnel?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts.leadFunnel}
                    dataKey="count"
                    nameKey="stage"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={78}
                    paddingAngle={2}
                  >
                    {charts.leadFunnel.map((entry, idx) => (
                      <Cell key={entry.stage} fill={FUNNEL_COLORS[idx % FUNNEL_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">No funnel data yet</div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Operational Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="crm-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Recent Enquiries</h3>
            <Link to="/leads" className="text-xs font-medium text-accent hover:underline flex items-center gap-1">
              View all <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {stats?.recentEnquiries?.length > 0 ? (
              stats.recentEnquiries.map((l) => (
                <div key={l.id} className="px-5 py-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{l.student_name}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {l.course_name || 'No course'} · {l.source}
                    </p>
                  </div>
                  <Badge value={l.status} />
                </div>
              ))
            ) : (
              <p className="p-5 text-xs text-slate-400">No recent enquiries.</p>
            )}
          </div>
        </div>

        <div className="crm-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Upcoming Follow-ups</h3>
            <Link to="/followups" className="text-xs font-medium text-accent hover:underline flex items-center gap-1">
              View all <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {stats?.upcomingFollowUps?.length > 0 ? (
              stats.upcomingFollowUps.map((f) => (
                <div key={f.id} className="px-5 py-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{f.contact_name || 'Contact'}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {formatDate(f.follow_up_date)} · {String(f.follow_up_time || '').slice(0, 5)}
                    </p>
                  </div>
                  <Badge value={f.priority} />
                </div>
              ))
            ) : (
              <p className="p-5 text-xs text-slate-400">No pending follow-ups.</p>
            )}
          </div>
        </div>

        <div className="crm-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Top Telecallers & Activity</h3>
            <Link to="/reports" className="text-xs font-medium text-accent hover:underline flex items-center gap-1">
              Reports <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {stats?.topTelecallers?.length > 0 ? (
              stats.topTelecallers.map((t) => (
                <div key={t.id} className="px-5 py-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{t.name}</p>
                    <p className="text-xs text-slate-500">
                      {t.total_leads} leads · {t.calls_made} calls
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-green-700 bg-green-50 px-2.5 py-0.5 rounded-full">
                    {t.conversions} conv.
                  </span>
                </div>
              ))
            ) : (
              <p className="p-5 text-xs text-slate-400">No telecaller activity yet.</p>
            )}
          </div>
          {activities.length > 0 && (
            <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">Latest Activity</p>
              <div className="space-y-1.5">
                {activities.slice(0, 3).map((a) => (
                  <p key={a.id} className="text-xs text-slate-600 truncate">
                    <span className="text-slate-400">{formatDateTime(a.created_at)}</span> · {a.description}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
