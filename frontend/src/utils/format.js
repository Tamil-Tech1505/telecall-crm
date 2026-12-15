export function formatCurrency(value) {
  const num = Number(value || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDuration(seconds) {
  const s = Number(seconds || 0);
  if (!s) return '0s';
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return mins > 0 ? `${mins}m ${rem}s` : `${rem}s`;
}

export function formatBytes(bytes) {
  const b = Number(bytes || 0);
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

export const STATUS_COLORS = {
  New: 'bg-blue-50 text-blue-700 ring-blue-200/70',
  Contacted: 'bg-slate-100 text-slate-700 ring-slate-200',
  Interested: 'bg-indigo-50 text-indigo-700 ring-indigo-200/70',
  'Not Interested': 'bg-slate-100 text-slate-500 ring-slate-200',
  'Follow-up': 'bg-amber-50 text-amber-700 ring-amber-200/70',
  Registered: 'bg-green-50 text-green-700 ring-green-200/70',
  Lost: 'bg-red-50 text-red-700 ring-red-200/70',

  Pending: 'bg-amber-50 text-amber-700 ring-amber-200/70',
  Completed: 'bg-green-50 text-green-700 ring-green-200/70',
  Rescheduled: 'bg-indigo-50 text-indigo-700 ring-indigo-200/70',
  Cancelled: 'bg-slate-100 text-slate-500 ring-slate-200',

  Draft: 'bg-slate-100 text-slate-700 ring-slate-200',
  Submitted: 'bg-blue-50 text-blue-700 ring-blue-200/70',
  Verified: 'bg-indigo-50 text-indigo-700 ring-indigo-200/70',
  Approved: 'bg-green-50 text-green-700 ring-green-200/70',
  Rejected: 'bg-red-50 text-red-700 ring-red-200/70',

  Paid: 'bg-green-50 text-green-700 ring-green-200/70',
  Partial: 'bg-amber-50 text-amber-700 ring-amber-200/70',
  Unpaid: 'bg-red-50 text-red-700 ring-red-200/70',

  active: 'bg-green-50 text-green-700 ring-green-200/70',
  inactive: 'bg-slate-100 text-slate-500 ring-slate-200',

  Low: 'bg-slate-100 text-slate-600 ring-slate-200',
  Medium: 'bg-blue-50 text-blue-700 ring-blue-200/70',
  High: 'bg-amber-50 text-amber-700 ring-amber-200/70',
  Urgent: 'bg-red-50 text-red-700 ring-red-200/70',

  Initiated: 'bg-slate-100 text-slate-700 ring-slate-200',
  Ringing: 'bg-blue-50 text-blue-700 ring-blue-200/70',
  Answered: 'bg-indigo-50 text-indigo-700 ring-indigo-200/70',
  Busy: 'bg-amber-50 text-amber-700 ring-amber-200/70',
  'No Answer': 'bg-amber-50 text-amber-700 ring-amber-200/70',
  Failed: 'bg-red-50 text-red-700 ring-red-200/70',
};
