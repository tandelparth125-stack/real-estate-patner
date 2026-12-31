import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Shared Gemini client for text extraction and structured JSON responses
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta client for gemini-3.5-transcribe audio transcription
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const app = express();
app.use(express.json({ limit: '25mb' }));

// Simple error formatter for Gemini API failures
function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Please verify your Gemini API key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Rate limit or quota reached. Please wait a moment and try again.',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 404,
      message: 'Configured AI model was not found. Please check server model configuration.',
    };
  }
  return {
    status: 500,
    message: raw || 'An unexpected AI processing error occurred.',
  };
}

function normalizeAudioMimeType(mimeType: string): string {
  const base = mimeType.split(';')[0].trim().toLowerCase();
  const allowed: Record<string, string> = {
    'audio/webm': 'audio/webm',
    'audio/mp4': 'audio/mp4',
    'audio/m4a': 'audio/mp4',
    'audio/x-m4a': 'audio/mp4',
    'audio/mpeg': 'audio/mp3',
    'audio/mp3': 'audio/mp3',
    'audio/wav': 'audio/wav',
    'audio/x-wav': 'audio/wav',
    'audio/ogg': 'audio/ogg',
    'audio/aac': 'audio/aac',
    'audio/flac': 'audio/flac',
  };
  return allowed[base] || 'audio/webm';
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'pr369-crm' });
});

// 1. Transcribe recorded or uploaded voice note (English, Gujarati, or Hinglish)
const transcribeSchema = z.object({
  audioBase64: z.string().min(10).max(20_000_000),
  mimeType: z.string().min(3).max(120),
  languageHint: z.enum(['auto', 'en', 'gu']).optional().default('auto'),
});

app.post('/api/ai/transcribe', async (req: Request, res: Response) => {
  try {
    const parsed = transcribeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid audio payload.' });
      return;
    }

    const { audioBase64, mimeType, languageHint } = parsed.data;
    const cleanMime = normalizeAudioMimeType(mimeType);
    const hintText =
      languageHint === 'gu'
        ? 'The speaker is likely speaking Gujarati (or mixed Gujarati and English). Preserve Gujarati in Gujarati script where appropriate, and keep numbers/BHK/phone numbers clear.'
        : languageHint === 'en'
          ? 'The speaker is likely speaking English (Indian real estate context).'
          : 'The speaker may speak Gujarati, English, Hindi, or mixed Gujarati-English. Transcribe accurately in the spoken language(s), keeping numbers, phone numbers, BHK, budget (lakhs/crores), and Gujarat location names exact.';

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: audioBase64,
          mime_type: cleanMime,
        },
        {
          type: 'text',
          text: `Transcribe this real estate client inquiry or agent voice note faithfully. ${hintText} Return only the transcript text.`,
        },
      ],
      store: false,
    });

    const transcript = interaction.output_text?.trim() || '';
    if (!transcript) {
      res.status(422).json({ error: 'Could not transcribe clear speech from the audio clip.' });
      return;
    }

    res.json({ transcript });
  } catch (err) {
    console.error('Transcription error:', err);
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 2. Extract client details, requirements, reminder schedule, matched properties, and bilingual WhatsApp summaries
const propertyInputSchema = z.object({
  id: z.string().min(1).max(128),
  code: z.string().max(32),
  title: z.string().max(120),
  propertyType: z.enum(['flat', 'row_house', 'bungalow', 'land']),
  location: z.string().max(100),
  city: z.string().max(60),
  bhk: z.number(),
  priceLakhs: z.number(),
  areaSqFt: z.number(),
  possession: z.string().max(60),
  description: z.string().max(800),
  descriptionGu: z.string().max(1200).optional().default(''),
  listingUrl: z.string().max(300),
  status: z.enum(['available', 'reserved', 'sold']),
  highlights: z.array(z.string()).max(10).optional().default([]),
});

const extractLeadSchema = z.object({
  transcript: z.string().min(5).max(4000),
  currentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  preferredLanguage: z.enum(['auto', 'en', 'gu']).optional().default('auto'),
  properties: z.array(propertyInputSchema).max(60),
});

app.post('/api/ai/extract-lead', async (req: Request, res: Response) => {
  try {
    const parsed = extractLeadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid inquiry transcript (5–4000 characters).' });
      return;
    }

    const { transcript, currentDate, preferredLanguage, properties } = parsed.data;
    const availableProperties = properties.filter((p) => p.status !== 'sold');

    const catalogText = availableProperties
      .map(
        (p) =>
          `ID:${p.id} | Code:${p.code} | ${p.title} | Type:${p.propertyType} | Location:${p.location}, ${p.city} | BHK:${p.bhk} | Price:${p.priceLakhs} Lakhs | Area:${p.areaSqFt} sq ft | Possession:${p.possession} | URL:${p.listingUrl} | Desc:${p.description}${p.descriptionGu ? ` | DescGu:${p.descriptionGu}` : ''}`
      )
      .join('\n');

    const systemInstruction = `You are the AI assistant for pr369, a premier real estate CRM based in Gujarat, India.
Today's date is ${currentDate}.

Your task:
1. Extract the client's name (if missing, use "Prospective Client"), phone number (keep digits or +91 formatting, "" if missing), and preferred language ("gu" if input is in Gujarati or asks for Gujarati, otherwise "en"; if caller explicitly specifies preferredLanguage="gu" or "en", honor it).
2. Map property requirements precisely:
   - propertyType: one of "flat", "row_house", "bungalow", "land", or "any".
   - location: preferred locality/neighborhood/city ("" if unspecified).
   - bhk: integer bedroom count (0 if land or unspecified).
   - budgetMinLakhs & budgetMaxLakhs: ALWAYS in INR Lakhs (1 Crore = 100 Lakhs). If only one budget figure is mentioned (e.g., "around 80 lakh" or "under 1.2 Cr"), set sensible range (e.g. "under 1.2 Cr" -> min 0, max 120; "around 80 lakh" -> min 70, max 90). Ensure budgetMaxLakhs >= budgetMinLakhs.
   - purpose: "buy", "invest", or "rent" (default "buy").
   - urgency: "hot" (wants site visit soon, urgent, ready cash/loan), "warm" (actively exploring), or "cold" (just checking / far future).
3. Generate a smart follow-up reminder date relative to ${currentDate} based on context:
   - "tomorrow" -> +1 day; "day after tomorrow" -> +2 days; "this weekend/Saturday/Sunday" -> upcoming Saturday; "next week" -> +7 days; "month end" -> end of month; if hot with no explicit date -> +1 day; warm -> +2 days; cold -> +5 days.
   - Provide followUpDate (YYYY-MM-DD), followUpTime (HH:mm in 24-hour format, realistic business hour 09:30–19:00), followUpPriority ("high", "medium", "low"), and a concise contextual followUpReason.
4. Match up to 4 BEST matching properties ONLY from the provided pr369 catalog below. Prioritize propertyType match, location match, BHK match, and budget fit (allow ~25% stretch if close). Return only valid IDs from the catalog.
5. Write TWO concise, client-ready WhatsApp summaries signed by "pr369":
   - whatsappSummaryEn: Friendly, concise English WhatsApp message using single-asterisk *bold* sparingly, with each matched property's title, location, BHK/area, price (format >= 100 Lakhs as Cr, e.g., ₹1.45 Cr; below 100 as ₹85 L), short 1-sentence description, and exact listingUrl link. End with a warm prompt for scheduling a site visit with pr369.
   - whatsappSummaryGu: Natural, respectful Gujarati script WhatsApp message (નમસ્તે [Client Name]જી, ...) from pr369 રિયલ એસ્ટેટ, with each matched property's details, price in લાખ/કરોડ, concise 1-sentence Gujarati description, and exact listingUrl link. End with a warm site-visit invitation in Gujarati.

If no catalog properties match, mention in both summaries that pr369 is shortlisting fresh options matching their requirement and will share shortly.`;

    const userPrompt = `Preferred language override: ${preferredLanguage}

Client interaction / voice transcript:
"""
${transcript}
"""

Available pr369 Property Catalog:
${catalogText || '(No properties currently in catalog.)'}`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: userPrompt,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            clientName: { type: 'string' },
            phone: { type: 'string' },
            preferredLanguage: { type: 'string', enum: ['en', 'gu'] },
            propertyType: {
              type: 'string',
              enum: ['flat', 'row_house', 'bungalow', 'land', 'any'],
            },
            location: { type: 'string' },
            bhk: { type: 'number' },
            budgetMinLakhs: { type: 'number' },
            budgetMaxLakhs: { type: 'number' },
            purpose: { type: 'string', enum: ['buy', 'invest', 'rent'] },
            urgency: { type: 'string', enum: ['hot', 'warm', 'cold'] },
            interactionSummary: { type: 'string' },
            notes: { type: 'string' },
            followUpDate: { type: 'string' },
            followUpTime: { type: 'string' },
            followUpPriority: { type: 'string', enum: ['high', 'medium', 'low'] },
            followUpReason: { type: 'string' },
            matchedProperties: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  propertyId: { type: 'string' },
                  reason: { type: 'string' },
                },
                required: ['propertyId', 'reason'],
              },
            },
            whatsappSummaryEn: { type: 'string' },
            whatsappSummaryGu: { type: 'string' },
          },
          required: [
            'clientName',
            'phone',
            'preferredLanguage',
            'propertyType',
            'location',
            'bhk',
            'budgetMinLakhs',
            'budgetMaxLakhs',
            'purpose',
            'urgency',
            'interactionSummary',
            'notes',
            'followUpDate',
            'followUpTime',
            'followUpPriority',
            'followUpReason',
            'matchedProperties',
            'whatsappSummaryEn',
            'whatsappSummaryGu',
          ],
        },
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: 'The AI returned an empty response. Please try again.' });
      return;
    }

    const result = JSON.parse(jsonText);

    // Filter matched IDs against actual catalog to prevent hallucinated IDs
    const validIds = new Set(availableProperties.map((p) => p.id));
    if (Array.isArray(result.matchedProperties)) {
      result.matchedProperties = result.matchedProperties
        .filter((m: { propertyId: string }) => validIds.has(m.propertyId))
        .slice(0, 4);
    } else {
      result.matchedProperties = [];
    }

    // Clamp budget sanity
    const minB = Math.max(0, Number(result.budgetMinLakhs) || 0);
    const maxB = Math.max(minB, Number(result.budgetMaxLakhs) || 0);
    result.budgetMinLakhs = minB;
    result.budgetMaxLakhs = maxB;
    result.bhk = Math.max(0, Math.min(20, Math.round(Number(result.bhk) || 0)));

    res.json(result);
  } catch (err) {
    console.error('Extract lead error:', err);
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 3. Regenerate concise WhatsApp summary in Gujarati or English for selected properties
const whatsappSchema = z.object({
  clientName: z.string().min(1).max(100),
  language: z.enum(['en', 'gu']),
  requirementSummary: z.string().max(400).optional().default(''),
  followUpDate: z.string().max(20).optional().default(''),
  customNote: z.string().max(400).optional().default(''),
  properties: z.array(propertyInputSchema).max(6),
});

app.post('/api/ai/whatsapp-summary', async (req: Request, res: Response) => {
  try {
    const parsed = whatsappSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid WhatsApp summary request.' });
      return;
    }

    const { clientName, language, requirementSummary, followUpDate, customNote, properties } =
      parsed.data;

    const propertyLines = properties
      .map(
        (p, idx) =>
          `${idx + 1}. ${p.title} (${p.code}) | ${p.propertyType} | ${p.location}, ${p.city} | ${p.bhk > 0 ? `${p.bhk} BHK` : 'Plot'} | ${p.areaSqFt} sq ft | ₹${p.priceLakhs >= 100 ? `${(p.priceLakhs / 100).toFixed(2)} Cr` : `${p.priceLakhs} L`} | Possession: ${p.possession} | Link: ${p.listingUrl} | Desc: ${language === 'gu' && p.descriptionGu ? p.descriptionGu : p.description}`
      )
      .join('\n');

    const langInstruction =
      language === 'gu'
        ? 'Write strictly in natural, warm, respectful Gujarati script (ગુજરાતી). Use "pr369" as the company name. Format prices neatly (લાખ / કરોડ). Keep it concise and easy to read on WhatsApp.'
        : 'Write strictly in clear, warm, concise English. Use "pr369" as the company name. Format prices neatly (L / Cr). Keep it concise and easy to read on WhatsApp.';

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: `You write concise, ready-to-send WhatsApp property shortlist summaries for pr369 real estate agency. ${langInstruction} Include each property's name, location, key specs, price, 1-sentence description, and exact link URL. Use minimal *bold* formatting appropriate for WhatsApp. Do not add any preamble or explanation—output ONLY the WhatsApp message body.`,
      input: `Client Name: ${clientName}
Requirement: ${requirementSummary || 'General residential/investment inquiry'}
Suggested Follow-up Date: ${followUpDate || 'Flexible'}
Extra Agent Note: ${customNote || 'None'}

Selected Properties:
${propertyLines || 'No properties selected yet — write a brief follow-up confirming we are preparing tailored options.'}`,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const summary = interaction.output_text?.trim() || '';
    if (!summary) {
      res.status(502).json({ error: 'Could not generate WhatsApp summary.' });
      return;
    }

    res.json({ summary });
  } catch (err) {
    console.error('WhatsApp summary error:', err);
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// Mount Vite middleware in dev or serve static build in prod
async function startServer() {
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`pr369 CRM server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
