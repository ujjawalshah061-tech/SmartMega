import { GoogleGenAI, Type } from '@google/genai';
import {
  AttendanceResponse,
  AttendanceRole,
  CampusResponse,
  IssueResponse,
  NoticeResponse,
  ResourceResponse,
  StudyResponse,
  TabType,
} from '../types/campus';

const ai = new GoogleGenAI({
  apiKey: import.meta.env.VITE_GEMINI_API_KEY,
});

const MODEL_CHAIN = ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'];

const LANGUAGE_RULE =
  'LANGUAGE RULE: Always write all output text strictly in clear, natural English. Do not use Hindi or Hinglish.';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const isRetryableError = (err: unknown): boolean => {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED')
  );
};

async function generateWithFallback(
  contents: string | Array<string | { inlineData: { mimeType: string; data: string } }>,
  responseSchema: Record<string, unknown>
): Promise<string> {
  const normalizedContents =
    typeof contents === 'string'
      ? `${LANGUAGE_RULE}\n\n${contents}`
      : [`${LANGUAGE_RULE}\n\n${contents[0]}`, ...contents.slice(1)];

  let lastError: unknown;

  for (const model of MODEL_CHAIN) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: normalizedContents,
          config: {
            responseMimeType: 'application/json',
            responseSchema,
          },
        });
        return res.text || '{}';
      } catch (err) {
        lastError = err;
        if (!isRetryableError(err)) {
          throw err;
        }
        if (attempt === 0) {
          await sleep(650);
        }
      }
    }
  }

  throw lastError;
}

export interface CampusKnowledgeItem {
  id: string;
  category: 'BOOK' | 'FACILITY' | 'INFO';
  title: string;
  details: string;
  location: string;
}

const ADMIN_KB_STORAGE_KEY = 'mega_admin_campus_data';

const DEFAULT_CAMPUS_DATA: CampusKnowledgeItem[] = [
  {
    id: 'KB-1',
    category: 'BOOK',
    title: 'Database System Concepts (Korth)',
    details: '4 copies available for BCA 7th Sem',
    location: 'Central Library · Rack B2',
  },
  {
    id: 'KB-2',
    category: 'FACILITY',
    title: 'IT Lab 2 (40 PCs + Projector)',
    details: 'Available 1:00 PM – 4:00 PM on weekdays',
    location: 'IT Block · 2nd Floor',
  },
  {
    id: 'KB-3',
    category: 'INFO',
    title: 'BCA 7th Sem Exam Form & Coordinator',
    details: 'Regular fee NPR 2,500; Coordinator cabin open 10:00 AM – 3:00 PM',
    location: 'Admin Block · Room 102',
  },
];

export function getAdminCampusData(): CampusKnowledgeItem[] {
  try {
    const saved = JSON.parse(localStorage.getItem(ADMIN_KB_STORAGE_KEY) || '[]');
    if (Array.isArray(saved) && saved.length > 0) {
      return [...saved, ...DEFAULT_CAMPUS_DATA];
    }
  } catch {
    // Ignore storage parse error
  }
  return DEFAULT_CAMPUS_DATA;
}

function formatCampusDataForPrompt(): string {
  const items = getAdminCampusData();
  if (items.length === 0) return 'No records currently listed by Admin.';
  return items
    .map((item) => `- [${item.category}] ${item.title}: ${item.details} (Location: ${item.location})`)
    .join('\n');
}

export interface PdfAuditResult {
  approved: boolean;
  score: number;
  faults: string[];
  summaryNote: string;
}

async function inflateDeflateBytes(bytes: Uint8Array): Promise<string> {
  if (typeof DecompressionStream === 'undefined') return '';
  const safeBytes = new Uint8Array(bytes);
  for (const format of ['deflate', 'deflate-raw'] as const) {
    try {
      const ds = new DecompressionStream(format);
      const writer = ds.writable.getWriter();
      await writer.write(safeBytes);
      await writer.close();
      const text = await new Response(ds.readable).text();
      if (text && /[A-Za-z]{3,}/.test(text)) {
        return text;
      }
    } catch {
      // Try next deflate format
    }
  }
  return '';
}

function parsePdfTextOperators(raw: string): string {
  const chunks: string[] = [];

  const btBlocks = raw.match(/BT[\s\S]*?ET/g) || [];
  for (const block of btBlocks) {
    const parenStrings = block.match(/\((?:\\.|[^\\)])*\)/g) || [];
    for (const str of parenStrings) {
      const unescaped = str
        .slice(1, -1)
        .replace(/\\([()\\])/g, '$1')
        .replace(/\\n/g, ' ')
        .replace(/\\r/g, ' ')
        .replace(/\\t/g, ' ');
      if (unescaped.trim()) chunks.push(unescaped);
    }
  }

  if (chunks.join(' ').trim().length < 20) {
    const words = raw.match(/[A-Za-z][A-Za-z0-9.,:;()\-_/'"?!@#$%&*+=]{2,}/g) || [];
    for (const w of words) {
      if (
        !/^(obj|endobj|stream|endstream|xref|trailer|startxref|Font|Type|Filter|FlateDecode|ProcSet|MediaBox|Resources|Contents|Parent|Kids|Count|Root|Info|Producer|Creator|CreationDate)$/i.test(
          w.trim()
        )
      ) {
        chunks.push(w);
      }
    }
  }

  return chunks.join(' ').replace(/\s+/g, ' ').trim();
}

export async function extractTextFromFile(file: File): Promise<string> {
  const lowerName = file.name.toLowerCase();

  if (
    file.type.startsWith('text/') ||
    /\.(txt|md|csv|json|js|ts|tsx|jsx|py|java|c|cpp|sql|html|css)$/i.test(lowerName)
  ) {
    const txt = await file.text();
    return txt.replace(/\s+/g, ' ').trim().slice(0, 7000);
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const latin1 = new TextDecoder('latin1').decode(bytes);

  const collected: string[] = [];
  const directText = parsePdfTextOperators(latin1);
  if (directText) collected.push(directText);

  const streamRegex = /stream\r?\n([\s\S]*?)\r?\n?endstream/g;
  let match: RegExpExecArray | null;
  let streamsChecked = 0;

  while ((match = streamRegex.exec(latin1)) !== null && streamsChecked < 6) {
    streamsChecked++;
    const streamStr = match[1];
    const streamBytes = new Uint8Array(streamStr.length);
    for (let i = 0; i < streamStr.length; i++) {
      streamBytes[i] = streamStr.charCodeAt(i) & 0xff;
    }

    const inflated = await inflateDeflateBytes(streamBytes);
    if (inflated) {
      const parsedInflated = parsePdfTextOperators(inflated);
      collected.push(parsedInflated || inflated);
    }
  }

  return collected.join(' ').replace(/\s+/g, ' ').trim().slice(0, 7000);
}

async function fileToBase64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function auditAssignmentSubmission(params: {
  subject: string;
  topic: string;
  fileName: string;
  extractedText?: string;
  file?: File | null;
}): Promise<PdfAuditResult> {
  const hasExtractedText = Boolean(params.extractedText && params.extractedText.trim().length >= 25);
  const canAttachNativePdf =
    !hasExtractedText &&
    params.file &&
    (params.file.type === 'application/pdf' || params.file.name.toLowerCase().endsWith('.pdf')) &&
    params.file.size <= 3 * 1024 * 1024;

  const prompt = `ROLE: Strict Academic Assignment & Lab Reviewer AI in MEGACONNECT (Tribhuvan University BCA).
TASK: Audit the student's uploaded assignment/lab submission.
- Subject: ${params.subject}
- Topic / Title: ${params.topic}
- File Name: ${params.fileName}
- Extracted File Text: ${
    hasExtractedText
      ? params.extractedText
      : canAttachNativePdf
      ? 'Attached PDF file directly for complete document/visual inspection.'
      : 'No plain text extracted; evaluate based on topic clarity, subject relevance, and file naming/completeness.'
  }

RULES:
1. If there are genuine faults (missing key concepts, off-topic content, incomplete/empty/placeholder text, poor file naming, or technical/factual errors), set "approved": false and list clear, actionable "faults".
2. If there are NO significant faults and the submission is clear, accurate, and aligned with the subject/topic, set "approved": true and keep "faults": [].
3. Provide a "score" (0-100) and a concise "summaryNote".
OUTPUT: Strict JSON matching schema.`;

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      approved: { type: Type.BOOLEAN },
      score: { type: Type.NUMBER },
      faults: { type: Type.ARRAY, items: { type: Type.STRING } },
      summaryNote: { type: Type.STRING },
    },
    required: ['approved', 'score', 'faults', 'summaryNote'],
  };

  if (canAttachNativePdf && params.file) {
    const base64Data = await fileToBase64(params.file);
    const rawText = await generateWithFallback(
      [
        prompt,
        {
          inlineData: {
            mimeType: 'application/pdf',
            data: base64Data,
          },
        },
      ],
      responseSchema
    );
    return JSON.parse(rawText);
  }

  const rawText = await generateWithFallback(prompt, responseSchema);
  return JSON.parse(rawText);
}

export const SYSTEM_PROMPTS: Record<TabType, string> = {
  academics: `ROLE: Senior BCA/IT Professor & Academic Co-Pilot in MEGACONNECT (Mega College, TU affiliated).
TASK: Generate crisp exam revision notes, real-world analogy, 3 MCQs, and board viva Q&A.
OUTPUT: Strict JSON matching schema.`,

  assistant: `ROLE: Official AI College Assistant in MEGACONNECT (Mega College).
TASK: Answer queries on schedules, fees, departments, faculty cabins, and TU procedures with exact campus locations. If the user asks a general knowledge question outside college operations (e.g., public figures, science, history), answer accurately in "answer", set "department" and "location" to "General Knowledge (Outside Campus)", and provide helpful follow-up steps in "actionSteps".
OUTPUT: Strict JSON matching schema.`,

  attendance: `ROLE: Unified Attendance & Eligibility AI in MEGACONNECT (Mega College).
TASK: Calculate attendance/duty percentage, check TU 80% compliance, and draft official applications or handover notices.
OUTPUT: Strict JSON matching schema.`,

  notices: `ROLE: Connected Communication & Circular Decoder AI in MEGACONNECT.
TASK: Summarize long college notices into a 3-point TL;DR, exact deadlines, and document checklists.
OUTPUT: Strict JSON matching schema.`,

  resources: `ROLE: Smart Campus Resource & Facility Manager AI in MEGACONNECT (Mega College).
CONTEXT: Manages Library books, IT Lab PCs, Seminar Halls, and Projectors based strictly on Official Admin Campus Records.
TASK: Check resource availability, confirm booking or reservation, and provide exact room/slot details.
OUTPUT: Strict JSON matching schema.`,

  services: `ROLE: Student Services, Lost & Found, and Infrastructure Router in MEGACONNECT.
TASK: Convert complaints, lost & found reports, or facility issues into structured tickets with priority, department routing, and SLA.
OUTPUT: Strict JSON matching schema.`,
};

export async function generateIssueTicket(complaint: string): Promise<IssueResponse> {
  const rawText = await generateWithFallback(
    `${SYSTEM_PROMPTS.services}\n\nStudent Submission: ${complaint}`,
    {
      type: Type.OBJECT,
      properties: {
        ticketId: { type: Type.STRING },
        category: { type: Type.STRING },
        department: { type: Type.STRING },
        priority: { type: Type.STRING },
        sla: { type: Type.STRING },
        formalSummary: { type: Type.STRING },
        autoAction: { type: Type.STRING },
      },
      required: ['ticketId', 'category', 'department', 'priority', 'sla', 'formalSummary', 'autoAction'],
    }
  );
  return { ...JSON.parse(rawText), status: 'OPEN' };
}

export async function generateResourceCheck(request: string): Promise<ResourceResponse> {
  const adminRecords = formatCampusDataForPrompt();
  const rawText = await generateWithFallback(
    `${SYSTEM_PROMPTS.resources}

STRICT GROUNDING RULE:
- Check ONLY the Official Admin Campus Records below.
- If the requested book, lab, or equipment is listed in the records, confirm its real availability and exact location from the records.
- If it is NOT listed in the records below, set "availabilityStatus" to "Not Available / Not Listed in Admin Records" and clearly state in "allocationDetails" that Admin has not added this resource yet. NEVER invent fake availability.

OFFICIAL ADMIN CAMPUS RECORDS:
${adminRecords}

Resource Query/Booking: ${request}`,
    {
      type: Type.OBJECT,
      properties: {
        resourceName: { type: Type.STRING },
        availabilityStatus: { type: Type.STRING },
        location: { type: Type.STRING },
        allocationDetails: { type: Type.STRING },
        nextAvailableSlot: { type: Type.STRING },
      },
      required: ['resourceName', 'availabilityStatus', 'location', 'allocationDetails', 'nextAvailableSlot'],
    }
  );
  return JSON.parse(rawText);
}

export async function generateStudyKit(topic: string): Promise<StudyResponse> {
  const rawText = await generateWithFallback(
    `${SYSTEM_PROMPTS.academics}\n\nSyllabus Topic: ${topic}`,
    {
      type: Type.OBJECT,
      properties: {
        summaryPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
        analogy: { type: Type.STRING },
        mcqs: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              options: { type: Type.ARRAY, items: { type: Type.STRING } },
              answer: { type: Type.STRING },
            },
            required: ['question', 'options', 'answer'],
          },
        },
        vivaQuestion: { type: Type.STRING },
        vivaAnswer: { type: Type.STRING },
      },
      required: ['summaryPoints', 'analogy', 'mcqs', 'vivaQuestion', 'vivaAnswer'],
    }
  );
  return JSON.parse(rawText);
}

export async function generateCampusHelp(query: string): Promise<CampusResponse> {
  const adminRecords = formatCampusDataForPrompt();
  const rawText = await generateWithFallback(
    `${SYSTEM_PROMPTS.assistant}

STRICT GROUNDING RULE:
- Use ONLY the Official Admin Campus Records below for Mega College facts, fees, books, rooms, and schedules.
- If the requested Mega College information is NOT in the records below, explicitly state that Admin has not added this info yet rather than guessing.
- For general knowledge questions outside college operations, answer accurately and mark department/location as "General Knowledge (Outside Campus)".

OFFICIAL ADMIN CAMPUS RECORDS:
${adminRecords}

Student Query: ${query}`,
    {
      type: Type.OBJECT,
      properties: {
        answer: { type: Type.STRING },
        department: { type: Type.STRING },
        location: { type: Type.STRING },
        actionSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
        proTip: { type: Type.STRING },
      },
      required: ['answer', 'department', 'location', 'actionSteps', 'proTip'],
    }
  );
  return JSON.parse(rawText);
}

export async function generateAttendancePlan(
  details: string,
  role: AttendanceRole = 'STUDENT'
): Promise<AttendanceResponse> {
  const roleContext =
    role === 'STUDENT'
      ? 'ROLE: Student Attendance Advisor (TU 80% mandatory rule). Calculate attendance %, classes needed for 80%, and draft formal application to BCA Coordinator.'
      : role === 'TEACHER'
      ? 'ROLE: Faculty Attendance AI in MEGACONNECT. Evaluate lecture punctuality %, suggest substitute/makeup class schedule, and draft HOD handover notice.'
      : 'ROLE: Staff HR Attendance AI in MEGACONNECT. Evaluate monthly shift compliance %, overtime hours, and draft Admin Officer memo.';

  const rawText = await generateWithFallback(
    `${roleContext}\nOUTPUT: Strict JSON matching schema.\n\nInput Data: ${details}`,
    {
      type: Type.OBJECT,
      properties: {
        role: { type: Type.STRING },
        metricLabel: { type: Type.STRING },
        percentage: { type: Type.NUMBER },
        status: { type: Type.STRING },
        actionPlan: { type: Type.STRING },
        advisorNote: { type: Type.STRING },
        draftDocument: { type: Type.STRING },
      },
      required: ['role', 'metricLabel', 'percentage', 'status', 'actionPlan', 'advisorNote', 'draftDocument'],
    }
  );
  return JSON.parse(rawText);
}

export async function generateNoticeSummary(rawNotice: string): Promise<NoticeResponse> {
  const rawText = await generateWithFallback(
    `${SYSTEM_PROMPTS.notices}\n\nRaw Notice Text: ${rawNotice}`,
    {
      type: Type.OBJECT,
      properties: {
        headline: { type: Type.STRING },
        tldr: { type: Type.ARRAY, items: { type: Type.STRING } },
        deadlines: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              event: { type: Type.STRING },
              date: { type: Type.STRING },
            },
            required: ['event', 'date'],
          },
        },
        requiredDocs: { type: Type.ARRAY, items: { type: Type.STRING } },
        targetAudience: { type: Type.STRING },
      },
      required: ['headline', 'tldr', 'deadlines', 'requiredDocs', 'targetAudience'],
    }
  );
  return JSON.parse(rawText);
}