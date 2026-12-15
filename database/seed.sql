-- EDUCALL CRM - Reference & Sample Seed Data
-- Note: User accounts with bcrypt-hashed passwords are created via:
--   npm run seed   (inside backend/)
-- Configure ADMIN_EMAIL / ADMIN_PASSWORD in backend/.env before running the seed script.

USE educall_crm;

-- Sample Courses
INSERT INTO courses (name, code, description, duration, fee, mode, status)
VALUES
  ('Full-Stack Web Development', 'FSWD-101', 'End-to-end modern web development covering React, Node.js, Express, MySQL and deployment.', '6 Months', 45000.00, 'online', 'active'),
  ('Data Science & AI', 'DSAI-201', 'Python, statistics, machine learning, deep learning and applied generative AI projects.', '8 Months', 60000.00, 'hybrid', 'active'),
  ('Digital Marketing Mastery', 'DMM-102', 'SEO, SEM, social media performance marketing, analytics and conversion optimization.', '3 Months', 25000.00, 'online', 'active'),
  ('Cloud & DevOps Engineering', 'CDEV-301', 'Docker, Kubernetes, CI/CD, Linux administration and cloud architecture fundamentals.', '5 Months', 52000.00, 'hybrid', 'active'),
  ('UI/UX Product Design', 'UIUX-103', 'User research, wireframing, Figma design systems, prototyping and usability testing.', '4 Months', 32000.00, 'offline', 'active')
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  description = VALUES(description),
  duration = VALUES(duration),
  fee = VALUES(fee),
  mode = VALUES(mode),
  status = VALUES(status);

-- Telephony Provider Registry (unconfigured by default, demo/manual mode active)
INSERT INTO telephony_providers (provider_key, display_name, is_active, mode, api_base_url, webhook_secret_configured, config_json)
VALUES
  ('manual', 'Manual / Demo Call Logger', 1, 'demo', NULL, 0, JSON_OBJECT('description', 'Built-in manual logging and demo call mode. No external telephony connection.')),
  ('generic_webhook', 'Generic Webhook Provider', 0, 'live', NULL, 0, JSON_OBJECT('description', 'Configure API credentials and webhook secret via environment variables to enable live telephony.'))
ON DUPLICATE KEY UPDATE
  display_name = VALUES(display_name);
