import { useState } from 'react';
import { PhoneIncoming, UserCheck, UserPlus, Clock, CalendarPlus } from 'lucide-react';
import api, { getApiError } from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatDateTime, formatDuration } from '../utils/format';
import { Badge, Modal } from './UI';

export default function IncomingCallModal({ open, onClose, onCallLogged }) {
  const { showToast } = useToast();
  const [phone, setPhone] = useState('');
  const [lookup, setLookup] = useState(null);
  const [searching, setSearching] = useState(false);
  const [notes, setNotes] = useState('');
  const [duration, setDuration] = useState(120);
  const [followUpDate, setFollowUpDate] = useState('');
  const [followUpTime, setFollowUpTime] = useState('11:00');
  const [saving, setSaving] = useState(false);

  async function handleLookup(e) {
    e?.preventDefault();
    if (!phone.trim()) return;
    setSearching(true);
    try {
      const res = await api.get('/calls/lookup', { params: { phone: phone.trim() } });
      setLookup(res.data.data);
    } catch (err) {
      showToast(getApiError(err, 'Lookup failed'), 'error');
    } finally {
      setSearching(false);
    }
  }

  async function handleLogInbound() {
    if (!phone.trim()) return;
    setSaving(true);
    try {
      await api.post('/calls', {
        direction: 'inbound',
        phone_number: phone.trim(),
        lead_id: lookup?.lead?.id || null,
        student_id: lookup?.student?.id || null,
        caller_name: lookup?.student?.full_name || lookup?.lead?.student_name || `Caller ${phone.trim()}`,
        status: 'Completed',
        duration_seconds: Number(duration || 0),
        notes,
        follow_up_date: followUpDate || null,
        follow_up_time: followUpDate ? followUpTime : null,
      });
      showToast('Inbound call logged (demo/manual mode)');
      onCallLogged?.();
      setLookup(null);
      setPhone('');
      setNotes('');
      setFollowUpDate('');
      onClose();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Incoming Call Lookup (Demo / Manual Mode)"
      subtitle="Identify an incoming caller by phone number, inspect history, and log the call."
      size="lg"
    >
      <div className="mb-4 rounded-xl bg-amber-50 border border-amber-200/80 px-4 py-2.5 text-xs text-amber-800">
        No live telephony provider is connected in this demo popup. Real incoming call popups require webhook integration in Settings.
      </div>

      <form onSubmit={handleLookup} className="flex gap-2 mb-5">
        <div className="relative flex-1">
          <PhoneIncoming className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Enter caller phone number (e.g. +919820010001)"
            className="crm-input pl-9"
          />
        </div>
        <button type="submit" disabled={searching} className="btn-primary">
          {searching ? 'Checking...' : 'Lookup Caller'}
        </button>
      </form>

      {lookup && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/70">
            {lookup.found ? (
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-green-100 text-green-700">
                    <UserCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {lookup.student?.full_name || lookup.lead?.student_name}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {lookup.phone}
                      {lookup.lead?.course_name ? ` · Interested in ${lookup.lead.course_name}` : ''}
                    </p>
                    {lookup.lead?.notes && (
                      <p className="text-xs text-slate-600 mt-2">{lookup.lead.notes}</p>
                    )}
                  </div>
                </div>
                {lookup.lead?.status && <Badge value={lookup.lead.status} />}
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-indigo-100 text-accent">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">New Caller Detected</p>
                  <p className="text-xs text-slate-500">
                    No matching student or lead found for {lookup.phone}. Log the call and create a new lead from the Leads page.
                  </p>
                </div>
              </div>
            )}
          </div>

          {lookup.history?.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-slate-600 uppercase tracking-wider mb-2">
                Previous Call History
              </h4>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
                {lookup.history.map((h) => (
                  <div key={h.id} className="px-3.5 py-2.5 flex items-center justify-between text-xs bg-white">
                    <div>
                      <span className="font-medium text-slate-800">{h.call_code}</span>
                      <span className="text-slate-500 ml-2 capitalize">{h.direction}</span>
                      {h.notes && <p className="text-slate-500 mt-0.5">{h.notes}</p>}
                    </div>
                    <div className="text-right shrink-0 ml-4">
                      <Badge value={h.status} />
                      <p className="text-[11px] text-slate-400 mt-1 flex items-center justify-end gap-1">
                        <Clock className="w-3 h-3" /> {formatDuration(h.duration_seconds)} · {formatDateTime(h.started_at)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="crm-label">Duration (seconds)</label>
              <input
                type="number"
                min="0"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="crm-input"
              />
            </div>
            <div>
              <label className="crm-label flex items-center gap-1">
                <CalendarPlus className="w-3.5 h-3.5" /> Follow-up Date (Optional)
              </label>
              <input
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
                className="crm-input"
              />
            </div>
            <div>
              <label className="crm-label">Follow-up Time</label>
              <input
                type="time"
                value={followUpTime}
                onChange={(e) => setFollowUpTime(e.target.value)}
                className="crm-input"
              />
            </div>
          </div>

          <div>
            <label className="crm-label">Call Notes</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Summarize caller enquiry and next steps..."
              className="crm-input"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="button" onClick={handleLogInbound} disabled={saving} className="btn-primary">
              {saving ? 'Logging...' : 'Log Inbound Call'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
