const { query } = require('../config/db');
const { sendSuccess, asyncHandler } = require('../utils/response');
const { toCsv } = require('../utils/csv');

const getReports = asyncHandler(async (req, res) => {
  const isAdmin = req.user.role === 'admin';
  const from = req.query.from || '2000-01-01';
  const to = req.query.to || '2099-12-31';

  const leadFilter = isAdmin ? '' : 'AND l.assigned_to = ?';
  const leadParams = isAdmin ? [from, to] : [from, to, req.user.id];

  const regFilter = isAdmin ? '' : 'AND r.created_by = ?';
  const regParams = isAdmin ? [from, to] : [from, to, req.user.id];

  const callFilter = isAdmin ? '' : 'AND c.user_id = ?';
  const callParams = isAdmin ? [from, to] : [from, to, req.user.id];

  const fuFilter = isAdmin ? '' : 'AND f.assigned_to = ?';
  const fuParams = isAdmin ? [from, to] : [from, to, req.user.id];

  const [
    [summary],
    leadSources,
    courseRegistrations,
    telecallerPerformance,
    monthlyRevenue,
    followUpBreakdown,
  ] = await Promise.all([
    query(
      `SELECT
         (SELECT COUNT(*) FROM leads l WHERE l.enquiry_date BETWEEN ? AND ? ${leadFilter}) AS total_enquiries,
         (SELECT COUNT(*) FROM leads l WHERE l.enquiry_date BETWEEN ? AND ? AND l.status = 'Registered' ${leadFilter}) AS converted_leads,
         (SELECT COUNT(*) FROM calls c WHERE DATE(c.started_at) BETWEEN ? AND ? ${callFilter}) AS total_calls,
         (SELECT COUNT(*) FROM registrations r WHERE r.registration_date BETWEEN ? AND ? ${regFilter}) AS total_registrations,
         (SELECT COALESCE(SUM(p.amount), 0) FROM payments p JOIN registrations r ON r.id = p.registration_id WHERE p.payment_date BETWEEN ? AND ? ${regFilter}) AS total_revenue`,
      [...leadParams, ...leadParams, ...callParams, ...regParams, ...regParams]
    ),
    query(
      `SELECT l.source, COUNT(*) AS count,
              SUM(CASE WHEN l.status = 'Registered' THEN 1 ELSE 0 END) AS registered
       FROM leads l
       WHERE l.enquiry_date BETWEEN ? AND ? ${leadFilter}
       GROUP BY l.source
       ORDER BY count DESC`,
      leadParams
    ),
    query(
      `SELECT c.name AS course, c.code, COUNT(r.id) AS registrations,
              COALESCE(SUM(r.net_fee), 0) AS expected_revenue,
              COALESCE(SUM(r.amount_paid), 0) AS collected_revenue
       FROM courses c
       LEFT JOIN registrations r ON r.course_id = c.id AND r.registration_date BETWEEN ? AND ? ${regFilter}
       GROUP BY c.id, c.name, c.code
       ORDER BY registrations DESC`,
      regParams
    ),
    query(
      `SELECT u.id, u.name, u.role,
              COUNT(DISTINCT l.id) AS leads_assigned,
              COUNT(DISTINCT CASE WHEN l.status = 'Registered' THEN l.id END) AS registrations,
              COUNT(DISTINCT c.id) AS calls_logged,
              COUNT(DISTINCT CASE WHEN f.status = 'Completed' THEN f.id END) AS followups_completed
       FROM users u
       LEFT JOIN leads l ON l.assigned_to = u.id AND l.enquiry_date BETWEEN ? AND ?
       LEFT JOIN calls c ON c.user_id = u.id AND DATE(c.started_at) BETWEEN ? AND ?
       LEFT JOIN follow_ups f ON f.assigned_to = u.id AND f.follow_up_date BETWEEN ? AND ?
       WHERE u.status = 'active' ${isAdmin ? '' : 'AND u.id = ?'}
       GROUP BY u.id, u.name, u.role
       ORDER BY registrations DESC, calls_logged DESC`,
      isAdmin ? [from, to, from, to, from, to] : [from, to, from, to, from, to, req.user.id]
    ),
    query(
      `SELECT DATE_FORMAT(p.payment_date, '%Y-%m') AS month,
              COUNT(*) AS transactions,
              COALESCE(SUM(p.amount), 0) AS collected
       FROM payments p
       JOIN registrations r ON r.id = p.registration_id
       WHERE p.payment_date BETWEEN ? AND ? ${regFilter}
       GROUP BY DATE_FORMAT(p.payment_date, '%Y-%m')
       ORDER BY month ASC`,
      regParams
    ),
    query(
      `SELECT f.status, COUNT(*) AS count
       FROM follow_ups f
       WHERE f.follow_up_date BETWEEN ? AND ? ${fuFilter}
       GROUP BY f.status`,
      fuParams
    ),
  ]);

  const totalEnq = Number(summary?.total_enquiries || 0);
  const converted = Number(summary?.converted_leads || 0);

  return sendSuccess(res, {
    range: { from, to },
    summary: {
      totalEnquiries: totalEnq,
      convertedLeads: converted,
      conversionRate: totalEnq > 0 ? Number(((converted / totalEnq) * 100).toFixed(1)) : 0,
      totalCalls: Number(summary?.total_calls || 0),
      totalRegistrations: Number(summary?.total_registrations || 0),
      totalRevenue: Number(summary?.total_revenue || 0),
    },
    leadSources,
    courseRegistrations,
    telecallerPerformance,
    monthlyRevenue,
    followUpBreakdown,
  });
});

const exportReportCsv = asyncHandler(async (req, res) => {
  const type = req.query.type || 'telecallers';
  const from = req.query.from || '2000-01-01';
  const to = req.query.to || '2099-12-31';
  const isAdmin = req.user.role === 'admin';

  let csv = '';
  let filename = `educall-report-${type}.csv`;

  if (type === 'courses') {
    const rows = await query(
      `SELECT c.name AS course, c.code, COUNT(r.id) AS registrations,
              COALESCE(SUM(r.net_fee), 0) AS expected_revenue,
              COALESCE(SUM(r.amount_paid), 0) AS collected_revenue
       FROM courses c
       LEFT JOIN registrations r ON r.course_id = c.id AND r.registration_date BETWEEN ? AND ?
       GROUP BY c.id, c.name, c.code
       ORDER BY registrations DESC`,
      [from, to]
    );
    csv = toCsv(
      [
        { key: 'course', label: 'Course' },
        { key: 'code', label: 'Code' },
        { key: 'registrations', label: 'Registrations' },
        { key: 'expected_revenue', label: 'Expected Revenue' },
        { key: 'collected_revenue', label: 'Collected Revenue' },
      ],
      rows
    );
  } else {
    const rows = await query(
      `SELECT u.name, u.role,
              COUNT(DISTINCT l.id) AS leads_assigned,
              COUNT(DISTINCT CASE WHEN l.status = 'Registered' THEN l.id END) AS registrations,
              COUNT(DISTINCT c.id) AS calls_logged
       FROM users u
       LEFT JOIN leads l ON l.assigned_to = u.id AND l.enquiry_date BETWEEN ? AND ?
       LEFT JOIN calls c ON c.user_id = u.id AND DATE(c.started_at) BETWEEN ? AND ?
       WHERE u.status = 'active' ${isAdmin ? '' : 'AND u.id = ?'}
       GROUP BY u.id, u.name, u.role
       ORDER BY registrations DESC`,
      isAdmin ? [from, to, from, to] : [from, to, from, to, req.user.id]
    );
    csv = toCsv(
      [
        { key: 'name', label: 'Telecaller' },
        { key: 'role', label: 'Role' },
        { key: 'leads_assigned', label: 'Leads Assigned' },
        { key: 'registrations', label: 'Registrations' },
        { key: 'calls_logged', label: 'Calls Logged' },
      ],
      rows
    );
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.status(200).send(csv);
});

module.exports = { getReports, exportReportCsv };
