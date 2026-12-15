const { query } = require('../config/db');
const { sendSuccess, asyncHandler } = require('../utils/response');

const getStats = asyncHandler(async (req, res) => {
  const isAdmin = req.user.role === 'admin';
  const userId = req.user.id;

  const leadScope = isAdmin ? '' : 'WHERE assigned_to = ?';
  const leadParams = isAdmin ? [] : [userId];

  const callScope = isAdmin ? '' : 'WHERE user_id = ?';
  const callParams = isAdmin ? [] : [userId];

  const fuScope = isAdmin ? '' : 'AND assigned_to = ?';
  const fuParams = isAdmin ? [] : [userId];

  const regScope = isAdmin ? '' : 'WHERE created_by = ?';
  const regParams = isAdmin ? [] : [userId];

  const [
    [leadCounts],
    [studentCounts],
    [regCounts],
    [callCounts],
    [followUpCounts],
    dailyEnquiries,
    weeklyCalls,
    monthlyRegistrations,
    courseEnquiries,
    funnelRows,
    telecallerPerf,
    recentEnquiries,
    recentRegistrations,
    upcomingFollowUps,
  ] = await Promise.all([
    query(
      `SELECT
         COUNT(*) AS total_leads,
         SUM(CASE WHEN status = 'New' THEN 1 ELSE 0 END) AS new_enquiries,
         SUM(CASE WHEN status = 'Registered' THEN 1 ELSE 0 END) AS registered_leads
       FROM leads ${leadScope}`,
      leadParams
    ),
    query(`SELECT COUNT(*) AS total_students FROM students`),
    query(
      `SELECT
         COUNT(*) AS total_registrations,
         COALESCE(SUM(amount_paid), 0) AS total_revenue,
         COALESCE(SUM(remaining_amount), 0) AS pending_revenue
       FROM registrations ${regScope}`,
      regParams
    ),
    query(
      `SELECT
         SUM(CASE WHEN direction = 'inbound' THEN 1 ELSE 0 END) AS inbound_calls,
         SUM(CASE WHEN direction = 'outbound' THEN 1 ELSE 0 END) AS outbound_calls
       FROM calls ${callScope}`,
      callParams
    ),
    query(
      `SELECT
         SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending_followups,
         SUM(CASE WHEN status = 'Pending' AND follow_up_date = CURDATE() THEN 1 ELSE 0 END) AS today_followups,
         SUM(CASE WHEN status = 'Pending' AND follow_up_date < CURDATE() THEN 1 ELSE 0 END) AS overdue_followups
       FROM follow_ups
       WHERE 1=1 ${fuScope}`,
      fuParams
    ),
    query(
      `SELECT DATE_FORMAT(enquiry_date, '%Y-%m-%d') AS date, COUNT(*) AS count
       FROM leads
       WHERE enquiry_date >= DATE_SUB(CURDATE(), INTERVAL 13 DAY)
       ${isAdmin ? '' : 'AND assigned_to = ?'}
       GROUP BY DATE_FORMAT(enquiry_date, '%Y-%m-%d')
       ORDER BY date ASC`,
      leadParams
    ),
    query(
      `SELECT DATE_FORMAT(started_at, '%a') AS day,
              DATE_FORMAT(started_at, '%Y-%m-%d') AS date,
              SUM(CASE WHEN direction = 'inbound' THEN 1 ELSE 0 END) AS inbound,
              SUM(CASE WHEN direction = 'outbound' THEN 1 ELSE 0 END) AS outbound
       FROM calls
       WHERE started_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
       ${isAdmin ? '' : 'AND user_id = ?'}
       GROUP BY DATE_FORMAT(started_at, '%Y-%m-%d'), DATE_FORMAT(started_at, '%a')
       ORDER BY date ASC`,
      callParams
    ),
    query(
      `SELECT DATE_FORMAT(registration_date, '%b %Y') AS month,
              DATE_FORMAT(registration_date, '%Y-%m') AS sort_key,
              COUNT(*) AS count,
              COALESCE(SUM(amount_paid), 0) AS revenue
       FROM registrations
       WHERE registration_date >= DATE_SUB(CURDATE(), INTERVAL 5 MONTH)
       ${isAdmin ? '' : 'AND created_by = ?'}
       GROUP BY DATE_FORMAT(registration_date, '%Y-%m'), DATE_FORMAT(registration_date, '%b %Y')
       ORDER BY sort_key ASC`,
      regParams
    ),
    query(
      `SELECT COALESCE(c.name, 'Unassigned Course') AS course, COUNT(*) AS enquiries
       FROM leads l
       LEFT JOIN courses c ON c.id = l.course_id
       ${isAdmin ? '' : 'WHERE l.assigned_to = ?'}
       GROUP BY COALESCE(c.name, 'Unassigned Course')
       ORDER BY enquiries DESC
       LIMIT 6`,
      leadParams
    ),
    query(
      `SELECT status AS stage, COUNT(*) AS count
       FROM leads ${leadScope}
       GROUP BY status`,
      leadParams
    ),
    query(
      `SELECT u.id, u.name,
              COUNT(DISTINCT l.id) AS total_leads,
              COUNT(DISTINCT CASE WHEN l.status = 'Registered' THEN l.id END) AS conversions,
              COUNT(DISTINCT c.id) AS calls_made
       FROM users u
       LEFT JOIN leads l ON l.assigned_to = u.id
       LEFT JOIN calls c ON c.user_id = u.id
       WHERE u.role IN ('telecaller', 'admin') AND u.status = 'active'
       ${isAdmin ? '' : 'AND u.id = ?'}
       GROUP BY u.id, u.name
       ORDER BY conversions DESC, calls_made DESC
       LIMIT 6`,
      isAdmin ? [] : [userId]
    ),
    query(
      `SELECT l.id, l.lead_code, l.student_name, l.phone, l.source, l.status, l.priority, l.enquiry_date,
              c.name AS course_name, u.name AS assigned_name
       FROM leads l
       LEFT JOIN courses c ON c.id = l.course_id
       LEFT JOIN users u ON u.id = l.assigned_to
       ${isAdmin ? '' : 'WHERE l.assigned_to = ?'}
       ORDER BY l.created_at DESC
       LIMIT 5`,
      leadParams
    ),
    query(
      `SELECT r.id, r.registration_number, r.status, r.payment_status, r.amount_paid, r.net_fee, r.registration_date,
              s.full_name AS student_name, c.name AS course_name
       FROM registrations r
       JOIN students s ON s.id = r.student_id
       JOIN courses c ON c.id = r.course_id
       ${isAdmin ? '' : 'WHERE r.created_by = ?'}
       ORDER BY r.created_at DESC
       LIMIT 5`,
      regParams
    ),
    query(
      `SELECT f.id, f.follow_up_date, f.follow_up_time, f.priority, f.status, f.notes,
              COALESCE(l.student_name, s.full_name) AS contact_name,
              COALESCE(l.phone, s.phone) AS phone,
              u.name AS assigned_name
       FROM follow_ups f
       LEFT JOIN leads l ON l.id = f.lead_id
       LEFT JOIN students s ON s.id = f.student_id
       LEFT JOIN users u ON u.id = f.assigned_to
       WHERE f.status = 'Pending' ${fuScope}
       ORDER BY f.follow_up_date ASC, f.follow_up_time ASC
       LIMIT 6`,
      fuParams
    ),
  ]);

  const totalLeads = Number(leadCounts?.total_leads || 0);
  const registeredLeads = Number(leadCounts?.registered_leads || 0);
  const conversionRate = totalLeads > 0 ? Number(((registeredLeads / totalLeads) * 100).toFixed(1)) : 0;

  return sendSuccess(res, {
    summary: {
      totalLeads,
      newEnquiries: Number(leadCounts?.new_enquiries || 0),
      totalStudents: Number(studentCounts?.total_students || 0),
      totalRegistrations: Number(regCounts?.total_registrations || 0),
      inboundCalls: Number(callCounts?.inbound_calls || 0),
      outboundCalls: Number(callCounts?.outbound_calls || 0),
      pendingFollowUps: Number(followUpCounts?.pending_followups || 0),
      todayFollowUps: Number(followUpCounts?.today_followups || 0),
      overdueFollowUps: Number(followUpCounts?.overdue_followups || 0),
      conversionRate,
      totalRevenue: Number(regCounts?.total_revenue || 0),
      pendingRevenue: Number(regCounts?.pending_revenue || 0),
    },
    charts: {
      dailyEnquiries,
      weeklyCalls,
      monthlyRegistrations,
      courseEnquiries,
      leadFunnel: funnelRows,
      telecallerPerformance: telecallerPerf,
    },
    recentEnquiries,
    recentRegistrations,
    upcomingFollowUps,
    topTelecallers: telecallerPerf.slice(0, 5),
  });
});

const getActivity = asyncHandler(async (req, res) => {
  const isAdmin = req.user.role === 'admin';
  const limit = Math.min(Number(req.query.limit) || 15, 50);

  const rows = await query(
    `SELECT a.id, a.entity_type, a.entity_id, a.action, a.description, a.created_at, u.name AS user_name
     FROM activities a
     LEFT JOIN users u ON u.id = a.user_id
     ${isAdmin ? '' : 'WHERE a.user_id = ?'}
     ORDER BY a.created_at DESC
     LIMIT ?`,
    isAdmin ? [limit] : [req.user.id, limit]
  );

  return sendSuccess(res, rows);
});

module.exports = { getStats, getActivity };
