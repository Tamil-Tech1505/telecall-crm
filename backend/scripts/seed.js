const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const { pool, query } = require('../config/db');
const { generateCode } = require('../utils/codes');

async function seed() {
  console.log('Starting EDUCALL CRM database seed...');

  const adminName = process.env.ADMIN_NAME || 'System Administrator';
  const adminEmail = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  const adminPassword = process.env.ADMIN_PASSWORD || '';

  if (!adminEmail || !adminPassword) {
    console.error('Missing ADMIN_EMAIL or ADMIN_PASSWORD in backend/.env. Aborting seed.');
    process.exit(1);
  }

  const adminHash = await bcrypt.hash(adminPassword, 12);
  await query(
    `INSERT INTO users (name, email, password_hash, role, phone, status)
     VALUES (?, ?, ?, 'admin', '+91 9000000001', 'active')
     ON DUPLICATE KEY UPDATE name = VALUES(name), status = 'active'`,
    [adminName, adminEmail, adminHash]
  );

  const [adminRow] = await query('SELECT id FROM users WHERE email = ? LIMIT 1', [adminEmail]);
  console.log(`Admin account ensured: ${adminEmail}`);

  // Ensure default courses
  const courses = [
    ['Full-Stack Web Development', 'FSWD-101', 'End-to-end web development with React, Node.js, Express and MySQL.', '6 Months', 45000, 'online'],
    ['Data Science & AI', 'DSAI-201', 'Python, statistics, ML, deep learning and applied generative AI.', '8 Months', 60000, 'hybrid'],
    ['Digital Marketing Mastery', 'DMM-102', 'SEO, SEM, paid social, analytics and conversion optimization.', '3 Months', 25000, 'online'],
    ['Cloud & DevOps Engineering', 'CDEV-301', 'Docker, Kubernetes, CI/CD pipelines and cloud infrastructure.', '5 Months', 52000, 'hybrid'],
    ['UI/UX Product Design', 'UIUX-103', 'Research, wireframing, Figma design systems and prototyping.', '4 Months', 32000, 'offline'],
  ];

  for (const [name, code, description, duration, fee, mode] of courses) {
    await query(
      `INSERT INTO courses (name, code, description, duration, fee, mode, status)
       VALUES (?, ?, ?, ?, ?, ?, 'active')
       ON DUPLICATE KEY UPDATE name = VALUES(name), fee = VALUES(fee)`,
      [name, code, description, duration, fee, mode]
    );
  }

  // Ensure telephony providers
  await query(
    `INSERT INTO telephony_providers (provider_key, display_name, is_active, mode, webhook_secret_configured)
     VALUES ('manual', 'Manual / Demo Call Logger', 1, 'demo', 0),
            ('generic_webhook', 'Generic Webhook Provider', 0, 'live', 0)
     ON DUPLICATE KEY UPDATE display_name = VALUES(display_name)`
  );

  if (process.env.SEED_DEMO_DATA === 'true') {
    const tcPassword = process.env.DEMO_TELECALLER_PASSWORD || 'Telecaller@123!';
    const tcHash = await bcrypt.hash(tcPassword, 12);
    const telecallers = [
      ['Ananya Sharma', 'ananya@educall.local', '+91 9811100001'],
      ['Rohan Mehta', 'rohan@educall.local', '+91 9811100002'],
    ];

    const tcIds = [];
    for (const [name, email, phone] of telecallers) {
      await query(
        `INSERT INTO users (name, email, password_hash, role, phone, status)
         VALUES (?, ?, ?, 'telecaller', ?, 'active')
         ON DUPLICATE KEY UPDATE name = VALUES(name)`,
        [name, email, tcHash, phone]
      );
      const [row] = await query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
      tcIds.push(row.id);
    }

    const courseRows = await query('SELECT id, name, duration, fee FROM courses ORDER BY id ASC');
    const [existingLeads] = await query('SELECT COUNT(*) AS cnt FROM leads');

    if (Number(existingLeads.cnt) === 0 && courseRows.length > 0) {
      const sampleLeads = [
        ['Aarav Patel', '+919820010001', 'aarav.patel@example.com', 'Mumbai', 'Website', 'New', 'High', 0],
        ['Priya Nair', '+919820010002', 'priya.nair@example.com', 'Kochi', 'Instagram', 'Interested', 'Urgent', 0],
        ['Kabir Verma', '+919820010003', 'kabir.verma@example.com', 'Delhi', 'Google Ads', 'Follow-up', 'High', 1],
        ['Meera Iyer', '+919820010004', 'meera.iyer@example.com', 'Chennai', 'WhatsApp', 'Contacted', 'Medium', 1],
        ['Siddharth Rao', '+919820010005', 'siddharth.rao@example.com', 'Bengaluru', 'Referral', 'Registered', 'High', 0],
        ['Neha Gupta', '+919820010006', 'neha.gupta@example.com', 'Pune', 'Facebook', 'Follow-up', 'Medium', 1],
      ];

      for (let i = 0; i < sampleLeads.length; i++) {
        const [name, phone, email, city, source, status, priority, tcIdx] = sampleLeads[i];
        const course = courseRows[i % courseRows.length];
        const leadRes = await query(
          `INSERT INTO leads (lead_code, student_name, phone, email, city, course_id, source, status, priority, assigned_to, enquiry_date, notes, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, DATE_SUB(CURDATE(), INTERVAL ? DAY), ?, ?)`,
          [
            generateCode('LD'),
            name,
            phone,
            email,
            city,
            course.id,
            source,
            status,
            priority,
            tcIds[tcIdx] || adminRow.id,
            i,
            `Enquired about ${course.name} batch schedule and placement support.`,
            adminRow.id,
          ]
        );

        await query(
          `INSERT INTO calls (call_code, direction, lead_id, user_id, phone_number, caller_name, provider, is_demo_mode, status, duration_seconds, notes, started_at)
           VALUES (?, ?, ?, ?, ?, ?, 'manual', 1, 'Completed', ?, ?, DATE_SUB(NOW(), INTERVAL ? HOUR))`,
          [
            generateCode('CL'),
            i % 2 === 0 ? 'outbound' : 'inbound',
            leadRes.insertId,
            tcIds[tcIdx] || adminRow.id,
            phone,
            name,
            120 + i * 45,
            `Discussed ${course.name} syllabus and fee plan.`,
            (i + 1) * 4,
          ]
        );

        if (status === 'Follow-up' || status === 'Interested') {
          await query(
            `INSERT INTO follow_ups (lead_id, assigned_to, follow_up_date, follow_up_time, priority, status, notes, created_by)
             VALUES (?, ?, CURDATE(), ?, ?, 'Pending', ?, ?)`,
            [
              leadRes.insertId,
              tcIds[tcIdx] || adminRow.id,
              `${String(10 + i).padStart(2, '0')}:30:00`,
              priority,
              'Share brochure and confirm demo session slot.',
              adminRow.id,
            ]
          );
        }

        if (status === 'Registered') {
          const stRes = await query(
            `INSERT INTO students (student_code, full_name, phone, email, city, qualification, created_by)
             VALUES (?, ?, ?, ?, ?, 'B.Tech', ?)`,
            [generateCode('ST'), name, phone, email, city, adminRow.id]
          );
          await query('UPDATE leads SET student_id = ? WHERE id = ?', [stRes.insertId, leadRes.insertId]);

          const netFee = Number(course.fee) - 5000;
          const paid = 20000;
          const regRes = await query(
            `INSERT INTO registrations (registration_number, student_id, lead_id, course_id, batch, course_duration, registration_date, course_fee, discount, net_fee, amount_paid, remaining_amount, payment_status, status, created_by)
             VALUES (?, ?, ?, ?, 'Weekday Cohort A', ?, CURDATE(), ?, 5000, ?, ?, ?, 'Partial', 'Approved', ?)`,
            [
              generateCode('REG'),
              stRes.insertId,
              leadRes.insertId,
              course.id,
              course.duration,
              course.fee,
              netFee,
              paid,
              netFee - paid,
              adminRow.id,
            ]
          );

          await query(
            `INSERT INTO payments (receipt_number, registration_id, student_id, amount, payment_type, payment_method, reference_number, payment_date, recorded_by)
             VALUES (?, ?, ?, ?, 'registration_fee', 'UPI', 'UPI-DEMO-1001', CURDATE(), ?)`,
            [generateCode('RCP'), regRes.insertId, stRes.insertId, paid, adminRow.id]
          );
        }
      }
      console.log('Sample leads, calls, follow-ups, registration, and payment seeded.');
    }
  }

  console.log('Seed completed successfully.');
  await pool.end();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
