import { useEffect, useState } from 'react';
import { Database, Sparkles, PhoneCall, ShieldCheck, Upload } from 'lucide-react';
import api from '../services/api';
import { PageHeader } from '../components/UI';

export default function SettingsPage() {
  const [settings, setSettings] = useState(null);

  useEffect(() => {
    api.get('/settings').then((res) => setSettings(res.data.data)).catch(() => {});
  }, []);

  const StatusPill = ({ ok, yes = 'Configured', no = 'Not Configured' }) => (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ${ok ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'}`}>
      {ok ? yes : no}
    </span>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="System Settings & Integrations"
        subtitle="Inspect environment integration status. Secrets are stored strictly in backend/.env."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="crm-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-slate-100 text-slate-700"><Database className="w-4 h-4" /></div>
              <h3 className="text-sm font-semibold text-slate-900">MySQL Database</h3>
            </div>
            <StatusPill ok={settings?.database?.connected} yes="Connected" no="Disconnected" />
          </div>
          <p className="text-xs text-slate-500">
            Database: <code className="text-slate-700">{settings?.database?.name || 'educall_crm'}</code> · Host: <code className="text-slate-700">{settings?.database?.host || '127.0.0.1'}</code>
          </p>
        </div>

        <div className="crm-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-accent-soft text-accent"><Sparkles className="w-4 h-4" /></div>
              <h3 className="text-sm font-semibold text-slate-900">Google Gemini AI</h3>
            </div>
            <StatusPill ok={settings?.ai?.configured} />
          </div>
          <p className="text-xs text-slate-500">
            Model: <code className="text-slate-700">{settings?.ai?.model || 'gemini-2.5-flash'}</code>. Add <code>GEMINI_API_KEY</code> in <code>backend/.env</code>.
          </p>
        </div>

        <div className="crm-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-slate-100 text-slate-700"><PhoneCall className="w-4 h-4" /></div>
              <h3 className="text-sm font-semibold text-slate-900">Telephony Adapter</h3>
            </div>
            <StatusPill ok={settings?.telephony?.mode === 'live' && settings?.telephony?.configured} yes="Live Provider" no="Demo / Manual Mode" />
          </div>
          <p className="text-xs text-slate-500">
            Active provider: <code className="text-slate-700">{settings?.telephony?.provider || 'manual'}</code>. Webhook endpoint: <code>/api/telephony/webhook/:provider</code>
          </p>
        </div>

        <div className="crm-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-slate-100 text-slate-700"><Upload className="w-4 h-4" /></div>
              <h3 className="text-sm font-semibold text-slate-900">Document Uploads</h3>
            </div>
            <StatusPill ok={true} yes="Protected" />
          </div>
          <p className="text-xs text-slate-500">
            Max size: {settings?.uploads?.maxMb || 5} MB · Allowed: {(settings?.uploads?.allowedTypes || ['JPG', 'PNG', 'WEBP', 'PDF']).join(', ')}
          </p>
        </div>
      </div>

      <div className="crm-card p-5 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-600 space-y-1">
          <p className="font-semibold text-slate-900">Security Notes</p>
          <p>All API keys, JWT secrets, database credentials and telephony secrets live exclusively on the Node.js backend.</p>
          <p>Protected backend endpoints enforce JWT verification and role-based authorization on every request.</p>
        </div>
      </div>
    </div>
  );
}
