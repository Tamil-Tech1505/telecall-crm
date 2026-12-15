-- EDUCALL CRM - Normalized MySQL Relational Schema
-- Engine: InnoDB, Charset: utf8mb4

CREATE DATABASE IF NOT EXISTS educall_crm
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE educall_crm;

SET FOREIGN_KEY_CHECKS = 0;

-- 1. users
CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(191) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'telecaller') NOT NULL DEFAULT 'telecaller',
  phone VARCHAR(30) NULL,
  status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  avatar_url VARCHAR(500) NULL,
  last_login_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_role_status (role, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. courses
CREATE TABLE IF NOT EXISTS courses (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  code VARCHAR(40) NOT NULL,
  description TEXT NULL,
  duration VARCHAR(80) NOT NULL,
  fee DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  mode ENUM('online', 'offline', 'hybrid') NOT NULL DEFAULT 'online',
  status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_courses_code (code),
  KEY idx_courses_status (status),
  KEY idx_courses_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. students
CREATE TABLE IF NOT EXISTS students (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_code VARCHAR(40) NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  dob DATE NULL,
  gender ENUM('male', 'female', 'other', 'prefer_not_to_say') NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(191) NULL,
  address TEXT NULL,
  city VARCHAR(100) NULL,
  state VARCHAR(100) NULL,
  pin_code VARCHAR(20) NULL,
  qualification VARCHAR(120) NULL,
  institution_name VARCHAR(180) NULL,
  year_of_passing SMALLINT UNSIGNED NULL,
  notes TEXT NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_students_code (student_code),
  UNIQUE KEY uq_students_phone (phone),
  KEY idx_students_email (email),
  KEY idx_students_city (city),
  CONSTRAINT fk_students_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. leads
CREATE TABLE IF NOT EXISTS leads (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lead_code VARCHAR(40) NOT NULL,
  student_id INT UNSIGNED NULL,
  student_name VARCHAR(150) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(191) NULL,
  city VARCHAR(100) NULL,
  course_id INT UNSIGNED NULL,
  source ENUM('Website', 'WhatsApp', 'Facebook', 'Instagram', 'Google Ads', 'Walk-in', 'Referral', 'Other') NOT NULL DEFAULT 'Website',
  status ENUM('New', 'Contacted', 'Interested', 'Not Interested', 'Follow-up', 'Registered', 'Lost') NOT NULL DEFAULT 'New',
  priority ENUM('Low', 'Medium', 'High', 'Urgent') NOT NULL DEFAULT 'Medium',
  assigned_to INT UNSIGNED NULL,
  enquiry_date DATE NOT NULL,
  notes TEXT NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_leads_code (lead_code),
  KEY idx_leads_phone (phone),
  KEY idx_leads_status (status),
  KEY idx_leads_source (source),
  KEY idx_leads_assigned_to (assigned_to),
  KEY idx_leads_course_id (course_id),
  KEY idx_leads_enquiry_date (enquiry_date),
  KEY idx_leads_student_id (student_id),
  CONSTRAINT fk_leads_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE SET NULL,
  CONSTRAINT fk_leads_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL,
  CONSTRAINT fk_leads_assigned_to FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_leads_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. telephony_providers
CREATE TABLE IF NOT EXISTS telephony_providers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  provider_key VARCHAR(60) NOT NULL,
  display_name VARCHAR(120) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 0,
  mode ENUM('demo', 'live') NOT NULL DEFAULT 'demo',
  api_base_url VARCHAR(255) NULL,
  webhook_secret_configured TINYINT(1) NOT NULL DEFAULT 0,
  config_json JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_telephony_provider_key (provider_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. calls
CREATE TABLE IF NOT EXISTS calls (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  call_code VARCHAR(40) NOT NULL,
  direction ENUM('inbound', 'outbound') NOT NULL,
  lead_id INT UNSIGNED NULL,
  student_id INT UNSIGNED NULL,
  user_id INT UNSIGNED NULL,
  phone_number VARCHAR(30) NOT NULL,
  caller_name VARCHAR(150) NULL,
  provider VARCHAR(60) NOT NULL DEFAULT 'manual',
  provider_call_id VARCHAR(191) NULL,
  is_demo_mode TINYINT(1) NOT NULL DEFAULT 1,
  status ENUM('Initiated', 'Ringing', 'Answered', 'Busy', 'No Answer', 'Failed', 'Completed') NOT NULL DEFAULT 'Initiated',
  duration_seconds INT UNSIGNED NOT NULL DEFAULT 0,
  notes TEXT NULL,
  transcript TEXT NULL,
  recording_original_name VARCHAR(255) NULL,
  recording_stored_name VARCHAR(255) NULL,
  recording_mime_type VARCHAR(120) NULL,
  recording_size INT UNSIGNED NULL,
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ended_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_calls_code (call_code),
  KEY idx_calls_provider_call_id (provider, provider_call_id),
  KEY idx_calls_phone (phone_number),
  KEY idx_calls_direction_status (direction, status),
  KEY idx_calls_lead_id (lead_id),
  KEY idx_calls_student_id (student_id),
  KEY idx_calls_user_id (user_id),
  KEY idx_calls_started_at (started_at),
  CONSTRAINT fk_calls_lead FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE SET NULL,
  CONSTRAINT fk_calls_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE SET NULL,
  CONSTRAINT fk_calls_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. call_events
CREATE TABLE IF NOT EXISTS call_events (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  call_id INT UNSIGNED NOT NULL,
  event_type VARCHAR(80) NOT NULL,
  provider_event_id VARCHAR(191) NULL,
  payload_json JSON NULL,
  occurred_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_call_events_call_id (call_id),
  KEY idx_call_events_provider_event (provider_event_id),
  CONSTRAINT fk_call_events_call FOREIGN KEY (call_id) REFERENCES calls(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. follow_ups
CREATE TABLE IF NOT EXISTS follow_ups (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lead_id INT UNSIGNED NULL,
  student_id INT UNSIGNED NULL,
  assigned_to INT UNSIGNED NOT NULL,
  follow_up_date DATE NOT NULL,
  follow_up_time TIME NOT NULL,
  priority ENUM('Low', 'Medium', 'High', 'Urgent') NOT NULL DEFAULT 'Medium',
  status ENUM('Pending', 'Completed', 'Rescheduled', 'Cancelled') NOT NULL DEFAULT 'Pending',
  notes TEXT NULL,
  completed_at DATETIME NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_followups_date_status (follow_up_date, status),
  KEY idx_followups_assigned_to (assigned_to),
  KEY idx_followups_lead_id (lead_id),
  KEY idx_followups_student_id (student_id),
  CONSTRAINT fk_followups_lead FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE SET NULL,
  CONSTRAINT fk_followups_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE SET NULL,
  CONSTRAINT fk_followups_assigned_to FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_followups_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. registrations
CREATE TABLE IF NOT EXISTS registrations (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  registration_number VARCHAR(50) NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  lead_id INT UNSIGNED NULL,
  course_id INT UNSIGNED NOT NULL,
  batch VARCHAR(100) NULL,
  course_duration VARCHAR(80) NULL,
  registration_date DATE NOT NULL,
  course_fee DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  discount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  net_fee DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  amount_paid DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  remaining_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  payment_status ENUM('Unpaid', 'Partial', 'Paid') NOT NULL DEFAULT 'Unpaid',
  status ENUM('Draft', 'Submitted', 'Verified', 'Approved', 'Rejected') NOT NULL DEFAULT 'Draft',
  notes TEXT NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_registrations_number (registration_number),
  KEY idx_registrations_student_id (student_id),
  KEY idx_registrations_course_id (course_id),
  KEY idx_registrations_status (status),
  KEY idx_registrations_date (registration_date),
  KEY idx_registrations_created_by (created_by),
  CONSTRAINT fk_registrations_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT,
  CONSTRAINT fk_registrations_lead FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE SET NULL,
  CONSTRAINT fk_registrations_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE RESTRICT,
  CONSTRAINT fk_registrations_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. documents
CREATE TABLE IF NOT EXISTS documents (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id INT UNSIGNED NOT NULL,
  registration_id INT UNSIGNED NULL,
  doc_type ENUM('photo', 'id_proof', 'certificate', 'other') NOT NULL DEFAULT 'other',
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_size INT UNSIGNED NOT NULL,
  uploaded_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_documents_student_id (student_id),
  KEY idx_documents_registration_id (registration_id),
  CONSTRAINT fk_documents_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_documents_registration FOREIGN KEY (registration_id) REFERENCES registrations(id) ON DELETE SET NULL,
  CONSTRAINT fk_documents_uploaded_by FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. payments
CREATE TABLE IF NOT EXISTS payments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  receipt_number VARCHAR(50) NOT NULL,
  registration_id INT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  payment_type ENUM('registration_fee', 'course_fee', 'partial_payment', 'other') NOT NULL DEFAULT 'course_fee',
  payment_method ENUM('Cash', 'UPI', 'Bank Transfer', 'Card', 'Other') NOT NULL DEFAULT 'UPI',
  reference_number VARCHAR(120) NULL,
  payment_date DATE NOT NULL,
  notes TEXT NULL,
  recorded_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_payments_receipt (receipt_number),
  KEY idx_payments_registration_id (registration_id),
  KEY idx_payments_student_id (student_id),
  KEY idx_payments_date (payment_date),
  CONSTRAINT fk_payments_registration FOREIGN KEY (registration_id) REFERENCES registrations(id) ON DELETE RESTRICT,
  CONSTRAINT fk_payments_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT,
  CONSTRAINT fk_payments_recorded_by FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. activities
CREATE TABLE IF NOT EXISTS activities (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id INT UNSIGNED NOT NULL,
  action VARCHAR(80) NOT NULL,
  description VARCHAR(500) NOT NULL,
  meta_json JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_activities_entity (entity_type, entity_id),
  KEY idx_activities_user_id (user_id),
  KEY idx_activities_created_at (created_at),
  CONSTRAINT fk_activities_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. ai_summaries
CREATE TABLE IF NOT EXISTS ai_summaries (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,
  feature_type ENUM('call_summary', 'lead_analysis', 'followup_message', 'crm_assistant') NOT NULL,
  call_id INT UNSIGNED NULL,
  lead_id INT UNSIGNED NULL,
  prompt_excerpt TEXT NULL,
  result_json JSON NOT NULL,
  model_name VARCHAR(80) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ai_summaries_feature (feature_type),
  KEY idx_ai_summaries_call_id (call_id),
  KEY idx_ai_summaries_lead_id (lead_id),
  KEY idx_ai_summaries_user_id (user_id),
  CONSTRAINT fk_ai_summaries_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_ai_summaries_call FOREIGN KEY (call_id) REFERENCES calls(id) ON DELETE SET NULL,
  CONSTRAINT fk_ai_summaries_lead FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 14. webhook_events
CREATE TABLE IF NOT EXISTS webhook_events (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  provider VARCHAR(60) NOT NULL,
  external_event_id VARCHAR(191) NOT NULL,
  event_type VARCHAR(100) NULL,
  payload_json JSON NULL,
  processed TINYINT(1) NOT NULL DEFAULT 0,
  processing_error TEXT NULL,
  received_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  processed_at DATETIME NULL,
  UNIQUE KEY uq_webhook_provider_event (provider, external_event_id),
  KEY idx_webhook_received_at (received_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. registration_follow_ups (dedicated post-registration follow-up tracking)
CREATE TABLE IF NOT EXISTS registration_follow_ups (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  registration_id INT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  assigned_to INT UNSIGNED NOT NULL,
  stage ENUM('document_collection', 'fee_payment', 'verification', 'batch_confirmation', 'onboarding', 'other') NOT NULL DEFAULT 'document_collection',
  follow_up_date DATE NOT NULL,
  follow_up_time TIME NOT NULL,
  priority ENUM('Low', 'Medium', 'High', 'Urgent') NOT NULL DEFAULT 'Medium',
  status ENUM('Pending', 'Completed', 'Rescheduled', 'Cancelled') NOT NULL DEFAULT 'Pending',
  notes TEXT NULL,
  completed_at DATETIME NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_reg_fu_date_status (follow_up_date, status),
  KEY idx_reg_fu_reg_id (registration_id),
  KEY idx_reg_fu_assigned_to (assigned_to),
  KEY idx_reg_fu_stage (stage),
  CONSTRAINT fk_reg_fu_registration FOREIGN KEY (registration_id) REFERENCES registrations(id) ON DELETE CASCADE,
  CONSTRAINT fk_reg_fu_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_reg_fu_assigned_to FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_reg_fu_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
