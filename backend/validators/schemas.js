const { z } = require('zod');

const optionalString = z.string().trim().optional().nullable().or(z.literal(''));
const optionalEmail = z.string().trim().email('Invalid email address').optional().nullable().or(z.literal(''));
const phoneSchema = z.string().trim().min(7, 'Phone number must be at least 7 characters').max(30);
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

const createUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  role: z.enum(['admin', 'telecaller']).default('telecaller'),
  phone: optionalString,
  status: z.enum(['active', 'inactive']).default('active'),
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().optional(),
  password: z.string().min(8).max(128).optional().or(z.literal('')),
  role: z.enum(['admin', 'telecaller']).optional(),
  phone: optionalString,
  status: z.enum(['active', 'inactive']).optional(),
});

const courseSchema = z.object({
  name: z.string().trim().min(2).max(160),
  code: z.string().trim().min(2).max(40),
  description: optionalString,
  duration: z.string().trim().min(1).max(80),
  fee: z.coerce.number().min(0).max(10000000),
  mode: z.enum(['online', 'offline', 'hybrid']).default('online'),
  status: z.enum(['active', 'inactive']).default('active'),
});

const leadSources = ['Website', 'WhatsApp', 'Facebook', 'Instagram', 'Google Ads', 'Walk-in', 'Referral', 'Other'];
const leadStatuses = ['New', 'Contacted', 'Interested', 'Not Interested', 'Follow-up', 'Registered', 'Lost'];
const priorities = ['Low', 'Medium', 'High', 'Urgent'];

const leadSchema = z.object({
  student_name: z.string().trim().min(2).max(150),
  phone: phoneSchema,
  email: optionalEmail,
  city: optionalString,
  course_id: z.coerce.number().int().positive().optional().nullable(),
  student_id: z.coerce.number().int().positive().optional().nullable(),
  link_existing_student: z.boolean().optional(),
  source: z.enum(leadSources).default('Website'),
  status: z.enum(leadStatuses).default('New'),
  priority: z.enum(priorities).default('Medium'),
  assigned_to: z.coerce.number().int().positive().optional().nullable(),
  enquiry_date: dateString.optional(),
  notes: optionalString,
});

const assignLeadSchema = z.object({
  assigned_to: z.coerce.number().int().positive().nullable(),
});

const bulkAssignSchema = z.object({
  lead_ids: z.array(z.coerce.number().int().positive()).min(1).max(200),
  assigned_to: z.coerce.number().int().positive(),
});

const studentSchema = z.object({
  full_name: z.string().trim().min(2).max(150),
  dob: dateString.optional().nullable().or(z.literal('')),
  gender: z.enum(['male', 'female', 'other', 'prefer_not_to_say']).optional().nullable().or(z.literal('')),
  phone: phoneSchema,
  email: optionalEmail,
  address: optionalString,
  city: optionalString,
  state: optionalString,
  pin_code: optionalString,
  qualification: optionalString,
  institution_name: optionalString,
  year_of_passing: z.coerce.number().int().min(1950).max(2100).optional().nullable().or(z.literal('')),
  notes: optionalString,
});

const callStatuses = ['Initiated', 'Ringing', 'Answered', 'Busy', 'No Answer', 'Failed', 'Completed'];

const createCallSchema = z.object({
  direction: z.enum(['inbound', 'outbound']).default('outbound'),
  lead_id: z.coerce.number().int().positive().optional().nullable(),
  student_id: z.coerce.number().int().positive().optional().nullable(),
  phone_number: phoneSchema,
  caller_name: optionalString,
  status: z.enum(callStatuses).default('Completed'),
  duration_seconds: z.coerce.number().int().min(0).max(86400).default(0),
  notes: optionalString,
  transcript: optionalString,
  started_at: z.string().optional().nullable(),
  follow_up_date: dateString.optional().nullable().or(z.literal('')),
  follow_up_time: z.string().optional().nullable().or(z.literal('')),
});

const initiateCallSchema = z.object({
  lead_id: z.coerce.number().int().positive().optional().nullable(),
  student_id: z.coerce.number().int().positive().optional().nullable(),
  phone_number: phoneSchema,
  caller_name: optionalString,
  notes: optionalString,
});

const followUpSchema = z.object({
  lead_id: z.coerce.number().int().positive().optional().nullable(),
  student_id: z.coerce.number().int().positive().optional().nullable(),
  assigned_to: z.coerce.number().int().positive().optional().nullable(),
  follow_up_date: dateString,
  follow_up_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Time must be HH:MM'),
  priority: z.enum(priorities).default('Medium'),
  status: z.enum(['Pending', 'Completed', 'Rescheduled', 'Cancelled']).default('Pending'),
  notes: optionalString,
});

const registrationSchema = z.object({
  student_id: z.coerce.number().int().positive().optional().nullable(),
  student: studentSchema.optional(),
  lead_id: z.coerce.number().int().positive().optional().nullable(),
  course_id: z.coerce.number().int().positive(),
  batch: optionalString,
  course_duration: optionalString,
  registration_date: dateString.optional(),
  course_fee: z.coerce.number().min(0).optional(),
  discount: z.coerce.number().min(0).default(0),
  initial_payment: z.coerce.number().min(0).default(0),
  payment_method: z.enum(['Cash', 'UPI', 'Bank Transfer', 'Card', 'Other']).default('UPI'),
  payment_reference: optionalString,
  status: z.enum(['Draft', 'Submitted', 'Verified', 'Approved', 'Rejected']).default('Draft'),
  notes: optionalString,
});

const updateRegistrationSchema = z.object({
  course_id: z.coerce.number().int().positive().optional(),
  batch: optionalString,
  course_duration: optionalString,
  registration_date: dateString.optional(),
  course_fee: z.coerce.number().min(0).optional(),
  discount: z.coerce.number().min(0).optional(),
  status: z.enum(['Draft', 'Submitted', 'Verified', 'Approved', 'Rejected']).optional(),
  notes: optionalString,
});

const paymentSchema = z.object({
  registration_id: z.coerce.number().int().positive(),
  amount: z.coerce.number().positive('Amount must be greater than zero'),
  payment_type: z.enum(['registration_fee', 'course_fee', 'partial_payment', 'other']).default('course_fee'),
  payment_method: z.enum(['Cash', 'UPI', 'Bank Transfer', 'Card', 'Other']).default('UPI'),
  reference_number: optionalString,
  payment_date: dateString.optional(),
  notes: optionalString,
});

const aiCallSummarySchema = z.object({
  call_id: z.coerce.number().int().positive().optional().nullable(),
  transcript: z.string().trim().min(10, 'Transcript must be at least 10 characters').max(20000),
});

const aiLeadAnalysisSchema = z.object({
  lead_id: z.coerce.number().int().positive(),
});

const aiFollowUpMessageSchema = z.object({
  lead_id: z.coerce.number().int().positive(),
  tone: z.enum(['professional', 'friendly', 'concise', 'urgent']).default('professional'),
  channel: z.enum(['whatsapp', 'email', 'sms']).default('whatsapp'),
});

const registrationFollowUpStages = [
  'document_collection',
  'fee_payment',
  'verification',
  'batch_confirmation',
  'onboarding',
  'other',
];

const registrationFollowUpSchema = z.object({
  registration_id: z.coerce.number().int().positive(),
  assigned_to: z.coerce.number().int().positive().optional().nullable(),
  stage: z.enum(registrationFollowUpStages).default('document_collection'),
  follow_up_date: dateString,
  follow_up_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Time must be HH:MM'),
  priority: z.enum(priorities).default('Medium'),
  status: z.enum(['Pending', 'Completed', 'Rescheduled', 'Cancelled']).default('Pending'),
  notes: optionalString,
});

const aiAssistantSchema = z.object({
  question: z.string().trim().min(3).max(1000),
});

module.exports = {
  loginSchema,
  createUserSchema,
  updateUserSchema,
  courseSchema,
  leadSchema,
  assignLeadSchema,
  bulkAssignSchema,
  studentSchema,
  createCallSchema,
  initiateCallSchema,
  followUpSchema,
  registrationSchema,
  updateRegistrationSchema,
  paymentSchema,
  aiCallSummarySchema,
  aiLeadAnalysisSchema,
  aiFollowUpMessageSchema,
  aiAssistantSchema,
  registrationFollowUpSchema,
  registrationFollowUpStages,
  leadSources,
  leadStatuses,
  callStatuses,
  priorities,
};
