import { useState, useEffect, useCallback } from 'react';
import {
  CalendarCheck2,
  GraduationCap,
  LibraryBig,
  LifeBuoy,
  Loader2,
  MessageSquareText,
  Newspaper,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AttendanceResponse,
  AttendanceRole,
  CampusResponse,
  ResourceResponse,
  StudyResponse,
  TabType,
  UserRole,
} from './types/campus';
import {
  generateAttendancePlan,
  generateCampusHelp,
  generateResourceCheck,
  generateStudyKit,
} from './services/geminiService';
import { CampusPulseBar } from './components/CampusPulseBar';
import { Header } from './components/Header';
import { StudyBuddyView } from './components/StudyBuddyView';
import { CampusHelpdeskView } from './components/CampusHelpdeskView';
import { AttendanceView } from './components/AttendanceView';
import { NoticeSimplifierView } from './components/NoticeSimplifierView';
import { ResourceManagerView } from './components/ResourceManagerView';
import { LoginScreen, type AuthUser } from './components/LoginScreen';
import { RoleCommandCenter, type LabSubmission } from './components/RoleCommandCenter';

const PRESETS: Record<Exclude<TabType, 'notices'>, { label: string; text: string }[]> = {
  academics: [
    {
      label: 'DBMS ACID Properties',
      text: 'Explain ACID properties in DBMS with real-world banking failure examples for TU board exam.',
    },
    {
      label: 'Cloud VMs vs Containers',
      text: 'Difference between Virtual Machines and Docker Containers in Cloud Computing.',
    },
  ],
  assistant: [
    {
      label: '7th Sem Exam Form & Library',
      text: 'What is the procedure for filling out the BCA 7th semester exam form, late fee rules, and library timings?',
    },
    {
      label: 'Find BCA Dept & Coordinator',
      text: 'Where is the BCA Coordinator cabin located and what is the process for project proposal approval?',
    },
  ],
  attendance: [
    {
      label: 'Student: 72% Shortage (Medical)',
      text: 'Student: BCA 7th Sem, Subject: Cloud Computing. Total classes: 25, Attended: 18 (72%). Reason: 3 days viral fever. Calculate recovery & write application.',
    },
    {
      label: 'Teacher: Faculty Leave & Substitute',
      text: 'Faculty: Prof. Sharma (Database Admin). Delivered 22/24 scheduled lectures (91.6%). Need 1 day leave tomorrow—suggest makeup/substitute plan & write HOD handover.',
    },
    {
      label: 'Staff: Admin Shift & Overtime',
      text: 'Staff: IT Lab Technician. Worked 24/26 duty days + 6 extra hours during hackathon setup. Calculate compliance & draft Admin Officer memo.',
    },
  ],
  resources: [
    {
      label: 'Reserve Database Systems Book',
      text: 'Check availability of "Database System Concepts (Korth)" in Central Library and reserve 1 copy for BCA 7th Sem.',
    },
    {
      label: 'Book IT Lab 2 for Project Demo',
      text: 'Check if IT Lab 2 with projector is free tomorrow from 1:00 PM to 3:00 PM for BCA project testing.',
    },
  ],
  services: [
    {
      label: 'Lab 2 Wi-Fi & Projector Down',
      text: 'Internet is down on 4 PCs in Computer Lab 2 and the projector HDMI cable is not working; practical class starts at 12:00 PM.',
    },
    {
      label: 'Lost & Found: HP Laptop Charger',
      text: 'Lost my black HP 65W Type-C laptop charger in Seminar Hall A after morning session. Please log a Lost & Found alert.',
    },
  ],
};

const PLACEHOLDERS: Record<Exclude<TabType, 'notices'>, string> = {
  academics: 'Type your syllabus topic or question here (e.g., Explain Normalization in DBMS)...',
  assistant: 'Ask about college schedules, fees, departments, or TU procedures...',
  attendance: 'Enter your attendance details, leave request, or shift summary...',
  resources: 'Type the library book, IT lab, or seminar hall you want to check or book...',
  services: 'Describe your campus complaint, facility issue, or lost & found item...',
};

export default function App() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [activeTab, setActiveTab] = useState<TabType>('academics');
  const [popupOpen, setPopupOpen] = useState<boolean>(false);
  const [input, setInput] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [attendanceRole, setAttendanceRole] = useState<AttendanceRole>('STUDENT');

  const [studyData, setStudyData] = useState<StudyResponse | null>(null);
  const [campusData, setCampusData] = useState<CampusResponse | null>(null);
  const [attendanceData, setAttendanceData] = useState<AttendanceResponse | null>(null);
  const [resourceData, setResourceData] = useState<ResourceResponse | null>(null);
  const [serviceNote, setServiceNote] = useState<string>('');

  const [submissions, setSubmissions] = useState<LabSubmission[]>([]);

  const fetchSubmissions = useCallback(async () => {
    const token = sessionStorage.getItem('mega_token');
    if (!token) return;
    try {
      const res = await fetch('http://localhost:5000/api/submissions', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setSubmissions(await res.json());
      }
    } catch {
      // Ignore if backend offline
    }
  }, []);

  useEffect(() => {
    if (currentUser) {
      fetchSubmissions();
    }
  }, [currentUser, fetchSubmissions]);

  useEffect(() => {
    if (!popupOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopupOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [popupOpen]);

  const applyRoleDefaults = (role: UserRole) => {
    if (role === 'TEACHER') {
      setAttendanceRole('TEACHER');
      setActiveTab('attendance');
    } else if (role === 'ADMIN') {
      setActiveTab('services');
    } else {
      setAttendanceRole('STUDENT');
      setActiveTab('academics');
    }
    setInput('');
    setPopupOpen(false);
  };

  const handleLogin = (user: AuthUser) => {
    setCurrentUser(user);
    applyRoleDefaults(user.role);
    setError('');
  };

  const handleLogout = () => {
    sessionStorage.removeItem('mega_token');
    setCurrentUser(null);
    setInput('');
    setPopupOpen(false);
    setError('');
  };

  if (!currentUser) {
    return <LoginScreen onLogin={handleLogin} />;
  }

  const handleOpenModulePopup = (tab: TabType) => {
    setActiveTab(tab);
    setInput('');
    setServiceNote('');
    setError('');
    setPopupOpen(true);
  };

  const handleRunAI = async () => {
    if (!input.trim() || activeTab === 'notices') return;
    setLoading(true);
    setError('');
    setServiceNote('');
    try {
      if (activeTab === 'academics') {
        setStudyData(await generateStudyKit(input));
      } else if (activeTab === 'assistant') {
        setCampusData(await generateCampusHelp(input));
      } else if (activeTab === 'attendance') {
        setAttendanceData(await generateAttendancePlan(input, attendanceRole));
      } else if (activeTab === 'resources') {
        setResourceData(await generateResourceCheck(input));
      } else {
        setServiceNote(`Logged request from ${currentUser.name}: "${input.trim()}"`);
        setInput('');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'API call failed');
    } finally {
      setLoading(false);
    }
  };

  const modules: {
    id: TabType;
    title: string;
    desc: string;
    icon: typeof GraduationCap;
    iconBg: string;
  }[] = [
    {
      id: 'academics',
      title: '1. Smart Academics',
      desc: 'Notes, MCQs & Viva Prep',
      icon: GraduationCap,
      iconBg: 'bg-slate-900 text-white',
    },
    {
      id: 'assistant',
      title: '2. AI College Assistant',
      desc: 'Schedules, Fees & Dept Info',
      icon: MessageSquareText,
      iconBg: 'bg-slate-800 text-white',
    },
    {
      id: 'attendance',
      title: '3. Smart Attendance',
      desc: 'QR Check-in & 80% Guard',
      icon: CalendarCheck2,
      iconBg: 'bg-slate-900 text-white',
    },
    {
      id: 'notices',
      title: '4. Connected Notices',
      desc: 'Circulars & AI Summarizer',
      icon: Newspaper,
      iconBg: 'bg-slate-800 text-white',
    },
    {
      id: 'resources',
      title: '5. Smart Resources',
      desc: 'Library, Labs & Halls',
      icon: LibraryBig,
      iconBg: 'bg-slate-900 text-white',
    },
    {
      id: 'services',
      title: '6. Student Services',
      desc: 'Complaints & Lost/Found',
      icon: LifeBuoy,
      iconBg: 'bg-slate-800 text-white',
    },
  ];

  const activeModuleMeta = modules.find((m) => m.id === activeTab) || modules[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 p-4 sm:p-7">
      <div className="max-w-7xl mx-auto space-y-6">
        <CampusPulseBar onOpenLibrary={() => handleOpenModulePopup('resources')} />
        <Header
          onOpenNotices={() => handleOpenModulePopup('notices')}
          currentUser={currentUser}
          onLogout={handleLogout}
        />

        <RoleCommandCenter
          role={currentUser.role}
          studentName={currentUser.name}
          submissions={submissions}
          onRefreshSubmissions={fetchSubmissions}
          onJumpToTab={handleOpenModulePopup}
        />

        {/* Clean Module Launcher Cards — Only Visible in Student Section */}
        {currentUser.role === 'STUDENT' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2 mb-3.5">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Campus Modules</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select a tool to open its workspace
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              {modules.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleOpenModulePopup(item.id)}
                    className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-slate-300 hover:shadow-xs p-3.5 text-left transition-all duration-150 cursor-pointer"
                  >
                    <div className={`rounded-lg p-2.5 shrink-0 ${item.iconBg}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-xs text-slate-900 truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {item.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Fresh Centered Popup Modal */}
      {popupOpen && (
        <div
          onClick={() => setPopupOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[88vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-xl space-y-5"
          >
            {/* Popup Top Bar */}
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className={`rounded-lg p-2.5 text-white ${activeModuleMeta.iconBg}`}>
                  <activeModuleMeta.icon className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    {activeModuleMeta.title}
                  </h3>
                  <p className="text-xs text-slate-500">{activeModuleMeta.desc}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="hidden sm:inline-block text-xs font-medium text-slate-600 bg-slate-100 border border-slate-200 px-3 py-1 rounded-full">
                  {currentUser.role} · {currentUser.department}
                </span>
                <button
                  type="button"
                  onClick={() => setPopupOpen(false)}
                  aria-label="Close popup"
                  className="rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 p-2 text-slate-600 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Quick Module Switcher Inside Popup */}
            <div className="flex flex-wrap gap-1.5">
              {modules.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(m.id);
                    setInput('');
                    setError('');
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                    activeTab === m.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {m.title}
                </button>
              ))}
            </div>

            {/* Input Console Inside Popup */}
            {activeTab !== 'notices' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-600">
                    Examples:
                  </span>
                  {PRESETS[activeTab].map((p, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setInput(p.text)}
                      className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:border-slate-400 hover:text-slate-950 transition cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={3}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={PLACEHOLDERS[activeTab]}
                  className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-sm text-slate-900 placeholder-slate-400 focus:border-slate-700 focus:outline-none transition"
                />

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPopupOpen(false)}
                    className="rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-4 py-2 text-xs font-medium text-slate-700 transition cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={handleRunAI}
                    disabled={loading || !input.trim()}
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 hover:bg-slate-800 px-4 py-2 text-xs font-medium text-white disabled:opacity-50 transition cursor-pointer"
                  >
                    {loading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    {loading ? 'Processing...' : 'Run Assistant'}
                  </button>
                </div>

                {serviceNote && (
                  <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs font-medium text-slate-800">
                    {serviceNote}
                  </div>
                )}

                {error && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">
                    {error}
                  </div>
                )}
              </div>
            )}

            {/* Active Module Result View Inside Popup */}
            <div className="pt-1">
              {activeTab === 'academics' && studyData && <StudyBuddyView data={studyData} />}
              {activeTab === 'assistant' && campusData && <CampusHelpdeskView data={campusData} />}
              {activeTab === 'attendance' && (
                <AttendanceView
                  data={attendanceData}
                  selectedRole={attendanceRole}
                  userRole={currentUser.role}
                  onRoleChange={(role) => {
                    setAttendanceRole(role);
                    setInput('');
                  }}
                />
              )}
              {activeTab === 'notices' && <NoticeSimplifierView />}
              {activeTab === 'resources' && <ResourceManagerView data={resourceData} />}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}