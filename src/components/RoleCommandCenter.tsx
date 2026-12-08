import { useState, useEffect, useCallback, type FormEvent, type ChangeEvent } from 'react';
import {
  CheckCircle2,
  QrCode,
  UploadCloud,
  FileUp,
  Sparkles,
  XCircle,
  Send,
  UserCheck,
  Ban,
  BookMarked,
  History,
  Users,
  Megaphone,
  X,
} from 'lucide-react';
import type { IssueResponse, UserRole } from '../types/campus';
import {
  auditAssignmentSubmission,
  extractTextFromFile,
  getAdminCampusData,
  type CampusKnowledgeItem,
  type PdfAuditResult,
} from '../services/geminiService';

export interface LabSubmission {
  id: number | string;
  subCode?: string;
  student: string;
  semester: string;
  subject: string;
  topic: string;
  repoOrFile: string;
  status: 'PENDING' | 'GRADED' | 'REJECTED';
}

export interface ReportedCampusTicket extends Omit<IssueResponse, 'status'> {
  rawIssue: string;
  reportedBy: string;
  reportedAt: string;
  status: 'OPEN' | 'TEAM DISPATCHED' | 'RESOLVED';
}

export interface AssignedHomework {
  id: string;
  semester: string;
  subject: string;
  title: string;
  instructions: string;
  dueDate: string;
  fileName?: string;
  assignedBy: string;
}

interface CampusMember {
  campusId: string;
  name: string;
  email: string;
  role: 'STUDENT' | 'TEACHER' | 'ADMIN';
  department: string;
  attendance: string;
  graduated: number;
  active: number;
}

interface AuditEntry {
  id: number;
  actor: string;
  action: string;
  timestamp: string;
}

interface Props {
  role: UserRole;
  studentName: string;
  submissions: LabSubmission[];
  reportedTickets?: ReportedCampusTicket[];
  onDispatchTicket?: (ticketId: string) => void;
  onResolveTicket?: (ticketId: string) => void;
  onRefreshSubmissions: () => void;
  onJumpToTab: (
    tab: 'academics' | 'assistant' | 'attendance' | 'notices' | 'resources' | 'services'
  ) => void;
}

const BCA_7TH_SUBJECTS = [
  'Database Administration (CACS405)',
  'Cloud Computing',
  'Artificial Intelligence (CACS406)',
  'Mathematics II',
];

const REJECT_STORAGE_KEY = 'mega_rejected_submissions';
const LOCAL_NOTICES_KEY = 'mega_published_notices';
const ADMIN_KB_STORAGE_KEY = 'mega_admin_campus_data';
const HOMEWORK_STORAGE_KEY = 'mega_assigned_homework';

const readSavedHomework = (): AssignedHomework[] => {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(HOMEWORK_STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const getAuthHeaders = () => ({
  'Content-Type': 'application/json',
  Authorization: `Bearer ${sessionStorage.getItem('mega_token') || ''}`,
});

export function RoleCommandCenter({
  role,
  studentName,
  submissions,
  reportedTickets = [],
  onDispatchTicket,
  onResolveTicket,
  onRefreshSubmissions,
  onJumpToTab,
}: Props) {
  const [selectedSubject, setSelectedSubject] = useState<string>(BCA_7TH_SUBJECTS[0]);
  const [topic, setTopic] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submittingStudent, setSubmittingStudent] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState('');

  // Teacher filter, AI audit, reject & homework states
  const [teacherClass, setTeacherClass] = useState<string>('BCA 7th Sem');
  const [teacherSubject, setTeacherSubject] = useState<string>('ALL');
  const [auditingSubCode, setAuditingSubCode] = useState<string | null>(null);
  const [auditReports, setAuditReports] = useState<Record<string, PdfAuditResult>>({});
  const [rejectedReasons, setRejectedReasons] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(REJECT_STORAGE_KEY) || '{}');
    } catch {
      return {};
    }
  });

  const [assignedHomework, setAssignedHomework] = useState<AssignedHomework[]>(() =>
    readSavedHomework()
  );
  const [showHomeworkForm, setShowHomeworkForm] = useState(false);
  const [hwSemester, setHwSemester] = useState('BCA 7th Sem');
  const [hwSubject, setHwSubject] = useState<string>(BCA_7TH_SUBJECTS[0]);
  const [hwTitle, setHwTitle] = useState('');
  const [hwDueDate, setHwDueDate] = useState('');
  const [hwInstructions, setHwInstructions] = useState('');
  const [hwFile, setHwFile] = useState<File | null>(null);
  const [hwPostedMsg, setHwPostedMsg] = useState('');

  useEffect(() => {
    try {
      sessionStorage.setItem(REJECT_STORAGE_KEY, JSON.stringify(rejectedReasons));
    } catch {
      // Ignore storage quota errors
    }
  }, [rejectedReasons]);

  useEffect(() => {
    try {
      sessionStorage.setItem(HOMEWORK_STORAGE_KEY, JSON.stringify(assignedHomework));
    } catch {
      // Ignore storage quota errors
    }
  }, [assignedHomework]);

  const [noticeTag, setNoticeTag] = useState('Exam Cell');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticePublishedMsg, setNoticePublishedMsg] = useState('');
  const [campusUsers, setCampusUsers] = useState<CampusMember[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [alumniCount, setAlumniCount] = useState<number>(0);

  // Admin Campus Records (RAG / AI Knowledge Base)
  const [kbCategory, setKbCategory] = useState<'BOOK' | 'FACILITY' | 'INFO'>('BOOK');
  const [kbTitle, setKbTitle] = useState('');
  const [kbDetails, setKbDetails] = useState('');
  const [kbLocation, setKbLocation] = useState('');
  const [kbSavedMsg, setKbSavedMsg] = useState('');
  const [campusRecords, setCampusRecords] = useState<CampusKnowledgeItem[]>(() =>
    getAdminCampusData()
  );

  const fetchAdminOverview = useCallback(async () => {
    if (role !== 'ADMIN') return;
    try {
      const res = await fetch('http://localhost:5000/api/admin/overview', {
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setCampusUsers(data.users.filter((u: CampusMember) => u.role !== 'ADMIN'));
        setAuditLogs(data.auditLogs);
        setAlumniCount(data.alumni.length);
      }
    } catch {
      // Ignore if backend offline
    }
  }, [role]);

  useEffect(() => {
    fetchAdminOverview();
  }, [fetchAdminOverview]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setSelectedFile(file);
  };

  const handleHomeworkFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setHwFile(file);
  };

  const handleStudentSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || submittingStudent) return;

    setSubmittingStudent(true);
    setUploadSuccess('');

    const fileName =
      selectedFile?.name || `${selectedSubject.split(' ')[0].toLowerCase()}_notes.pdf`;

    try {
      const res = await fetch('http://localhost:5000/api/submissions', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          semester: 'BCA 7th Sem',
          subject: selectedSubject,
          topic: topic.trim(),
          repoOrFile: fileName,
        }),
      });

      if (res.ok) {
        setTopic('');
        setSelectedFile(null);
        setUploadSuccess('Uploaded and queued for instructor review.');
        onRefreshSubmissions();
        setTimeout(() => setUploadSuccess(''), 3500);
      }
    } catch {
      // Handle error
    } finally {
      setSubmittingStudent(false);
    }
  };

  const handleAssignHomework = async (e: FormEvent) => {
    e.preventDefault();
    if (!hwTitle.trim()) return;

    const newHw: AssignedHomework = {
      id: `HW-${Date.now()}`,
      semester: hwSemester,
      subject: hwSubject,
      title: hwTitle.trim(),
      instructions: hwInstructions.trim() || 'Complete the assignment and upload your file.',
      dueDate: hwDueDate.trim() || 'Upcoming Class',
      fileName: hwFile?.name || '',
      assignedBy: 'Course Instructor',
    };

    setAssignedHomework((prev) => [newHw, ...prev]);
    setHwTitle('');
    setHwDueDate('');
    setHwInstructions('');
    setHwFile(null);
    setShowHomeworkForm(false);
    setHwPostedMsg(`Homework "${newHw.title}" assigned to ${newHw.semester}.`);
    setTimeout(() => setHwPostedMsg(''), 3500);

    try {
      await fetch('http://localhost:5000/api/homework', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(newHw),
      });
    } catch {
      // Keep local homework entry if backend route is not yet defined
    }
  };

  const handleGradeSubmission = async (subCode: string) => {
    setRejectedReasons((prev) => {
      const copy = { ...prev };
      delete copy[subCode];
      return copy;
    });
    try {
      const res = await fetch(`http://localhost:5000/api/submissions/${subCode}/grade`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        onRefreshSubmissions();
      }
    } catch {
      // Handle error
    }
  };

  const applyAutoReject = async (sub: LabSubmission, reason: string) => {
    const code = sub.subCode || String(sub.id);
    setRejectedReasons((prev) => ({ ...prev, [code]: reason }));

    if (!sub.subCode) return;
    try {
      const res = await fetch(`http://localhost:5000/api/submissions/${sub.subCode}/reject`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify({ reason }),
      });
      if (res.ok) {
        onRefreshSubmissions();
      }
    } catch {
      // Keep local rejected state if backend route is not yet defined
    }
  };

  const handleRejectSubmission = async (sub: LabSubmission) => {
    const code = sub.subCode || String(sub.id);
    const aiFault = auditReports[code]?.faults?.[0] || auditReports[code]?.summaryNote;
    const reason =
      aiFault || 'Rejected by instructor: Submission does not match topic requirements.';
    await applyAutoReject(sub, reason);
  };

  const handleAiAuditSubmission = async (sub: LabSubmission) => {
    const code = sub.subCode || String(sub.id);
    setAuditingSubCode(code);
    try {
      let extractedText = '';
      if (selectedFile) {
        try {
          extractedText = await extractTextFromFile(selectedFile);
        } catch {
          extractedText = '';
        }
      }

      const report = await auditAssignmentSubmission({
        subject: sub.subject,
        topic: sub.topic,
        fileName: sub.repoOrFile,
        extractedText,
      });
      setAuditReports((prev) => ({ ...prev, [code]: report }));

      if (!report.approved) {
        const autoReason =
          report.faults?.[0] ||
          report.summaryNote ||
          'Automatically rejected by AI Audit due to submission faults.';
        await applyAutoReject(sub, autoReason);
      }
    } catch (err) {
      setAuditReports((prev) => ({
        ...prev,
        [code]: {
          approved: false,
          score: 0,
          faults: [err instanceof Error ? err.message : 'AI audit failed'],
          summaryNote: 'Could not complete automated check.',
        },
      }));
    } finally {
      setAuditingSubCode(null);
    }
  };

  const saveNoticeToSession = (item: {
    id: string;
    tag: string;
    postedBy: string;
    date: string;
    title: string;
    body: string;
  }) => {
    try {
      const existing = JSON.parse(sessionStorage.getItem(LOCAL_NOTICES_KEY) || '[]');
      const next = [item, ...(Array.isArray(existing) ? existing : [])];
      sessionStorage.setItem(LOCAL_NOTICES_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handlePublishNotice = async (e: FormEvent) => {
    e.preventDefault();
    if (!noticeTitle.trim() || !noticeBody.trim()) return;

    const cleanTitle = noticeTitle.trim();
    const cleanBody = noticeBody.trim();
    const dateStr = new Date().toLocaleDateString();

    saveNoticeToSession({
      id: `N-${Date.now()}`,
      tag: noticeTag.toUpperCase(),
      postedBy: 'Admin Office · Mega College',
      date: dateStr,
      title: cleanTitle,
      body: cleanBody,
    });

    setNoticePublishedMsg(`Published "${cleanTitle}" to campus notices.`);
    setNoticeTitle('');
    setNoticeBody('');
    setTimeout(() => setNoticePublishedMsg(''), 4000);

    try {
      const res = await fetch('http://localhost:5000/api/notices', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          tag: noticeTag,
          date: dateStr,
          title: cleanTitle,
          body: cleanBody,
        }),
      });
      if (res.ok) {
        fetchAdminOverview();
      }
    } catch {
      // Local notice is already saved for Student & Teacher views
    }
  };

  const handleAddCampusRecord = (e: FormEvent) => {
    e.preventDefault();
    if (!kbTitle.trim() || !kbDetails.trim()) return;

    const entry: CampusKnowledgeItem = {
      id: `KB-${Date.now()}`,
      category: kbCategory,
      title: kbTitle.trim(),
      details: kbDetails.trim(),
      location: kbLocation.trim() || 'Main Campus',
    };

    try {
      const customOnly = JSON.parse(localStorage.getItem(ADMIN_KB_STORAGE_KEY) || '[]');
      const nextCustom = [entry, ...(Array.isArray(customOnly) ? customOnly : [])];
      localStorage.setItem(ADMIN_KB_STORAGE_KEY, JSON.stringify(nextCustom));
    } catch {
      // Ignore storage quota errors
    }

    setCampusRecords(getAdminCampusData());
    setKbTitle('');
    setKbDetails('');
    setKbLocation('');
    setKbSavedMsg(`Saved "${entry.title}" for AI Assistant & Resources.`);
    setTimeout(() => setKbSavedMsg(''), 3500);
  };

  const handleRemoveCustomRecord = (id: string) => {
    try {
      const customOnly = JSON.parse(localStorage.getItem(ADMIN_KB_STORAGE_KEY) || '[]');
      if (Array.isArray(customOnly)) {
        const filtered = customOnly.filter((item: CampusKnowledgeItem) => item.id !== id);
        localStorage.setItem(ADMIN_KB_STORAGE_KEY, JSON.stringify(filtered));
      }
    } catch {
      // Ignore storage errors
    }
    setCampusRecords(getAdminCampusData());
  };

  const toggleUserStatus = async (campusId: string) => {
    try {
      const res = await fetch(`http://localhost:5000/api/admin/users/${campusId}/toggle`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
      });
      if (res.ok) fetchAdminOverview();
    } catch {
      // Handle error
    }
  };

  const handleArchiveGraduated = async (campusId: string) => {
    try {
      const res = await fetch(`http://localhost:5000/api/admin/users/${campusId}/archive-alumni`, {
        method: 'POST',
        headers: getAuthHeaders(),
      });
      if (res.ok) fetchAdminOverview();
    } catch {
      // Handle error
    }
  };

  // 1. STUDENT VIEW — Clean Full-Width College Portal
  if (role === 'STUDENT') {
    const subjectFiles = submissions.filter((s) => s.subject === selectedSubject);

    return (
      <div className="space-y-5 mb-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div
            onClick={() => onJumpToTab('attendance')}
            className="rounded-xl border border-slate-200 border-t-4 border-t-emerald-600 bg-white p-4 hover:border-slate-300 hover:shadow-xs transition cursor-pointer"
          >
            <div className="text-xs font-medium text-slate-500">Attendance</div>
            <div className="text-lg font-bold text-slate-900 mt-1">84.0% · Eligible</div>
            <div className="text-xs text-slate-500 mt-1">Attendance & leave planner →</div>
          </div>

          <div
            onClick={() => onJumpToTab('academics')}
            className="rounded-xl border border-slate-200 border-t-4 border-t-blue-900 bg-white p-4 hover:border-slate-300 hover:shadow-xs transition cursor-pointer"
          >
            <div className="text-xs font-medium text-slate-500">Next Class</div>
            <div className="text-lg font-bold text-slate-900 mt-1">12:00 PM · Lab 2</div>
            <div className="text-xs text-slate-500 mt-1">Database Admin (CACS405) →</div>
          </div>

          <div
            onClick={() => onJumpToTab('notices')}
            className="rounded-xl border border-slate-200 border-t-4 border-t-indigo-700 bg-white p-4 hover:border-slate-300 hover:shadow-xs transition cursor-pointer"
          >
            <div className="text-xs font-medium text-slate-500">Notices</div>
            <div className="text-lg font-bold text-slate-900 mt-1">Campus Feed</div>
            <div className="text-xs text-slate-500 mt-1">Circulars & summaries →</div>
          </div>

          <div
            onClick={() => onJumpToTab('services')}
            className="rounded-xl border border-slate-200 border-t-4 border-t-amber-500 bg-white p-4 hover:border-slate-300 hover:shadow-xs transition cursor-pointer"
          >
            <div className="text-xs font-medium text-slate-500">Helpdesk</div>
            <div className="text-lg font-bold text-slate-900 mt-1">Support Desk</div>
            <div className="text-xs text-slate-500 mt-1">Complaints & lost items →</div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Notes & Lab Submissions</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Signed in as {studentName} · BCA 7th Sem
              </p>
            </div>
            <span className="text-xs font-medium text-slate-500">
              {submissions.length} submissions
            </span>
          </div>

          {assignedHomework.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-2.5">
              <div className="text-xs font-semibold text-amber-950">
                Homework Assigned by Instructor ({assignedHomework.length})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {assignedHomework.map((hw) => (
                  <div
                    key={hw.id}
                    className="rounded-lg border border-amber-200/80 bg-white p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">{hw.title}</span>
                      <span className="text-[11px] font-medium text-amber-900 bg-amber-100 px-2 py-0.5 rounded shrink-0">
                        Due: {hw.dueDate}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {hw.semester} · {hw.subject}
                    </div>
                    <p className="text-[11px] text-slate-700">{hw.instructions}</p>
                    {hw.fileName && (
                      <div className="text-[11px] font-mono text-slate-600 pt-0.5 truncate">
                        File: {hw.fileName}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {BCA_7TH_SUBJECTS.map((sub) => {
              const count = submissions.filter((s) => s.subject === sub).length;
              const active = selectedSubject === sub;
              return (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setSelectedSubject(sub)}
                  className={`rounded-lg border px-3.5 py-2 text-xs font-medium transition cursor-pointer ${
                    active
                      ? 'border-blue-950 bg-blue-950 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{sub}</span>
                  <span className={`ml-2 ${active ? 'text-blue-200' : 'text-slate-400'}`}>
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>

          <form
            onSubmit={handleStudentSubmit}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
          >
            <div className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
              <UploadCloud className="w-4 h-4 text-slate-500" />
              <span>New submission for</span>
              <span className="font-semibold text-slate-900">{selectedSubject}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Assignment or lab title"
                className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-900 focus:outline-none"
                required
              />

              <div className="flex gap-2">
                <label className="flex-1 flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 truncate cursor-pointer transition">
                  <FileUp className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span className="truncate">{selectedFile?.name || 'Select file'}</span>
                  <input
                    type="file"
                    accept=".pdf,.txt,.md,.doc,.docx"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>

                <button
                  type="submit"
                  disabled={submittingStudent}
                  className="rounded-lg bg-blue-950 hover:bg-blue-900 disabled:opacity-50 px-4 py-2 text-xs font-medium text-white shrink-0 transition cursor-pointer"
                >
                  {submittingStudent ? 'Saving...' : 'Upload'}
                </button>
              </div>
            </div>

            {uploadSuccess && (
              <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
                {uploadSuccess}
              </div>
            )}

            {subjectFiles.length > 0 && (
              <div className="pt-2 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {subjectFiles.map((f) => {
                  const code = f.subCode || String(f.id);
                  const rejectReason = rejectedReasons[code];
                  const statusLabel =
                    f.status === 'GRADED'
                      ? 'Approved'
                      : f.status === 'REJECTED' || rejectReason
                      ? 'Rejected'
                      : 'Pending';

                  return (
                    <div
                      key={code}
                      className="rounded-lg bg-white px-3.5 py-2.5 text-xs border border-slate-200 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">{f.topic}</div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {f.student} · <span className="font-mono">{f.repoOrFile}</span>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 shrink-0">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              statusLabel === 'Approved'
                                ? 'bg-emerald-600'
                                : statusLabel === 'Rejected'
                                ? 'bg-rose-600'
                                : 'bg-amber-500'
                            }`}
                          />
                          {statusLabel}
                        </span>
                      </div>

                      {statusLabel === 'Rejected' && (
                        <div className="rounded-md bg-rose-50/80 border border-rose-200/80 px-2.5 py-1.5 text-[11px] text-rose-900">
                          <span className="font-medium">Reason: </span>
                          {rejectReason ||
                            'Rejected during review. Please revise and upload again.'}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </form>
        </div>
      </div>
    );
  }

  // 2. TEACHER VIEW
  if (role === 'TEACHER') {
    const filteredSubmissions = submissions.filter((s) => {
      const matchClass = teacherClass === 'ALL' || s.semester === teacherClass;
      const matchSub = teacherSubject === 'ALL' || s.subject === teacherSubject;
      return matchClass && matchSub;
    });

    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 mb-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Student Submissions</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Assign homework, review uploaded lab work, run AI checks, or approve/reject entries
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowHomeworkForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 transition cursor-pointer"
            >
              <UploadCloud className="w-3.5 h-3.5 text-slate-600" />
              {showHomeworkForm ? 'Close Homework' : 'Assign Homework'}
            </button>
            <button
              type="button"
              onClick={() => onJumpToTab('attendance')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 px-3 py-1.5 text-xs font-medium text-white transition cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              Class QR
            </button>
          </div>
        </div>

        {hwPostedMsg && (
          <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
            {hwPostedMsg}
          </div>
        )}

        {showHomeworkForm && (
          <form
            onSubmit={handleAssignHomework}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
          >
            <div className="text-xs font-semibold text-slate-800">Assign Homework to Students</div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={hwSemester}
                onChange={(e) => setHwSemester(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-950 focus:outline-none"
              >
                <option value="BCA 7th Sem">BCA 7th Sem</option>
                <option value="BCA 5th Sem">BCA 5th Sem</option>
              </select>

              <select
                value={hwSubject}
                onChange={(e) => setHwSubject(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-950 focus:outline-none"
              >
                {BCA_7TH_SUBJECTS.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={hwDueDate}
                onChange={(e) => setHwDueDate(e.target.value)}
                placeholder="Due date (e.g., Dec 12, 2026)"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:border-blue-950 focus:outline-none"
              />
            </div>

            <input
              type="text"
              value={hwTitle}
              onChange={(e) => setHwTitle(e.target.value)}
              placeholder="Homework title (e.g., Lab 4: Normalization & SQL Queries)"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:border-blue-950 focus:outline-none"
              required
            />

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={hwInstructions}
                onChange={(e) => setHwInstructions(e.target.value)}
                placeholder="Instructions or submission guidelines..."
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:border-blue-950 focus:outline-none"
              />

              <label className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 max-w-full sm:max-w-[210px] truncate cursor-pointer transition">
                <FileUp className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span className="truncate">{hwFile?.name || 'Attach file'}</span>
                <input
                  type="file"
                  accept=".pdf,.txt,.md,.doc,.docx"
                  onChange={handleHomeworkFileChange}
                  className="hidden"
                />
              </label>

              <button
                type="submit"
                className="rounded-lg bg-blue-950 hover:bg-blue-900 px-4 py-2 text-xs font-medium text-white shrink-0 transition cursor-pointer"
              >
                Post Homework
              </button>
            </div>
          </form>
        )}

        {assignedHomework.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2">
            <div className="text-xs font-semibold text-slate-800">
              Assigned Homework ({assignedHomework.length})
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {assignedHomework.map((hw) => (
                <div
                  key={hw.id}
                  className="rounded-lg border border-slate-200 bg-white p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{hw.title}</span>
                    <span className="text-[11px] text-slate-500 shrink-0">Due: {hw.dueDate}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {hw.semester} · {hw.subject}
                  </div>
                  <p className="text-[11px] text-slate-700">{hw.instructions}</p>
                  {hw.fileName && (
                    <div className="text-[11px] font-mono text-slate-600 pt-0.5 truncate">
                      File: {hw.fileName}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={teacherClass}
            onChange={(e) => setTeacherClass(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-950 focus:outline-none"
          >
            <option value="BCA 7th Sem">BCA 7th Sem</option>
            <option value="BCA 5th Sem">BCA 5th Sem</option>
            <option value="ALL">All classes</option>
          </select>

          <select
            value={teacherSubject}
            onChange={(e) => setTeacherSubject(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-950 focus:outline-none"
          >
            <option value="ALL">All subjects</option>
            {BCA_7TH_SUBJECTS.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>

          <span className="text-xs text-slate-500 ml-auto">
            {filteredSubmissions.length} submissions
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {filteredSubmissions.map((sub) => {
            const code = sub.subCode || String(sub.id);
            const report = auditReports[code];
            const rejectReason = rejectedReasons[code];
            const isRejected = sub.status === 'REJECTED' || Boolean(rejectReason);
            const statusLabel =
              sub.status === 'GRADED' ? 'Approved' : isRejected ? 'Rejected' : 'Pending';

            return (
              <div
                key={code}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{sub.student}</div>
                      <div className="text-xs text-slate-500">
                        {sub.semester} · {sub.subject}
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 shrink-0">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          statusLabel === 'Approved'
                            ? 'bg-emerald-600'
                            : statusLabel === 'Rejected'
                            ? 'bg-rose-600'
                            : 'bg-amber-500'
                        }`}
                      />
                      {statusLabel}
                    </span>
                  </div>

                  <p className="text-xs font-medium text-slate-800 pt-1">{sub.topic}</p>
                  <div className="text-[11px] font-mono text-slate-500 truncate">
                    {sub.repoOrFile}
                  </div>

                  {report && (
                    <div className="mt-2 rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-700 space-y-1">
                      <div className="flex items-center justify-between font-medium text-slate-900">
                        <span>{report.approved ? 'Check passed' : 'Issues flagged'}</span>
                        <span className="text-slate-500">{report.score}/100</span>
                      </div>
                      <p className="text-[11px] text-slate-600">{report.summaryNote}</p>
                      {report.faults.length > 0 && (
                        <ul className="list-disc pl-4 text-[11px] text-rose-800 space-y-0.5">
                          {report.faults.map((f, i) => (
                            <li key={i}>{f}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>

                {statusLabel === 'Pending' && sub.subCode ? (
                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => handleAiAuditSubmission(sub)}
                      disabled={auditingSubCode === code}
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 py-1.5 text-xs font-medium text-slate-800 transition cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-slate-600" />
                      {auditingSubCode === code ? 'Checking...' : 'AI Audit'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleGradeSubmission(sub.subCode!)}
                      className="flex-1 rounded-lg bg-blue-950 hover:bg-blue-900 py-1.5 text-xs font-medium text-white transition cursor-pointer"
                    >
                      Approve
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRejectSubmission(sub)}
                      className="flex-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 py-1.5 text-xs font-medium text-rose-800 transition cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                ) : statusLabel === 'Rejected' ? (
                  <div className="rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs text-rose-900">
                    <div className="font-medium flex items-center gap-1">
                      <XCircle className="w-3.5 h-3.5 shrink-0 text-rose-700" />
                      Rejected
                    </div>
                    <p className="text-[11px] mt-0.5 text-rose-800">
                      {rejectReason || 'Submission did not meet assignment guidelines.'}
                    </p>
                  </div>
                ) : (
                  <div className="text-xs text-emerald-700 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approved
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 3. ADMIN CONTROL CENTER
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 mb-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Campus Administration</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Dispatch technical support, publish notices, manage AI reference records, and review accounts
          </p>
        </div>
        <button
          type="button"
          onClick={() => onJumpToTab('services')}
          className="rounded-lg bg-blue-950 hover:bg-blue-900 px-3.5 py-2 text-xs font-medium text-white transition cursor-pointer"
        >
          Open Services
        </button>
      </div>

      {/* Reported Issues Queue for Technical Team Dispatch */}
      {reportedTickets.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-slate-800">
                Reported Issues & Technical Dispatch ({reportedTickets.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Issues submitted via Student Services appear here to dispatch technical support
              </p>
            </div>
          </div>

          <div className="space-y-2.5 max-h-64 overflow-y-auto">
            {reportedTickets.map((t) => (
              <div
                key={t.ticketId}
                className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-slate-900">{t.ticketId}</span>
                    <span className="text-slate-500">· {t.department}</span>
                    <span className="text-slate-500">· {t.priority}</span>
                    <span className="text-slate-500">· SLA: {t.sla}</span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 ml-auto sm:ml-1">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          t.status === 'RESOLVED'
                            ? 'bg-emerald-600'
                            : t.status === 'TEAM DISPATCHED'
                            ? 'bg-blue-600'
                            : 'bg-amber-500'
                        }`}
                      />
                      {t.status === 'TEAM DISPATCHED'
                        ? 'Team Dispatched'
                        : t.status === 'RESOLVED'
                        ? 'Resolved'
                        : 'Open'}
                    </span>
                  </div>

                  <p className="font-medium text-slate-900">“{t.rawIssue}”</p>
                  <p className="text-[11px] text-slate-600">{t.formalSummary}</p>
                  <div className="text-[11px] text-slate-500">
                    Reported by {t.reportedBy} at {t.reportedAt}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {t.status === 'OPEN' && (
                    <button
                      type="button"
                      onClick={() => onDispatchTicket?.(t.ticketId)}
                      className="rounded-lg bg-blue-950 hover:bg-blue-900 px-3 py-1.5 text-xs font-medium text-white transition cursor-pointer"
                    >
                      Dispatch Tech Team
                    </button>
                  )}
                  {t.status !== 'RESOLVED' && (
                    <button
                      type="button"
                      onClick={() => onResolveTicket?.(t.ticketId)}
                      className="rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 transition cursor-pointer"
                    >
                      Resolve
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Admin Campus Records for AI Assistant & Smart Resources */}
      <form
        onSubmit={handleAddCampusRecord}
        className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-medium text-slate-800 flex items-center gap-1.5">
            <BookMarked className="w-4 h-4 text-slate-600" />
            Add Verified Campus Record (Books, Labs & College Info)
          </div>
          <span className="text-[11px] text-slate-500">Used by AI Assistant & Resources</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
          <select
            value={kbCategory}
            onChange={(e) => setKbCategory(e.target.value as 'BOOK' | 'FACILITY' | 'INFO')}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-950 focus:outline-none"
          >
            <option value="BOOK">Library Book</option>
            <option value="FACILITY">Lab / Hall / Facility</option>
            <option value="INFO">College / Fee / Dept Info</option>
          </select>

          <input
            type="text"
            value={kbTitle}
            onChange={(e) => setKbTitle(e.target.value)}
            placeholder="Name (e.g., Operating System Concepts)"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:border-blue-950 focus:outline-none"
            required
          />

          <input
            type="text"
            value={kbDetails}
            onChange={(e) => setKbDetails(e.target.value)}
            placeholder="Availability / details (e.g., 3 copies left)"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:border-blue-950 focus:outline-none"
            required
          />

          <div className="flex gap-2">
            <input
              type="text"
              value={kbLocation}
              onChange={(e) => setKbLocation(e.target.value)}
              placeholder="Location (e.g., Library Rack A2)"
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:border-blue-950 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-blue-950 hover:bg-blue-900 px-3.5 py-2 text-xs font-medium text-white shrink-0 transition cursor-pointer"
            >
              Add
            </button>
          </div>
        </div>

        {kbSavedMsg && (
          <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
            {kbSavedMsg}
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          {campusRecords.map((rec) => {
            const isCustom =
              rec.id.startsWith('KB-') && !['KB-1', 'KB-2', 'KB-3'].includes(rec.id);
            return (
              <div
                key={rec.id}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700"
              >
                <span className="font-medium text-slate-900">{rec.title}</span>
                <span className="text-slate-500">· {rec.details}</span>
                <span className="text-slate-400">({rec.location})</span>
                {isCustom && (
                  <button
                    type="button"
                    onClick={() => handleRemoveCustomRecord(rec.id)}
                    aria-label={`Remove ${rec.title}`}
                    className="text-slate-400 hover:text-rose-700 transition cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </form>

      <form
        onSubmit={handlePublishNotice}
        className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
      >
        <div className="text-xs font-medium text-slate-800 flex items-center gap-1.5">
          <Megaphone className="w-4 h-4 text-slate-600" />
          Post a campus notice
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
          <select
            value={noticeTag}
            onChange={(e) => setNoticeTag(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-950 focus:outline-none"
          >
            <option value="Exam Cell">Exam Cell</option>
            <option value="Fee Deadline">Fee Deadline</option>
            <option value="Holiday Notice">Holiday Notice</option>
            <option value="Urgent Alert">Urgent Alert</option>
          </select>

          <input
            type="text"
            value={noticeTitle}
            onChange={(e) => setNoticeTitle(e.target.value)}
            placeholder="Notice title"
            className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-950 focus:outline-none"
            required
          />
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={noticeBody}
            onChange={(e) => setNoticeBody(e.target.value)}
            placeholder="Notice details and key dates"
            className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-950 focus:outline-none"
            required
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 px-4 py-2 text-xs font-medium text-white shrink-0 transition cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            Publish
          </button>
        </div>

        {noticePublishedMsg && (
          <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
            {noticePublishedMsg}
          </div>
        )}
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
              <History className="w-4 h-4 text-slate-600" />
              Activity Log
            </h3>
            <span className="text-xs text-slate-500">Archived alumni: {alumniCount}</span>
          </div>
          <div className="space-y-2 text-xs text-slate-700 max-h-52 overflow-y-auto">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="flex justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 border border-slate-100"
              >
                <span>
                  <strong className="font-medium text-slate-900">{log.actor}:</strong> {log.action}
                </span>
                <span className="text-slate-400 font-mono shrink-0">{log.timestamp}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
          <h3 className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
            <Users className="w-4 h-4 text-slate-600" />
            Campus Users
          </h3>

          <div className="space-y-2 max-h-52 overflow-y-auto">
            {campusUsers.map((u) => (
              <div
                key={u.campusId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 border border-slate-200 bg-slate-50/50 text-xs"
              >
                <div>
                  <div className="font-medium text-slate-900 flex items-center gap-1.5">
                    {u.name}
                    <span className="text-[11px] text-slate-500">· {u.role}</span>
                    {u.graduated === 1 && (
                      <span className="text-[11px] text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded">
                        Graduated
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {u.campusId} · {u.department} · Attendance {u.attendance}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {u.graduated === 1 ? (
                    <button
                      type="button"
                      onClick={() => handleArchiveGraduated(u.campusId)}
                      className="rounded-md bg-blue-950 hover:bg-blue-900 px-2.5 py-1 text-[11px] font-medium text-white transition cursor-pointer"
                    >
                      Archive
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggleUserStatus(u.campusId)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition cursor-pointer"
                    >
                      {u.active === 1 ? (
                        <>
                          <UserCheck className="w-3 h-3 text-emerald-700" />
                          Active
                        </>
                      ) : (
                        <>
                          <Ban className="w-3 h-3 text-rose-700" />
                          Suspended
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}