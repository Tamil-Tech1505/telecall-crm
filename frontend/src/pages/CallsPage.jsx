import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  Plus,
  Search,
  Sparkles,
  Mic,
  Square,
  Play,
  Upload,
} from 'lucide-react';
import api, { getApiError } from '../services/api';
import { useToast } from '../context/ToastContext';
import { Badge, EmptyState, Modal, PageHeader, SkeletonRows } from '../components/UI';
import IncomingCallModal from '../components/IncomingCallModal';
import { formatDateTime, formatDuration } from '../utils/format';

const CALL_STATUSES = ['Initiated', 'Ringing', 'Answered', 'Busy', 'No Answer', 'Failed', 'Completed'];

export default function CallsPage() {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [calls, setCalls] = useState([]);
  const [leads, setLeads] = useState([]);
  const [telephony, setTelephony] = useState(null);
  const [loading, setLoading] = useState(true);
  const [direction, setDirection] = useState('');
  const [search, setSearch] = useState('');

  const [logOpen, setLogOpen] = useState(searchParams.get('new') === '1');
  const [incomingOpen, setIncomingOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Audio recording state for Log Call modal
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState(null);
  const [recordedPreviewUrl, setRecordedPreviewUrl] = useState('');
  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  // Upload existing file to call row
  const fileInputRef = useRef(null);
  const [uploadTargetCallId, setUploadTargetCallId] = useState(null);

  // Authenticated playback modal
  const [playerCall, setPlayerCall] = useState(null);
  const [playerUrl, setPlayerUrl] = useState('');
  const [playerLoading, setPlayerLoading] = useState(false);

  const [form, setForm] = useState({
    direction: 'outbound',
    lead_id: '',
    phone_number: '',
    caller_name: '',
    status: 'Completed',
    duration_seconds: 120,
    notes: '',
    transcript: '',
    follow_up_date: '',
    follow_up_time: '11:00',
  });

  async function loadCalls() {
    setLoading(true);
    try {
      const [cRes, lRes] = await Promise.all([
        api.get('/calls', { params: { direction: direction || undefined, search: search || undefined, limit: 50 } }),
        api.get('/leads', { params: { limit: 100 } }),
      ]);
      setCalls(cRes.data.data || []);
      setTelephony(cRes.data.meta?.telephony || null);
      setLeads(lRes.data.data || []);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCalls();
  }, [direction, search]);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setLogOpen(true);
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
      if (recordedPreviewUrl) URL.revokeObjectURL(recordedPreviewUrl);
      if (playerUrl) URL.revokeObjectURL(playerUrl);
    };
  }, []);

  function resetRecorder() {
    if (timerRef.current) clearInterval(timerRef.current);
    if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    if (recordedPreviewUrl) URL.revokeObjectURL(recordedPreviewUrl);
    setIsRecording(false);
    setRecordSeconds(0);
    setRecordedBlob(null);
    setRecordedPreviewUrl('');
    chunksRef.current = [];
  }

  async function startRecording() {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        showToast('Audio recording is not supported in this browser.', 'error');
        return;
      }
      resetRecorder();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const mime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        setRecordedBlob(blob);
        setRecordedPreviewUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };

      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      showToast('Microphone permission denied or unavailable.', 'error');
    }
  }

  function stopRecording() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (timerRef.current) clearInterval(timerRef.current);
    setIsRecording(false);
    setForm((prev) => ({ ...prev, duration_seconds: Math.max(prev.duration_seconds, recordSeconds) }));
  }

  function handleSelectLead(leadId) {
    const found = leads.find((l) => String(l.id) === String(leadId));
    setForm((prev) => ({
      ...prev,
      lead_id: leadId,
      phone_number: found?.phone || prev.phone_number,
      caller_name: found?.student_name || prev.caller_name,
    }));
  }

  async function uploadRecordingToCall(callId, blobOrFile, filename = 'call-recording.webm') {
    const fd = new FormData();
    fd.append('recording', blobOrFile, filename);
    await api.post(`/calls/${callId}/recording`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  }

  async function handleLogCall(e) {
    e.preventDefault();
    if (isRecording) stopRecording();
    setSaving(true);
    try {
      const res = await api.post('/calls', {
        ...form,
        lead_id: form.lead_id ? Number(form.lead_id) : null,
        duration_seconds: Number(form.duration_seconds || 0),
        follow_up_date: form.follow_up_date || null,
        follow_up_time: form.follow_up_date ? form.follow_up_time : null,
      });
      const createdCall = res.data.data;

      if (recordedBlob && createdCall?.id) {
        const ext = recordedBlob.type.includes('ogg') ? 'ogg' : recordedBlob.type.includes('mp4') ? 'mp4' : 'webm';
        await uploadRecordingToCall(createdCall.id, recordedBlob, `${createdCall.call_code}.${ext}`);
        showToast('Call and audio recording stored directly in CRM!');
      } else {
        showToast('Call logged successfully');
      }

      resetRecorder();
      setLogOpen(false);
      setForm({
        direction: 'outbound',
        lead_id: '',
        phone_number: '',
        caller_name: '',
        status: 'Completed',
        duration_seconds: 120,
        notes: '',
        transcript: '',
        follow_up_date: '',
        follow_up_time: '11:00',
      });
      loadCalls();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleClickToCall(lead) {
    try {
      await api.post('/calls/initiate', {
        lead_id: lead.id,
        phone_number: lead.phone,
        caller_name: lead.student_name,
        notes: 'Click-to-call from Call Management queue',
      });
      showToast(`Dialing ${lead.student_name} — log outcome or record below.`, 'info');
      loadCalls();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  }

  async function handleAttachFileChange(e) {
    const file = e.target.files?.[0];
    if (!file || !uploadTargetCallId) return;
    try {
      await uploadRecordingToCall(uploadTargetCallId, file, file.name);
      showToast('Recording uploaded and saved in CRM');
      loadCalls();
    } catch (err) {
      showToast(getApiError(err, 'Recording upload failed'), 'error');
    } finally {
      e.target.value = '';
      setUploadTargetCallId(null);
    }
  }

  async function openPlayer(call) {
    if (playerUrl) URL.revokeObjectURL(playerUrl);
    setPlayerCall(call);
    setPlayerUrl('');
    setPlayerLoading(true);
    try {
      const res = await api.get(`/calls/${call.id}/recording`, { responseType: 'blob' });
      setPlayerUrl(URL.createObjectURL(res.data));
    } catch (err) {
      showToast(getApiError(err, 'Failed to load recording'), 'error');
      setPlayerCall(null);
    } finally {
      setPlayerLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <input
        ref={fileInputRef}
        type="file"
        accept=".mp3,.wav,.webm,.ogg,.m4a,.mp4,.aac"
        className="hidden"
        onChange={handleAttachFileChange}
      />

      <PageHeader
        title="Call Management"
        subtitle="Inbound & outbound calling with direct CRM audio recording and playback."
        actions={
          <>
            <button type="button" onClick={() => setIncomingOpen(true)} className="btn-secondary">
              <PhoneIncoming className="w-4 h-4 text-accent" /> Inbound Lookup
            </button>
            <button
              type="button"
              onClick={() => {
                resetRecorder();
                setLogOpen(true);
              }}
              className="btn-primary"
            >
              <Plus className="w-4 h-4" /> Log / Record Call
            </button>
          </>
        }
      />

      {/* Clean Free Status Banner */}
      <div className="rounded-xl border border-indigo-200/80 bg-accent-soft px-4 py-3 text-xs text-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-semibold text-accent">
            {telephony?.mode === 'live' ? `Live Provider (${telephony.provider})` : 'Direct Recording + Device Dialer Mode (Free)'}
          </span>
          <span className="ml-2 text-slate-600">
            Inbound and outbound call recordings are stored directly on the CRM server and protected by login authentication.
          </span>
        </div>
        <span className="font-mono text-[11px] bg-white px-2 py-0.5 rounded border border-slate-200 text-slate-600">
          Max 25 MB / recording
        </span>
      </div>

      {/* Outbound Queue */}
      {leads.length > 0 && (
        <div className="crm-card p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
            Quick Outbound Queue (Assigned Leads)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {leads.slice(0, 4).map((l) => (
              <div key={l.id} className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2 bg-slate-50/50">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">{l.student_name}</p>
                  <p className="text-xs text-slate-500 truncate">{l.phone}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <a
                    href={`tel:${l.phone}`}
                    onClick={() => handleClickToCall(l)}
                    className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
                    title="Open device dialer and log call"
                  >
                    <PhoneOutgoing className="w-3.5 h-3.5" /> Call
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="crm-card p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by caller name, phone or call code..."
            className="crm-input pl-9"
          />
        </div>
        <select value={direction} onChange={(e) => setDirection(e.target.value)} className="crm-input sm:w-48">
          <option value="">All Directions</option>
          <option value="inbound">Inbound</option>
          <option value="outbound">Outbound</option>
        </select>
      </div>

      {/* Call Log Table */}
      <div className="crm-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50/80 border-b border-slate-200">
              <tr>
                <th className="th-cell">Call ID</th>
                <th className="th-cell">Direction</th>
                <th className="th-cell">Caller / Contact</th>
                <th className="th-cell">Agent</th>
                <th className="th-cell">Duration</th>
                <th className="th-cell">Status</th>
                <th className="th-cell">Recording</th>
                <th className="th-cell">Started At</th>
              </tr>
            </thead>
            {loading ? (
              <SkeletonRows rows={6} cols={8} />
            ) : calls.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={8}>
                    <EmptyState title="No calls logged yet" description="Use Log / Record Call to capture inbound or outbound calls." />
                  </td>
                </tr>
              </tbody>
            ) : (
              <tbody className="divide-y divide-slate-100">
                {calls.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="td-cell font-mono text-xs text-slate-600">{c.call_code}</td>
                    <td className="td-cell">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium capitalize text-slate-700">
                        {c.direction === 'inbound' ? (
                          <PhoneIncoming className="w-3.5 h-3.5 text-green-600" />
                        ) : (
                          <PhoneOutgoing className="w-3.5 h-3.5 text-accent" />
                        )}
                        {c.direction}
                      </span>
                    </td>
                    <td className="td-cell">
                      <p className="font-medium text-slate-900">{c.caller_name || c.lead_name || c.student_name || 'Unknown'}</p>
                      <p className="text-[11px] text-slate-500">{c.phone_number}</p>
                    </td>
                    <td className="td-cell text-xs">{c.agent_name || '—'}</td>
                    <td className="td-cell text-xs font-medium">{formatDuration(c.duration_seconds)}</td>
                    <td className="td-cell"><Badge value={c.status} /></td>
                    <td className="td-cell whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {c.recording_stored_name ? (
                          <button
                            type="button"
                            onClick={() => openPlayer(c)}
                            className="inline-flex items-center gap-1 rounded-lg bg-green-50 border border-green-200 px-2.5 py-1 text-xs font-medium text-green-700 hover:bg-green-100"
                          >
                            <Play className="w-3 h-3" /> Play
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => {
                            setUploadTargetCallId(c.id);
                            fileInputRef.current?.click();
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
                          title="Upload audio recording (.mp3, .wav, .webm, .m4a)"
                        >
                          <Upload className="w-3 h-3" /> {c.recording_stored_name ? 'Replace' : 'Upload'}
                        </button>
                      </div>
                    </td>
                    <td className="td-cell text-xs text-slate-500 whitespace-nowrap">{formatDateTime(c.started_at)}</td>
                  </tr>
                ))}
              </tbody>
            )}
          </table>
        </div>
      </div>

      {/* Log & Record Call Modal */}
      <Modal
        open={logOpen}
        onClose={() => {
          resetRecorder();
          setLogOpen(false);
        }}
        title="Log & Record Call Directly in CRM"
        size="lg"
      >
        <form onSubmit={handleLogCall} className="space-y-4">
          {/* Direct Audio Recorder */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-800">Direct Call Audio Recorder</p>
                <p className="text-[11px] text-slate-500">Record directly from your microphone/headset and store in the CRM.</p>
              </div>
              <div className="flex items-center gap-2">
                {!isRecording ? (
                  <button type="button" onClick={startRecording} className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700">
                    <Mic className="w-3.5 h-3.5" /> Start Recording
                  </button>
                ) : (
                  <button type="button" onClick={stopRecording} className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800">
                    <Square className="w-3.5 h-3.5" /> Stop ({formatDuration(recordSeconds)})
                  </button>
                )}
              </div>
            </div>

            {isRecording && (
              <div className="flex items-center gap-2 text-xs text-red-600 font-medium">
                <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
                Recording live audio... {formatDuration(recordSeconds)}
              </div>
            )}

            {recordedPreviewUrl && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <audio controls src={recordedPreviewUrl} className="w-full h-9" />
                <button type="button" onClick={resetRecorder} className="btn-secondary py-1 px-2.5 text-xs shrink-0">
                  Clear
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="crm-label">Direction</label>
              <select value={form.direction} onChange={(e) => setForm({ ...form, direction: e.target.value })} className="crm-input">
                <option value="outbound">Outbound</option>
                <option value="inbound">Inbound</option>
              </select>
            </div>
            <div>
              <label className="crm-label">Link Lead (Optional)</label>
              <select value={form.lead_id} onChange={(e) => handleSelectLead(e.target.value)} className="crm-input">
                <option value="">Select lead...</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.student_name} ({l.phone})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="crm-label">Phone Number *</label>
              <input required value={form.phone_number} onChange={(e) => setForm({ ...form, phone_number: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">Caller Name</label>
              <input value={form.caller_name} onChange={(e) => setForm({ ...form, caller_name: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="crm-input">
                {CALL_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="crm-label">Duration (seconds)</label>
              <input type="number" min="0" value={form.duration_seconds} onChange={(e) => setForm({ ...form, duration_seconds: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">Schedule Follow-up Date (Optional)</label>
              <input type="date" value={form.follow_up_date} onChange={(e) => setForm({ ...form, follow_up_date: e.target.value })} className="crm-input" />
            </div>
            <div>
              <label className="crm-label">Follow-up Time</label>
              <input type="time" value={form.follow_up_time} onChange={(e) => setForm({ ...form, follow_up_time: e.target.value })} className="crm-input" />
            </div>
          </div>

          <div>
            <label className="crm-label">Call Notes</label>
            <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="crm-input" placeholder="Outcome, fee discussion, batch preference..." />
          </div>
          <div>
            <label className="crm-label flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-accent" /> Transcript (Optional, for Gemini AI summary)
            </label>
            <textarea rows={3} value={form.transcript} onChange={(e) => setForm({ ...form, transcript: e.target.value })} className="crm-input" placeholder="Paste authorized call transcript..." />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { resetRecorder(); setLogOpen(false); }} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">
              <PhoneCall className="w-4 h-4" /> {saving ? 'Saving...' : recordedBlob ? 'Save Call + Recording' : 'Save Call Log'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Audio Playback Modal */}
      <Modal
        open={Boolean(playerCall)}
        onClose={() => {
          if (playerUrl) URL.revokeObjectURL(playerUrl);
          setPlayerUrl('');
          setPlayerCall(null);
        }}
        title={playerCall ? `Recording — ${playerCall.call_code}` : 'Call Recording'}
        subtitle={playerCall ? `${playerCall.caller_name || playerCall.phone_number} · ${playerCall.direction}` : ''}
        size="sm"
      >
        {playerLoading ? (
          <p className="text-xs text-slate-500 py-4 text-center">Loading audio stream...</p>
        ) : playerUrl ? (
          <audio controls autoPlay src={playerUrl} className="w-full" />
        ) : null}
      </Modal>

      <IncomingCallModal open={incomingOpen} onClose={() => setIncomingOpen(false)} onCallLogged={loadCalls} />
    </div>
  );
}
