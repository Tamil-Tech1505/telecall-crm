const crypto = require('crypto');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://lmfkttcqyocgfgwzedad.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '';
const JWT_SECRET = process.env.JWT_SECRET || 'educall-change-this-secret-in-vercel-env';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash';

function ok(res, data = null, message = 'OK', status = 200, meta = undefined) {
  const body = { success: true, message, data };
  if (meta !== undefined) body.meta = meta;
  return res.status(status).json(body);
}

function fail(res, message = 'Error', status = 400) {
  return res.status(status).json({ success: false, message });
}

function signToken(payload) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 12;
  const body = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

function verifyToken(authHeader = '') {
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const expected = crypto.createHmac('sha256', JWT_SECRET).update(`${parts[0]}.${parts[1]}`).digest('base64url');
  if (expected !== parts[2]) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

async function sb(path, { method = 'GET', body, headers = {} } = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const err = new Error(data?.message || data?.error || `Supabase HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

function code(prefix) {
  const d = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  return `${prefix}-${d}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

async function verifyPassword(plain, hash) {
  try {
    const bcrypt = require('bcryptjs');
    return await bcrypt.compare(plain, hash);
  } catch {
    return false;
  }
}

async function hashPassword(plain) {
  const bcrypt = require('bcryptjs');
  return bcrypt.hash(plain, 10);
}

async function callGemini(prompt) {
  if (!GEMINI_API_KEY) {
    const err = new Error('Google Gemini AI is not configured. Add GEMINI_API_KEY in Vercel Environment Variables.');
    err.status = 503;
    throw err;
  }
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Gemini API error (${res.status})`);
  }
  return data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

function parseJsonBlock(text) {
  const fenced = String(text || '').match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : String(text || '').trim();
  const s = candidate.indexOf('{');
  const e = candidate.lastIndexOf('}');
  if (s === -1 || e === -1 || e <= s) return null;
  try {
    return JSON.parse(candidate.slice(s, e + 1));
  } catch {
    return null;
  }
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const rawUrl = req.url || '/';
  const [pathname, searchStr = ''] = rawUrl.split('?');
  const q = new URLSearchParams(searchStr);
  const rewrittenPath = q.get('__path');
  q.delete('__path');
  const path = rewrittenPath
    ? `/${rewrittenPath.replace(/^\/+/, '')}`
    : pathname.replace(/^\/api/, '') || '/';
  const method = req.method.toUpperCase();

  let body = req.body || {};
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }

  try {
    // Health
    if (path === '/health' && method === 'GET') {
      const check = await sb('courses?select=id&limit=1');
      return ok(res, {
        service: 'EDUCALL CRM API (Supabase + Vercel)',
        status: 'healthy',
        database: Array.isArray(check) ? 'connected' : 'error',
        aiConfigured: Boolean(GEMINI_API_KEY),
      });
    }

    // Auth Login
    if (path === '/auth/login' && method === 'POST') {
      const email = String(body.email || '').toLowerCase().trim();
      const password = String(body.password || '');
      if (!email || !password) return fail(res, 'Email and password are required', 400);
      const users = await sb(`users?email=eq.${encodeURIComponent(email)}&limit=1`);
      const user = users[0];
      if (!user) return fail(res, 'Invalid email or password', 401);
      if (user.status !== 'active') return fail(res, 'Account is inactive', 403);
      const valid = await verifyPassword(password, user.password_hash);
      if (!valid) return fail(res, 'Invalid email or password', 401);
      await sb(`users?id=eq.${user.id}`, { method: 'PATCH', body: { last_login_at: new Date().toISOString() } }).catch(() => {});
      const token = signToken({ sub: user.id, email: user.email, role: user.role, name: user.name });
      return ok(res, {
        token,
        user: { id: user.id, name: user.name, email: user.email, role: user.role, phone: user.phone, status: user.status },
      }, 'Login successful');
    }

    if (path === '/auth/logout' && method === 'POST') {
      return ok(res, null, 'Logged out');
    }

    // Require auth for remaining routes
    const auth = verifyToken(req.headers.authorization || '');
    if (!auth) return fail(res, 'Authentication required', 401);
    const userRows = await sb(`users?id=eq.${auth.sub}&select=id,name,email,role,phone,status&limit=1`);
    const currentUser = userRows[0];
    if (!currentUser || currentUser.status !== 'active') return fail(res, 'Invalid session', 401);
    const isAdmin = currentUser.role === 'admin';

    if (path === '/auth/me' && method === 'GET') {
      return ok(res, { user: currentUser });
    }

    // Dashboard
    if (path === '/dashboard/stats' && method === 'GET') {
      const [leads, students, calls, followUps, courses, users] = await Promise.all([
        sb(`leads?select=*,courses(name)${isAdmin ? '' : `&assigned_to=eq.${currentUser.id}`}`),
        sb('students?select=id'),
        sb(`calls?select=direction,status,started_at,user_id${isAdmin ? '' : `&user_id=eq.${currentUser.id}`}`),
        sb(`follow_ups?select=*,leads(student_name,phone)${isAdmin ? '' : `&assigned_to=eq.${currentUser.id}`}`),
        sb('courses?select=id,name'),
        sb('users?select=id,name,role,status'),
      ]);
      const today = new Date().toISOString().slice(0, 10);
      const totalLeads = leads.length;
      const registeredLeads = leads.filter((l) => l.status === 'Registered').length;
      const pendingFu = followUps.filter((f) => f.status === 'Pending');
      const todayFu = pendingFu.filter((f) => String(f.follow_up_date).slice(0, 10) === today).length;
      const overdueFu = pendingFu.filter((f) => String(f.follow_up_date).slice(0, 10) < today).length;

      const stageMap = {};
      const courseMap = {};
      leads.forEach((l) => {
        stageMap[l.status] = (stageMap[l.status] || 0) + 1;
        const cName = l.courses?.name || 'Unassigned';
        courseMap[cName] = (courseMap[cName] || 0) + 1;
      });

      return ok(res, {
        summary: {
          totalLeads,
          newEnquiries: leads.filter((l) => l.status === 'New').length,
          totalStudents: students.length,
          totalRegistrations: registeredLeads,
          inboundCalls: calls.filter((c) => c.direction === 'inbound').length,
          outboundCalls: calls.filter((c) => c.direction === 'outbound').length,
          pendingFollowUps: pendingFu.length,
          todayFollowUps: todayFu,
          overdueFollowUps: overdueFu,
          conversionRate: totalLeads ? Number(((registeredLeads / totalLeads) * 100).toFixed(1)) : 0,
        },
        charts: {
          dailyEnquiries: Object.entries(
            leads.reduce((a, l) => {
              const d = String(l.enquiry_date || '').slice(0, 10);
              if (d) a[d] = (a[d] || 0) + 1;
              return a;
            }, {})
          ).map(([date, count]) => ({ date, count })),
          weeklyCalls: [{ day: 'Total', inbound: calls.filter((c) => c.direction === 'inbound').length, outbound: calls.filter((c) => c.direction === 'outbound').length }],
          monthlyRegistrations: [],
          courseEnquiries: Object.entries(courseMap).map(([course, enquiries]) => ({ course, enquiries })),
          leadFunnel: Object.entries(stageMap).map(([stage, count]) => ({ stage, count })),
          telecallerPerformance: users.filter((u) => u.status === 'active').map((u) => ({
            id: u.id,
            name: u.name,
            total_leads: leads.filter((l) => l.assigned_to === u.id).length,
            conversions: leads.filter((l) => l.assigned_to === u.id && l.status === 'Registered').length,
            calls_made: calls.filter((c) => c.user_id === u.id).length,
          })),
        },
        recentEnquiries: leads.slice(0, 5).map((l) => ({ ...l, course_name: l.courses?.name || null })),
        upcomingFollowUps: pendingFu.slice(0, 5).map((f) => ({ ...f, contact_name: f.leads?.student_name || 'Contact' })),
        topTelecallers: users.filter((u) => u.status === 'active').slice(0, 5).map((u) => ({
          id: u.id,
          name: u.name,
          total_leads: leads.filter((l) => l.assigned_to === u.id).length,
          conversions: leads.filter((l) => l.assigned_to === u.id && l.status === 'Registered').length,
          calls_made: calls.filter((c) => c.user_id === u.id).length,
        })),
      });
    }

    if (path === '/dashboard/activity' && method === 'GET') {
      const rows = await sb('activities?select=*&order=created_at.desc&limit=10').catch(() => []);
      return ok(res, rows);
    }

    // Users & Telecallers
    if (path === '/users/telecallers' && method === 'GET') {
      const rows = await sb('users?status=eq.active&select=id,name,email,role,phone,status&order=name.asc');
      return ok(res, rows);
    }
    if (path === '/users' && method === 'GET') {
      if (!isAdmin) return fail(res, 'Admin only', 403);
      const rows = await sb('users?select=id,name,email,role,phone,status,last_login_at,created_at&order=created_at.desc');
      return ok(res, rows.map((u) => ({ ...u, assigned_leads: 0, registered_leads: 0, total_calls: 0 })));
    }
    if (path === '/users' && method === 'POST') {
      if (!isAdmin) return fail(res, 'Admin only', 403);
      const password_hash = await hashPassword(body.password || 'ChangeMe@123!');
      const [created] = await sb('users', {
        method: 'POST',
        body: { name: body.name, email: String(body.email).toLowerCase(), password_hash, role: body.role || 'telecaller', phone: body.phone || null, status: body.status || 'active' },
      });
      return ok(res, created, 'User created', 201);
    }

    // Courses
    if (path === '/courses' && method === 'GET') {
      const rows = await sb('courses?select=*&order=created_at.desc');
      return ok(res, rows);
    }
    if (path === '/courses' && method === 'POST') {
      if (!isAdmin) return fail(res, 'Admin only', 403);
      const [created] = await sb('courses', { method: 'POST', body });
      return ok(res, created, 'Course created', 201);
    }
    if (path.startsWith('/courses/') && method === 'PUT') {
      if (!isAdmin) return fail(res, 'Admin only', 403);
      const id = path.split('/')[2];
      const [updated] = await sb(`courses?id=eq.${id}`, { method: 'PATCH', body });
      return ok(res, updated, 'Course updated');
    }
    if (path.startsWith('/courses/') && method === 'DELETE') {
      if (!isAdmin) return fail(res, 'Admin only', 403);
      const id = path.split('/')[2];
      await sb(`courses?id=eq.${id}`, { method: 'DELETE' });
      return ok(res, null, 'Course deleted');
    }

    // Leads
    if (path === '/leads' && method === 'GET') {
      const filters = [];
      if (!isAdmin) filters.push(`assigned_to=eq.${currentUser.id}`);
      else if (q.get('assigned_to') && q.get('assigned_to') !== 'unassigned') filters.push(`assigned_to=eq.${q.get('assigned_to')}`);
      if (q.get('status')) filters.push(`status=eq.${encodeURIComponent(q.get('status'))}`);
      if (q.get('source')) filters.push(`source=eq.${encodeURIComponent(q.get('source'))}`);
      if (q.get('course_id')) filters.push(`course_id=eq.${q.get('course_id')}`);
      const rows = await sb(`leads?select=*,courses(name,code),users!leads_assigned_to_fkey(name)&order=created_at.desc&limit=100${filters.length ? `&${filters.join('&')}` : ''}`);
      const search = (q.get('search') || '').toLowerCase();
      const mapped = rows
        .map((l) => ({ ...l, course_name: l.courses?.name || null, assigned_name: l.users?.name || null }))
        .filter((l) => !search || `${l.student_name} ${l.phone} ${l.email || ''} ${l.lead_code}`.toLowerCase().includes(search));
      return ok(res, mapped, 'OK', 200, { page: 1, limit: 100, total: mapped.length, totalPages: 1 });
    }
    if (path === '/leads' && method === 'POST') {
      const [created] = await sb('leads', {
        method: 'POST',
        body: {
          lead_code: code('LD'),
          student_name: body.student_name,
          phone: body.phone,
          email: body.email || null,
          city: body.city || null,
          course_id: body.course_id || null,
          source: body.source || 'Website',
          status: body.status || 'New',
          priority: body.priority || 'Medium',
          assigned_to: isAdmin ? body.assigned_to || null : currentUser.id,
          enquiry_date: body.enquiry_date || new Date().toISOString().slice(0, 10),
          notes: body.notes || null,
          created_by: currentUser.id,
        },
      });
      return ok(res, created, 'Lead created', 201);
    }
    if (path.startsWith('/leads/') && method === 'GET' && !path.includes('export') && !path.includes('check-duplicate')) {
      const id = path.split('/')[2];
      const [lead] = await sb(`leads?id=eq.${id}&select=*,courses(name),users!leads_assigned_to_fkey(name)&limit=1`);
      if (!lead) return fail(res, 'Lead not found', 404);
      const calls = await sb(`calls?lead_id=eq.${id}&order=started_at.desc&limit=20`).catch(() => []);
      return ok(res, { ...lead, course_name: lead.courses?.name || null, assigned_name: lead.users?.name || null, calls, activities: [] });
    }
    if (path.startsWith('/leads/') && method === 'PUT') {
      const id = path.split('/')[2];
      const [updated] = await sb(`leads?id=eq.${id}`, {
        method: 'PATCH',
        body: {
          student_name: body.student_name,
          phone: body.phone,
          email: body.email || null,
          city: body.city || null,
          course_id: body.course_id || null,
          source: body.source,
          status: body.status,
          priority: body.priority,
          assigned_to: isAdmin ? body.assigned_to || null : undefined,
          notes: body.notes || null,
        },
      });
      return ok(res, updated, 'Lead updated');
    }
    if (path.startsWith('/leads/') && method === 'DELETE') {
      if (!isAdmin) return fail(res, 'Admin only', 403);
      const id = path.split('/')[2];
      await sb(`leads?id=eq.${id}`, { method: 'DELETE' });
      return ok(res, null, 'Lead deleted');
    }
    if (path === '/leads/check-duplicate' && method === 'GET') {
      const phone = q.get('phone') || '';
      const students = phone ? await sb(`students?phone=eq.${encodeURIComponent(phone)}&limit=1`) : [];
      return ok(res, { student: students[0] || null, leads: [] });
    }

    // Students
    if (path === '/students' && method === 'GET') {
      const rows = await sb('students?select=*&order=created_at.desc&limit=100');
      return ok(res, rows, 'OK', 200, { page: 1, total: rows.length, totalPages: 1 });
    }
    if (path === '/students' && method === 'POST') {
      const [created] = await sb('students', { method: 'POST', body: { ...body, student_code: code('ST'), created_by: currentUser.id } });
      return ok(res, created, 'Student created', 201);
    }

    // Calls
    if (path === '/calls/lookup' && method === 'GET') {
      const phone = q.get('phone') || '';
      const [students, leads, history] = await Promise.all([
        sb(`students?phone=eq.${encodeURIComponent(phone)}&limit=1`),
        sb(`leads?phone=eq.${encodeURIComponent(phone)}&order=created_at.desc&limit=1`),
        sb(`calls?phone_number=eq.${encodeURIComponent(phone)}&order=started_at.desc&limit=5`),
      ]);
      return ok(res, { found: Boolean(students.length || leads.length), phone, student: students[0] || null, lead: leads[0] || null, history });
    }
    if (path === '/calls' && method === 'GET') {
      const rows = await sb(`calls?select=*,users(name)&order=started_at.desc&limit=100${isAdmin ? '' : `&user_id=eq.${currentUser.id}`}`);
      return ok(res, rows.map((c) => ({ ...c, agent_name: c.users?.name || null })), 'OK', 200, {
        telephony: { provider: 'manual', mode: 'demo', configured: true },
      });
    }
    if (path === '/calls' && method === 'POST') {
      const [created] = await sb('calls', {
        method: 'POST',
        body: {
          call_code: code('CL'),
          direction: body.direction || 'outbound',
          lead_id: body.lead_id || null,
          user_id: currentUser.id,
          phone_number: body.phone_number,
          caller_name: body.caller_name || null,
          provider: 'manual',
          is_demo_mode: true,
          status: body.status || 'Completed',
          duration_seconds: Number(body.duration_seconds || 0),
          notes: body.notes || null,
          transcript: body.transcript || null,
        },
      });
      return ok(res, created, 'Call logged', 201);
    }
    if (path === '/calls/initiate' && method === 'POST') {
      const [created] = await sb('calls', {
        method: 'POST',
        body: {
          call_code: code('CL'),
          direction: 'outbound',
          lead_id: body.lead_id || null,
          user_id: currentUser.id,
          phone_number: body.phone_number,
          caller_name: body.caller_name || null,
          provider: 'manual',
          is_demo_mode: true,
          status: 'Initiated',
          notes: body.notes || null,
        },
      });
      return ok(res, { call: created }, 'Call initiated (device dialer / manual mode)', 201);
    }

    // Follow-ups
    if (path === '/followups' && method === 'GET') {
      const rows = await sb(`follow_ups?select=*,leads(student_name,phone),users!follow_ups_assigned_to_fkey(name)&order=follow_up_date.asc&limit=100${isAdmin ? '' : `&assigned_to=eq.${currentUser.id}`}`);
      const today = new Date().toISOString().slice(0, 10);
      const counts = {
        today: rows.filter((f) => f.status === 'Pending' && String(f.follow_up_date).slice(0, 10) === today).length,
        overdue: rows.filter((f) => f.status === 'Pending' && String(f.follow_up_date).slice(0, 10) < today).length,
        upcoming: rows.filter((f) => f.status === 'Pending' && String(f.follow_up_date).slice(0, 10) > today).length,
        completed: rows.filter((f) => f.status === 'Completed').length,
      };
      const bucket = q.get('bucket');
      const filtered = rows
        .map((f) => ({ ...f, contact_name: f.leads?.student_name || null, phone: f.leads?.phone || null, assigned_name: f.users?.name || null }))
        .filter((f) => {
          const d = String(f.follow_up_date).slice(0, 10);
          if (bucket === 'today') return f.status === 'Pending' && d === today;
          if (bucket === 'overdue') return f.status === 'Pending' && d < today;
          if (bucket === 'upcoming') return f.status === 'Pending' && d > today;
          if (bucket === 'completed') return f.status === 'Completed';
          return true;
        });
      return ok(res, filtered, 'OK', 200, { counts });
    }
    if (path === '/followups' && method === 'POST') {
      const [created] = await sb('follow_ups', {
        method: 'POST',
        body: {
          lead_id: body.lead_id || null,
          assigned_to: isAdmin ? body.assigned_to || currentUser.id : currentUser.id,
          follow_up_date: body.follow_up_date,
          follow_up_time: body.follow_up_time,
          priority: body.priority || 'Medium',
          status: body.status || 'Pending',
          notes: body.notes || null,
          created_by: currentUser.id,
        },
      });
      return ok(res, created, 'Follow-up scheduled', 201);
    }
    if (path.startsWith('/followups/') && method === 'PUT') {
      const id = path.split('/')[2];
      const [updated] = await sb(`follow_ups?id=eq.${id}`, {
        method: 'PATCH',
        body: {
          follow_up_date: body.follow_up_date,
          follow_up_time: body.follow_up_time,
          priority: body.priority,
          status: body.status,
          notes: body.notes || null,
          completed_at: body.status === 'Completed' ? new Date().toISOString() : null,
        },
      });
      return ok(res, updated, 'Follow-up updated');
    }

    // Payments / Documents / Registrations stubs for safe UI load
    if (path === '/payments' && method === 'GET') return ok(res, [], 'OK', 200, { totalCollected: 0, paymentCount: 0 });
    if (path === '/documents' && method === 'GET') return ok(res, []);
    if (path === '/registrations' && method === 'GET') return ok(res, []);

    // Settings
    if (path === '/settings' && method === 'GET') {
      return ok(res, {
        environment: 'production (Vercel + Supabase)',
        database: { connected: true, name: 'educall-crm (Supabase PostgreSQL)', host: SUPABASE_URL },
        ai: { configured: Boolean(GEMINI_API_KEY), model: GEMINI_MODEL },
        telephony: { provider: 'manual', mode: 'demo', configured: true },
        uploads: { maxMb: 25, allowedTypes: ['JPG', 'PNG', 'WEBP', 'PDF', 'MP3', 'WAV', 'WEBM'] },
      });
    }

    // AI Assistant (Gemini)
    if (path === '/ai/status' && method === 'GET') {
      return ok(res, { configured: Boolean(GEMINI_API_KEY), model: GEMINI_MODEL, history: [] });
    }
    if (path === '/ai/lead-analysis' && method === 'POST') {
      const [lead] = await sb(`leads?id=eq.${body.lead_id}&select=*,courses(name,duration)&limit=1`);
      if (!lead) return fail(res, 'Lead not found', 404);
      const raw = await callGemini(`Analyze this education CRM lead and return JSON ONLY with keys suggested_priority, interest_level, reasoning, recommended_next_action, key_risks (array). LEAD: ${JSON.stringify(lead)}`);
      return ok(res, parseJsonBlock(raw) || { suggested_priority: lead.priority, interest_level: 'Medium', reasoning: raw, recommended_next_action: 'Call the student to follow up.', key_risks: [] });
    }
    if (path === '/ai/call-summary' && method === 'POST') {
      const raw = await callGemini(`Summarize ONLY this call transcript. Return JSON ONLY with keys summary, student_requirements (array), interested_course, sentiment, follow_up_suggestions (array). TRANSCRIPT: ${body.transcript}`);
      return ok(res, parseJsonBlock(raw) || { summary: raw, student_requirements: [], interested_course: 'Not mentioned', sentiment: 'Neutral', follow_up_suggestions: [] });
    }
    if (path === '/ai/followup-message' && method === 'POST') {
      const [lead] = await sb(`leads?id=eq.${body.lead_id}&select=*,courses(name)&limit=1`);
      if (!lead) return fail(res, 'Lead not found', 404);
      const raw = await callGemini(`Write a ${body.tone || 'professional'} ${body.channel || 'whatsapp'} follow-up message for this lead. Return JSON ONLY with keys subject, message, call_to_action. LEAD: ${JSON.stringify(lead)}`);
      return ok(res, parseJsonBlock(raw) || { subject: '', message: raw, call_to_action: 'Reply to schedule a call.' });
    }
    if (path === '/ai/assistant' && method === 'POST') {
      const leads = await sb('leads?select=status,source');
      const raw = await callGemini(`Answer strictly using this CRM summary: ${JSON.stringify({ totalLeads: leads.length, leads })}. Question: ${body.question}`);
      return ok(res, { answer: raw, disclaimer: 'Advisory insight based on authorized Supabase CRM data.' });
    }

    // Reports
    if (path === '/reports' && method === 'GET') {
      const [leads, calls] = await Promise.all([sb('leads?select=source,status'), sb('calls?select=id')]);
      const sourceMap = {};
      leads.forEach((l) => {
        if (!sourceMap[l.source]) sourceMap[l.source] = { source: l.source, count: 0, registered: 0 };
        sourceMap[l.source].count += 1;
        if (l.status === 'Registered') sourceMap[l.source].registered += 1;
      });
      return ok(res, {
        summary: {
          totalEnquiries: leads.length,
          convertedLeads: leads.filter((l) => l.status === 'Registered').length,
          conversionRate: leads.length ? Number(((leads.filter((l) => l.status === 'Registered').length / leads.length) * 100).toFixed(1)) : 0,
          totalCalls: calls.length,
          totalRegistrations: leads.filter((l) => l.status === 'Registered').length,
          totalRevenue: 0,
        },
        leadSources: Object.values(sourceMap),
        courseRegistrations: [],
        telecallerPerformance: [],
      });
    }

    return fail(res, `API route not found: ${method} /api${path}`, 404);
  } catch (err) {
    console.error('[VercelAPI]', err);
    return fail(res, err.message || 'Internal server error', err.status || 500);
  }
};
