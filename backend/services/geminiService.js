const { GoogleGenerativeAI } = require('@google/generative-ai');
const { env } = require('../config/env');
const { AppError } = require('../utils/response');

function isGeminiConfigured() {
  return Boolean(env.gemini.apiKey && env.gemini.apiKey.trim().length > 10);
}

function getModel() {
  if (!isGeminiConfigured()) {
    throw new AppError(
      'Google Gemini AI is not configured. Add GEMINI_API_KEY in backend/.env to enable AI features.',
      503,
      [{ code: 'INTEGRATION_NOT_CONFIGURED', integration: 'gemini' }]
    );
  }
  const genAI = new GoogleGenerativeAI(env.gemini.apiKey.trim());
  return genAI.getGenerativeModel({ model: env.gemini.model });
}

function extractJsonObject(text) {
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text.trim();
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

async function generateCallSummary(transcript) {
  const model = getModel();
  const prompt = `You are an education CRM call analyst. Analyze ONLY the call transcript provided below. Do not invent facts or customer details that are not present. If something is missing, say "Not mentioned".

Return valid JSON only with these exact keys:
{
  "summary": "concise 2-4 sentence summary",
  "student_requirements": ["list of requirements mentioned"],
  "interested_course": "course name or Not mentioned",
  "sentiment": "Positive | Neutral | Hesitant | Negative",
  "follow_up_suggestions": ["specific actionable next steps"]
}

TRANSCRIPT:
${transcript}`;

  const result = await model.generateContent(prompt);
  const raw = result.response.text();
  const parsed = extractJsonObject(raw) || {
    summary: raw.slice(0, 1000),
    student_requirements: [],
    interested_course: 'Not mentioned',
    sentiment: 'Neutral',
    follow_up_suggestions: [],
  };
  return { parsed, modelName: env.gemini.model };
}

async function analyzeLead(leadContext) {
  const model = getModel();
  const prompt = `You are an education admissions lead qualification specialist. Analyze ONLY the CRM lead record provided below. Do not fabricate missing details.

Return valid JSON only with these exact keys:
{
  "suggested_priority": "Low | Medium | High | Urgent",
  "interest_level": "Low | Medium | High",
  "reasoning": "concise explanation based strictly on the provided fields",
  "recommended_next_action": "single clear next step for the telecaller",
  "key_risks": ["possible objections or missing info to verify"]
}

LEAD RECORD:
${JSON.stringify(leadContext, null, 2)}`;

  const result = await model.generateContent(prompt);
  const raw = result.response.text();
  const parsed = extractJsonObject(raw) || {
    suggested_priority: leadContext.priority || 'Medium',
    interest_level: 'Medium',
    reasoning: raw.slice(0, 800),
    recommended_next_action: 'Schedule a discovery call to confirm course fit.',
    key_risks: [],
  };
  return { parsed, modelName: env.gemini.model };
}

async function generateFollowUpMessage({ lead, tone, channel }) {
  const model = getModel();
  const prompt = `Write a concise, ${tone} ${channel} follow-up message for an education enquiry using ONLY the verified details below. Do not invent discounts, fees, or dates not present.

Return valid JSON only with these exact keys:
{
  "subject": "short subject line (empty string for sms/whatsapp if not needed)",
  "message": "ready-to-send message text",
  "call_to_action": "brief CTA"
}

DETAILS:
${JSON.stringify(lead, null, 2)}`;

  const result = await model.generateContent(prompt);
  const raw = result.response.text();
  const parsed = extractJsonObject(raw) || {
    subject: '',
    message: raw.slice(0, 1200),
    call_to_action: 'Reply to schedule a quick call.',
  };
  return { parsed, modelName: env.gemini.model };
}

async function askCrmAssistant({ question, contextSummary, userRole }) {
  const model = getModel();
  const prompt = `You are the EDUCALL CRM AI Assistant for a ${userRole}.
Answer the user's question STRICTLY using the authorized CRM summary JSON below.
Never claim to have modified records, approved registrations, changed payments, or deleted data.
Never invent numbers or student details. If the context does not contain enough information, state that clearly.

AUTHORIZED CRM SUMMARY:
${JSON.stringify(contextSummary, null, 2)}

USER QUESTION:
${question}`;

  const result = await model.generateContent(prompt);
  const answer = result.response.text();
  return {
    parsed: { answer: answer.trim(), disclaimer: 'AI responses are read-only advisory insights based on your authorized CRM data.' },
    modelName: env.gemini.model,
  };
}

module.exports = {
  isGeminiConfigured,
  generateCallSummary,
  analyzeLead,
  generateFollowUpMessage,
  askCrmAssistant,
};
