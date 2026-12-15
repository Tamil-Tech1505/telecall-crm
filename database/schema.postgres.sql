-- EDUCALL CRM - PostgreSQL Schema for Supabase
-- Includes all 15 relational tables, foreign keys, indexes, and updated_at triggers

-- Trigger function for automatic updated_at timestamps
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. users
CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(191) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'telecaller' CHECK (role IN ('admin', 'telecaller')),
  phone VARCHAR(30),
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  avatar_url VARCHAR(500),
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_role_status ON users (role, status);

-- 2. courses
CREATE TABLE IF NOT EXISTS courses (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  code VARCHAR(40) NOT NULL UNIQUE,
  description TEXT,
  duration VARCHAR(80) NOT NULL,
  fee NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  mode VARCHAR(20) NOT NULL DEFAULT 'online' CHECK (mode IN ('online', 'offline', 'hybrid')),
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_courses_status ON courses (status);
CREATE INDEX IF NOT EXISTS idx_courses_name ON courses (name);

-- 3. students
CREATE TABLE IF NOT EXISTS students (
  id BIGSERIAL PRIMARY KEY,
  student_code VARCHAR(40) NOT NULL UNIQUE,
  full_name VARCHAR(150) NOT NULL,
  dob DATE,
  gender VARCHAR(25) CHECK (gender IN ('male', 'female', 'other', 'prefer_not_to_say')),
  phone VARCHAR(30) NOT NULL UNIQUE,
  email VARCHAR(191),
  address TEXT,
  city VARCHAR(100),
  state VARCHAR(100),
  pin_code VARCHAR(20),
  qualification VARCHAR(120),
  institution_name VARCHAR(180),
  year_of_passing SMALLINT,
  notes TEXT,
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_students_email ON students (email);
CREATE INDEX IF NOT EXISTS idx_students_city ON students (city);

-- 4. leads
CREATE TABLE IF NOT EXISTS leads (
  id BIGSERIAL PRIMARY KEY,
  lead_code VARCHAR(40) NOT NULL UNIQUE,
  student_id BIGINT REFERENCES students(id) ON DELETE SET NULL,
  student_name VARCHAR(150) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(191),
  city VARCHAR(100),
  course_id BIGINT REFERENCES courses(id) ON DELETE SET NULL,
  source VARCHAR(30) NOT NULL DEFAULT 'Website' CHECK (source IN ('Website', 'WhatsApp', 'Facebook', 'Instagram', 'Google Ads', 'Walk-in', 'Referral', 'Other')),
  status VARCHAR(30) NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'Contacted', 'Interested', 'Not Interested', 'Follow-up', 'Registered', 'Lost')),
  priority VARCHAR(20) NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
  assigned_to BIGINT REFERENCES users(id) ON DELETE SET NULL,
  enquiry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT,
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_leads_phone ON leads (phone);
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads (status);
CREATE INDEX IF NOT EXISTS idx_leads_source ON leads (source);
CREATE INDEX IF NOT EXISTS idx_leads_assigned_to ON leads (assigned_to);
CREATE INDEX IF NOT EXISTS idx_leads_course_id ON leads (course_id);
CREATE INDEX IF NOT EXISTS idx_leads_enquiry_date ON leads (enquiry_date);

-- 5. telephony_providers
CREATE TABLE IF NOT EXISTS telephony_providers (
  id BIGSERIAL PRIMARY KEY,
  provider_key VARCHAR(60) NOT NULL UNIQUE,
  display_name VARCHAR(120) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  mode VARCHAR(20) NOT NULL DEFAULT 'demo' CHECK (mode IN ('demo', 'live')),
  api_base_url VARCHAR(255),
  webhook_secret_configured BOOLEAN NOT NULL DEFAULT FALSE,
  config_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. calls (with recording metadata for Supabase Storage)
CREATE TABLE IF NOT EXISTS calls (
  id BIGSERIAL PRIMARY KEY,
  call_code VARCHAR(40) NOT NULL UNIQUE,
  direction VARCHAR(20) NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  lead_id BIGINT REFERENCES leads(id) ON DELETE SET NULL,
  student_id BIGINT REFERENCES students(id) ON DELETE SET NULL,
  user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  phone_number VARCHAR(30) NOT NULL,
  caller_name VARCHAR(150),
  provider VARCHAR(60) NOT NULL DEFAULT 'manual',
  provider_call_id VARCHAR(191),
  is_demo_mode BOOLEAN NOT NULL DEFAULT TRUE,
  status VARCHAR(20) NOT NULL DEFAULT 'Initiated' CHECK (status IN ('Initiated', 'Ringing', 'Answered', 'Busy', 'No Answer', 'Failed', 'Completed')),
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  transcript TEXT,
  recording_original_name VARCHAR(255),
  recording_stored_name VARCHAR(255),
  recording_mime_type VARCHAR(120),
  recording_size INTEGER,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_calls_phone ON calls (phone_number);
CREATE INDEX IF NOT EXISTS idx_calls_direction_status ON calls (direction, status);
CREATE INDEX IF NOT EXISTS idx_calls_lead_id ON calls (lead_id);
CREATE INDEX IF NOT EXISTS idx_calls_user_id ON calls (user_id);
CREATE INDEX IF NOT EXISTS idx_calls_started_at ON calls (started_at);

-- 7. call_events
CREATE TABLE IF NOT EXISTS call_events (
  id BIGSERIAL PRIMARY KEY,
  call_id BIGINT NOT NULL REFERENCES calls(id) ON DELETE CASCADE,
  event_type VARCHAR(80) NOT NULL,
  provider_event_id VARCHAR(191),
  payload_json JSONB,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_call_events_call_id ON call_events (call_id);

-- 8. follow_ups
CREATE TABLE IF NOT EXISTS follow_ups (
  id BIGSERIAL PRIMARY KEY,
  lead_id BIGINT REFERENCES leads(id) ON DELETE SET NULL,
  student_id BIGINT REFERENCES students(id) ON DELETE SET NULL,
  assigned_to BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  follow_up_date DATE NOT NULL,
  follow_up_time TIME NOT NULL,
  priority VARCHAR(20) NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
  status VARCHAR(20) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Completed', 'Rescheduled', 'Cancelled')),
  notes TEXT,
  completed_at TIMESTAMPTZ,
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_followups_date_status ON follow_ups (follow_up_date, status);
CREATE INDEX IF NOT EXISTS idx_followups_assigned_to ON follow_ups (assigned_to);

-- 9. registrations
CREATE TABLE IF NOT EXISTS registrations (
  id BIGSERIAL PRIMARY KEY,
  registration_number VARCHAR(50) NOT NULL UNIQUE,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
  lead_id BIGINT REFERENCES leads(id) ON DELETE SET NULL,
  course_id BIGINT NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  batch VARCHAR(100),
  course_duration VARCHAR(80),
  registration_date DATE NOT NULL DEFAULT CURRENT_DATE,
  course_fee NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  discount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  net_fee NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  amount_paid NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  remaining_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  payment_status VARCHAR(20) NOT NULL DEFAULT 'Unpaid' CHECK (payment_status IN ('Unpaid', 'Partial', 'Paid')),
  status VARCHAR(20) NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Submitted', 'Verified', 'Approved', 'Rejected')),
  notes TEXT,
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_registrations_student_id ON registrations (student_id);
CREATE INDEX IF NOT EXISTS idx_registrations_course_id ON registrations (course_id);
CREATE INDEX IF NOT EXISTS idx_registrations_status ON registrations (status);

-- 10. registration_follow_ups
CREATE TABLE IF NOT EXISTS registration_follow_ups (
  id BIGSERIAL PRIMARY KEY,
  registration_id BIGINT NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  assigned_to BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stage VARCHAR(40) NOT NULL DEFAULT 'document_collection' CHECK (stage IN ('document_collection', 'fee_payment', 'verification', 'batch_confirmation', 'onboarding', 'other')),
  follow_up_date DATE NOT NULL,
  follow_up_time TIME NOT NULL,
  priority VARCHAR(20) NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
  status VARCHAR(20) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Completed', 'Rescheduled', 'Cancelled')),
  notes TEXT,
  completed_at TIMESTAMPTZ,
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_reg_fu_date_status ON registration_follow_ups (follow_up_date, status);

-- 11. documents
CREATE TABLE IF NOT EXISTS documents (
  id BIGSERIAL PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  registration_id BIGINT REFERENCES registrations(id) ON DELETE SET NULL,
  doc_type VARCHAR(30) NOT NULL DEFAULT 'other' CHECK (doc_type IN ('photo', 'id_proof', 'certificate', 'other')),
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_size INTEGER NOT NULL,
  uploaded_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_documents_student_id ON documents (student_id);

-- 12. payments
CREATE TABLE IF NOT EXISTS payments (
  id BIGSERIAL PRIMARY KEY,
  receipt_number VARCHAR(50) NOT NULL UNIQUE,
  registration_id BIGINT NOT NULL REFERENCES registrations(id) ON DELETE RESTRICT,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
  amount NUMERIC(12, 2) NOT NULL,
  payment_type VARCHAR(30) NOT NULL DEFAULT 'course_fee' CHECK (payment_type IN ('registration_fee', 'course_fee', 'partial_payment', 'other')),
  payment_method VARCHAR(30) NOT NULL DEFAULT 'UPI' CHECK (payment_method IN ('Cash', 'UPI', 'Bank Transfer', 'Card', 'Other')),
  reference_number VARCHAR(120),
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT,
  recorded_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payments_registration_id ON payments (registration_id);

-- 13. activities
CREATE TABLE IF NOT EXISTS activities (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id BIGINT NOT NULL,
  action VARCHAR(80) NOT NULL,
  description VARCHAR(500) NOT NULL,
  meta_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_activities_entity ON activities (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_activities_created_at ON activities (created_at);

-- 14. ai_summaries
CREATE TABLE IF NOT EXISTS ai_summaries (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  feature_type VARCHAR(40) NOT NULL CHECK (feature_type IN ('call_summary', 'lead_analysis', 'followup_message', 'crm_assistant')),
  call_id BIGINT REFERENCES calls(id) ON DELETE SET NULL,
  lead_id BIGINT REFERENCES leads(id) ON DELETE SET NULL,
  prompt_excerpt TEXT,
  result_json JSONB NOT NULL,
  model_name VARCHAR(80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. webhook_events
CREATE TABLE IF NOT EXISTS webhook_events (
  id BIGSERIAL PRIMARY KEY,
  provider VARCHAR(60) NOT NULL,
  external_event_id VARCHAR(191) NOT NULL,
  event_type VARCHAR(100),
  payload_json JSONB,
  processed BOOLEAN NOT NULL DEFAULT FALSE,
  processing_error TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  UNIQUE (provider, external_event_id)
);

-- Attach updated_at triggers
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['users', 'courses', 'students', 'leads', 'telephony_providers', 'calls', 'follow_ups', 'registrations', 'registration_follow_ups', 'payments']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON %I;', t, t);
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at();', t, t);
  END LOOP;
END;
$$;
