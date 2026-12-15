import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, GraduationCap, ArrowLeft } from 'lucide-react';
import api, { getApiError } from '../services/api';
import { formatCurrency } from '../utils/format';

export default function PublicRegisterPage() {
  const [courses, setCourses] = useState([]);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState(null);

  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    dob: '',
    gender: '',
    city: '',
    state: '',
    pin_code: '',
    address: '',
    qualification: '',
    institution_name: '',
    year_of_passing: '',
    course_id: '',
    batch: '',
    notes: '',
  });

  useEffect(() => {
    api
      .get('/public/courses')
      .then((res) => setCourses(res.data.data || []))
      .catch(() => setError('Unable to load available courses right now.'))
      .finally(() => setLoadingCourses(false));
  }, []);

  const selectedCourse = courses.find((c) => String(c.id) === String(form.course_id));

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.post('/public/registrations', {
        ...form,
        course_id: Number(form.course_id),
        year_of_passing: form.year_of_passing ? Number(form.year_of_passing) : null,
      });
      setReceipt(res.data.data);
    } catch (err) {
      setError(getApiError(err, 'Submission failed. Please check your details and try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-surface py-10 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-accent text-white flex items-center justify-center font-bold text-base">
              E
            </div>
            <div>
              <p className="text-base font-semibold text-slate-900 leading-none">EDUCALL</p>
              <p className="text-xs text-slate-500 mt-1">Student Self-Registration Portal</p>
            </div>
          </div>
          <Link to="/login" className="text-xs font-medium text-slate-600 hover:text-accent inline-flex items-center gap-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Staff Login
          </Link>
        </div>

        {receipt ? (
          <div className="crm-card p-8 sm:p-10 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-green-50 text-green-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-semibold text-slate-900">Registration Received!</h1>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Your registration has been submitted directly to our admissions CRM. Our team will contact you shortly.
            </p>
            <div className="inline-block text-left rounded-xl bg-slate-50 border border-slate-200 px-6 py-4 text-xs space-y-1.5 mt-2">
              <p>Registration Number: <strong className="font-mono text-accent">{receipt.registration_number}</strong></p>
              <p>Course: <strong>{receipt.course_name}</strong></p>
              <p>Course Fee: <strong>{formatCurrency(receipt.course_fee)}</strong></p>
              <p>Status: <strong className="text-blue-700">{receipt.status}</strong></p>
            </div>
            <div className="pt-4">
              <button
                type="button"
                onClick={() => {
                  setReceipt(null);
                  setForm({
                    full_name: '', phone: '', email: '', dob: '', gender: '',
                    city: '', state: '', pin_code: '', address: '',
                    qualification: '', institution_name: '', year_of_passing: '',
                    course_id: '', batch: '', notes: '',
                  });
                }}
                className="btn-secondary"
              >
                Submit Another Registration
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="crm-card p-6 sm:p-8 space-y-6">
            <div className="border-b border-slate-100 pb-4 flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-accent-soft text-accent">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-slate-900">Student Registration Form</h1>
                <p className="text-xs text-slate-500 mt-1">
                  Complete your details below. Submissions appear instantly inside EDUCALL CRM.
                </p>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
                {error}
              </div>
            )}

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">1. Personal Details</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="crm-label">Full Name *</label>
                  <input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="crm-input" placeholder="Your full name" />
                </div>
                <div>
                  <label className="crm-label">Phone Number *</label>
                  <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="crm-input" placeholder="+91..." />
                </div>
                <div>
                  <label className="crm-label">Email Address</label>
                  <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="crm-input" placeholder="you@example.com" />
                </div>
                <div>
                  <label className="crm-label">Date of Birth</label>
                  <input type="date" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} className="crm-input" />
                </div>
                <div>
                  <label className="crm-label">Gender</label>
                  <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className="crm-input">
                    <option value="">Select...</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                    <option value="prefer_not_to_say">Prefer not to say</option>
                  </select>
                </div>
                <div>
                  <label className="crm-label">City</label>
                  <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="crm-input" />
                </div>
                <div>
                  <label className="crm-label">State</label>
                  <input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="crm-input" />
                </div>
                <div>
                  <label className="crm-label">PIN Code</label>
                  <input value={form.pin_code} onChange={(e) => setForm({ ...form, pin_code: e.target.value })} className="crm-input" />
                </div>
                <div className="sm:col-span-2">
                  <label className="crm-label">Address</label>
                  <textarea rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="crm-input" />
                </div>
              </div>
            </div>

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">2. Educational Details</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="crm-label">Highest Qualification</label>
                  <input value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.target.value })} className="crm-input" placeholder="e.g. B.Tech, BCA, 12th" />
                </div>
                <div>
                  <label className="crm-label">Institution Name</label>
                  <input value={form.institution_name} onChange={(e) => setForm({ ...form, institution_name: e.target.value })} className="crm-input" />
                </div>
                <div>
                  <label className="crm-label">Year of Passing</label>
                  <input type="number" min="1950" max="2035" value={form.year_of_passing} onChange={(e) => setForm({ ...form, year_of_passing: e.target.value })} className="crm-input" />
                </div>
              </div>
            </div>

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">3. Course Selection</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="crm-label">Course *</label>
                  <select required value={form.course_id} onChange={(e) => setForm({ ...form, course_id: e.target.value })} className="crm-input" disabled={loadingCourses}>
                    <option value="">{loadingCourses ? 'Loading courses...' : 'Select a course...'}</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} — {c.duration} ({formatCurrency(c.fee)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="crm-label">Preferred Batch</label>
                  <input value={form.batch} onChange={(e) => setForm({ ...form, batch: e.target.value })} className="crm-input" placeholder="e.g. Weekday Morning / Weekend" />
                </div>
              </div>
              {selectedCourse && (
                <div className="mt-3 rounded-xl bg-accent-soft border border-accent/15 px-4 py-3 text-xs text-slate-700 flex flex-wrap justify-between gap-2">
                  <span><strong>{selectedCourse.name}</strong> · {selectedCourse.duration} · <span className="capitalize">{selectedCourse.mode}</span></span>
                  <span className="font-semibold text-accent">Fee: {formatCurrency(selectedCourse.fee)}</span>
                </div>
              )}
            </div>

            <div>
              <label className="crm-label">Additional Notes / Questions</label>
              <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="crm-input" placeholder="Any questions or preferred callback time..." />
            </div>

            <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
              {submitting ? 'Submitting Registration...' : 'Submit Registration'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
