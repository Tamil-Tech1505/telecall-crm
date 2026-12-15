import { useEffect, useState } from 'react';
import { Sparkles, AlertTriangle, FileText, MessageSquare, UserCheck, Send } from 'lucide-react';
import api, { getApiError } from '../services/api';
import { useToast } from '../context/ToastContext';
import { PageHeader } from '../components/UI';

export default function AiAssistantPage() {
  const { showToast } = useToast();
  const [status, setStatus] = useState(null);
  const [leads, setLeads] = useState([]);
  const [activeTab, setActiveTab] = useState('summary');

  const [transcript, setTranscript] = useState('');
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [tone, setTone] = useState('professional');
  const [channel, setChannel] = useState('whatsapp');
  const [question, setQuestion] = useState('');

  const [loading, setLoading] = useState(false);
  const [output, setOutput] = useState(null);

  useEffect(() => {
    Promise.all([api.get('/ai/status'), api.get('/leads', { params: { limit: 100 } })])
      .then(([stRes, lRes]) => {
        setStatus(stRes.data.data);
        setLeads(lRes.data.data || []);
      })
      .catch(() => {});
  }, []);

  async function runAction(e) {
    e.preventDefault();
    setLoading(true);
    setOutput(null);
    try {
      let res;
      if (activeTab === 'summary') {
        res = await api.post('/ai/call-summary', { transcript });
      } else if (activeTab === 'lead') {
        res = await api.post('/ai/lead-analysis', { lead_id: Number(selectedLeadId) });
      } else if (activeTab === 'followup') {
        res = await api.post('/ai/followup-message', { lead_id: Number(selectedLeadId), tone, channel });
      } else {
        res = await api.post('/ai/assistant', { question });
      }
      setOutput(res.data.data);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  }

  const tabs = [
    { key: 'summary', label: 'Call Summary', icon: FileText },
    { key: 'lead', label: 'Lead Qualification', icon: UserCheck },
    { key: 'followup', label: 'Follow-up Message', icon: MessageSquare },
    { key: 'assistant', label: 'CRM Assistant', icon: Sparkles },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="AI Assistant"
        subtitle="Powered by Google Gemini API on the backend. Advisory only — never modifies records automatically."
      />

      {status && !status.configured && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3 text-xs text-amber-900">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Gemini Integration Not Configured</p>
            <p className="mt-0.5 text-amber-800">
              Set <code className="bg-white px-1.5 py-0.5 rounded border border-amber-200">GEMINI_API_KEY</code> in{' '}
              <code className="bg-white px-1.5 py-0.5 rounded border border-amber-200">backend/.env</code> and restart the backend server to enable live AI generation.
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setActiveTab(t.key);
                setOutput(null);
              }}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium border transition ${
                activeTab === t.key
                  ? 'bg-accent text-white border-accent'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form onSubmit={runAction} className="crm-card p-5 space-y-4">
          {activeTab === 'summary' && (
            <div>
              <label className="crm-label">Authorized Call Transcript *</label>
              <textarea
                rows={8}
                required
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                placeholder="Paste the call transcript here. AI will extract summary, requirements, sentiment and follow-up actions without inventing facts."
                className="crm-input"
              />
            </div>
          )}

          {(activeTab === 'lead' || activeTab === 'followup') && (
            <div>
              <label className="crm-label">Select Authorized Lead *</label>
              <select
                required
                value={selectedLeadId}
                onChange={(e) => setSelectedLeadId(e.target.value)}
                className="crm-input"
              >
                <option value="">Choose a lead...</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.student_name} — {l.course_name || 'No course'} ({l.status})
                  </option>
                ))}
              </select>
            </div>
          )}

          {activeTab === 'followup' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="crm-label">Channel</label>
                <select value={channel} onChange={(e) => setChannel(e.target.value)} className="crm-input">
                  <option value="whatsapp">WhatsApp</option>
                  <option value="email">Email</option>
                  <option value="sms">SMS</option>
                </select>
              </div>
              <div>
                <label className="crm-label">Tone</label>
                <select value={tone} onChange={(e) => setTone(e.target.value)} className="crm-input">
                  <option value="professional">Professional</option>
                  <option value="friendly">Friendly</option>
                  <option value="concise">Concise</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
            </div>
          )}

          {activeTab === 'assistant' && (
            <div>
              <label className="crm-label">Ask about your authorized CRM data *</label>
              <textarea
                rows={4}
                required
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="e.g. Which course has the most enquiries? How many follow-ups are overdue today?"
                className="crm-input"
              />
            </div>
          )}

          <button type="submit" disabled={loading} className="btn-primary w-full">
            <Send className="w-4 h-4" />
            {loading ? 'Generating with Gemini...' : 'Run AI Analysis'}
          </button>
        </form>

        <div className="crm-card p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-accent" /> Output
          </h3>
          {!output ? (
            <div className="py-14 text-center text-xs text-slate-400">
              AI results will appear here. Review all suggestions carefully before acting on them.
            </div>
          ) : (
            <div className="space-y-3 text-sm text-slate-700">
              {output.summary && <p className="leading-relaxed">{output.summary}</p>}
              {output.interested_course && (
                <p className="text-xs"><span className="font-semibold">Course:</span> {output.interested_course} · <span className="font-semibold">Sentiment:</span> {output.sentiment}</p>
              )}
              {Array.isArray(output.student_requirements) && output.student_requirements.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase mb-1">Requirements</p>
                  <ul className="list-disc list-inside text-xs space-y-1">
                    {output.student_requirements.map((r, i) => <li key={i}>{r}</li>)}
                  </ul>
                </div>
              )}
              {Array.isArray(output.follow_up_suggestions) && output.follow_up_suggestions.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase mb-1">Suggested Next Steps</p>
                  <ul className="list-disc list-inside text-xs space-y-1">
                    {output.follow_up_suggestions.map((r, i) => <li key={i}>{r}</li>)}
                  </ul>
                </div>
              )}
              {output.suggested_priority && (
                <div className="text-xs space-y-1.5">
                  <p><strong>Suggested Priority:</strong> {output.suggested_priority}</p>
                  <p><strong>Interest Level:</strong> {output.interest_level}</p>
                  <p><strong>Reasoning:</strong> {output.reasoning}</p>
                  <p><strong>Next Action:</strong> {output.recommended_next_action}</p>
                </div>
              )}
              {output.message && (
                <div className="space-y-2">
                  {output.subject && <p className="text-xs font-semibold">Subject: {output.subject}</p>}
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs whitespace-pre-wrap">{output.message}</div>
                  {output.call_to_action && <p className="text-xs text-slate-500">CTA: {output.call_to_action}</p>}
                </div>
              )}
              {output.answer && (
                <div className="space-y-2">
                  <p className="text-xs whitespace-pre-wrap leading-relaxed">{output.answer}</p>
                  <p className="text-[11px] text-slate-400 italic">{output.disclaimer}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
