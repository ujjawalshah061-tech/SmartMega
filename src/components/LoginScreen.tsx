import { useState, type FormEvent } from 'react';
import {
  GraduationCap,
  BookMarked,
  ShieldCheck,
  Lock,
  ArrowRight,
  User,
  Building,
  UserPlus,
  LogIn,
  Loader2,
  Calendar,
} from 'lucide-react';
import type { UserRole } from '../types/campus';

export interface AuthUser {
  name: string;
  campusId: string;
  email?: string;
  role: UserRole;
  department: string;
}

const DEMO_IDS: Record<UserRole, string> = {
  STUDENT: 'MEGA-BCA-2080-042',
  TEACHER: 'MEGA-FAC-109',
  ADMIN: 'MEGA-ADM-001',
};

const FACULTIES = [
  'BCA',
  'BBA',
  'BBM',
  'BBS',
  'Civil Engineering',
  'Computer Engineering',
];

const SEMESTERS = [
  '1st Sem',
  '2nd Sem',
  '3rd Sem',
  '4th Sem',
  '5th Sem',
  '6th Sem',
  '7th Sem',
  '8th Sem (Completed)',
];

const YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year (Completed)'];

const BATCH_YEARS = ['2076', '2077', '2078', '2079', '2080', '2081', '2082', '2083'];

const ADMIN_OFFICES = [
  'Central Administration',
  'Exam Cell & Records',
  'Accounts & Scholarship Desk',
  'IT & Infrastructure Cell',
];

export function LoginScreen({ onLogin }: { onLogin: (user: AuthUser) => void }) {
  const [isSignup, setIsSignup] = useState<boolean>(false);
  const [selectedRole, setSelectedRole] = useState<UserRole>('STUDENT');

  const [fullName, setFullName] = useState<string>('');
  const [faculty, setFaculty] = useState<string>('BCA');
  const [semesterOrYear, setSemesterOrYear] = useState<string>('7th Sem');
  const [batchYear, setBatchYear] = useState<string>('2080');
  const [adminOffice, setAdminOffice] = useState<string>(ADMIN_OFFICES[0]);

  const [campusId, setCampusId] = useState<string>(DEMO_IDS.STUDENT);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [password, setPassword] = useState<string>('mega2083');
  const [error, setError] = useState<string>('');

  const handleFacultyChange = (newFaculty: string) => {
    setFaculty(newFaculty);
    if (newFaculty === 'BBS') {
      setSemesterOrYear('3rd Year');
    } else {
      setSemesterOrYear('7th Sem');
    }
  };

  const handleRoleSelect = (role: UserRole) => {
    setSelectedRole(role);
    setError('');
    if (!isSignup) {
      setCampusId(DEMO_IDS[role]);
    }
  };

  const toggleMode = (signupMode: boolean) => {
    setIsSignup(signupMode);
    setError('');
    if (signupMode) {
      setFullName('');
      setCampusId('');
      setPassword('');
    } else {
      setCampusId(DEMO_IDS[selectedRole]);
      setPassword('mega2083');
    }
  };

  const getFormattedDepartment = () => {
    if (selectedRole === 'STUDENT') {
      return `${faculty} ${semesterOrYear} • Batch ${batchYear}`;
    }
    if (selectedRole === 'TEACHER') {
      return `Faculty • Dept. of ${faculty}`;
    }
    return adminOffice;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (isSignup) {
        const res = await fetch('http://localhost:5000/api/auth/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: fullName.trim(),
            campusId: campusId.trim(),
            role: selectedRole,
            department: getFormattedDepartment(),
            password,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Registration failed.');
          return;
        }
        sessionStorage.setItem('mega_token', data.token);
        onLogin(data.user);
      } else {
        const res = await fetch('http://localhost:5000/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ campusId: campusId.trim(), password, role: selectedRole }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Login failed.');
          return;
        }
        sessionStorage.setItem('mega_token', data.token);
        onLogin(data.user);
      }
    } catch {
      setError('Could not connect to MEGACONNECT server on port 5000.');
    } finally {
      setSubmitting(false);
    }
  };

  const levelOptions = faculty === 'BBS' ? YEARS : SEMESTERS;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 border-t-4 border-t-blue-950 bg-white p-6 sm:p-7 shadow-lg space-y-5">
        {/* College Crest & Title */}
        <div className="text-center space-y-2.5">
          <div className="inline-flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2">
            <div className="w-10 h-10 rounded-lg bg-white p-1 flex items-center justify-center shrink-0 border border-slate-200">
              <img
                src="/mega-logo.jpeg"
                alt="Mega National College"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="text-left leading-tight">
              <div className="text-xs font-extrabold tracking-wide uppercase text-blue-950">
                Mega National College
              </div>
              <div className="text-[11px] font-medium text-slate-500">
                Affiliated to Tribhuvan University
              </div>
            </div>
          </div>

          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-950">
            Connect With Us
          </h1>
        </div>

        <div className="grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => toggleMode(false)}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
              !isSignup
                ? 'bg-blue-950 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-950'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            Sign In
          </button>
          <button
            type="button"
            onClick={() => toggleMode(true)}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
              isSignup
                ? 'bg-blue-950 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-950'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            Create Account
          </button>
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-2">
            Select Campus Role
          </label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'STUDENT', label: 'Student', icon: GraduationCap },
              { id: 'TEACHER', label: 'Teacher', icon: BookMarked },
              { id: 'ADMIN', label: 'Admin', icon: ShieldCheck },
            ].map((item) => {
              const Icon = item.icon;
              const active = selectedRole === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleRoleSelect(item.id as UserRole)}
                  className={`flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-xs font-semibold transition cursor-pointer ${
                    active
                      ? 'border-blue-950 bg-blue-50/80 text-blue-950 shadow-2xs'
                      : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-slate-300 hover:text-slate-950'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'text-blue-950' : 'text-slate-600'}`} />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {isSignup && (
            <>
              <div>
                <label className="block text-xs font-bold text-slate-900 mb-1">Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    placeholder="e.g., Ujjawal Kumar Sah"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm font-medium text-slate-950 placeholder-slate-400 focus:border-blue-950 focus:outline-none"
                    required
                  />
                </div>
              </div>

              {selectedRole === 'STUDENT' && (
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-900 mb-1">
                      Select Faculty / Program
                    </label>
                    <div className="relative">
                      <Building className="w-4 h-4 text-slate-500 absolute left-3.5 top-3 pointer-events-none" />
                      <select
                        value={faculty}
                        onChange={(e) => handleFacultyChange(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm font-semibold text-slate-950 focus:border-blue-950 focus:outline-none"
                      >
                        {FACULTIES.map((fac) => (
                          <option key={fac} value={fac}>
                            {fac}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-900 mb-1">
                        {faculty === 'BBS' ? 'Academic Year' : 'Semester'}
                      </label>
                      <select
                        value={semesterOrYear}
                        onChange={(e) => setSemesterOrYear(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm font-semibold text-slate-950 focus:border-blue-950 focus:outline-none"
                      >
                        {levelOptions.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-900 mb-1">
                        Batch Year (BS)
                      </label>
                      <div className="relative">
                        <Calendar className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-3 pointer-events-none" />
                        <select
                          value={batchYear}
                          onChange={(e) => setBatchYear(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white pl-8 pr-2.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-950 focus:border-blue-950 focus:outline-none"
                        >
                          {BATCH_YEARS.map((yr) => (
                            <option key={yr} value={yr}>
                              Batch {yr}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {selectedRole === 'TEACHER' && (
                <div>
                  <label className="block text-xs font-bold text-slate-900 mb-1">
                    Teaching Department / Faculty
                  </label>
                  <div className="relative">
                    <Building className="w-4 h-4 text-slate-500 absolute left-3.5 top-3 pointer-events-none" />
                    <select
                      value={faculty}
                      onChange={(e) => setFaculty(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm font-semibold text-slate-950 focus:border-blue-950 focus:outline-none"
                    >
                      {FACULTIES.map((fac) => (
                        <option key={fac} value={fac}>
                          Dept. of {fac}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {selectedRole === 'ADMIN' && (
                <div>
                  <label className="block text-xs font-bold text-slate-900 mb-1">
                    Administrative Office
                  </label>
                  <div className="relative">
                    <Building className="w-4 h-4 text-slate-500 absolute left-3.5 top-3 pointer-events-none" />
                    <select
                      value={adminOffice}
                      onChange={(e) => setAdminOffice(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm font-semibold text-slate-950 focus:border-blue-950 focus:outline-none"
                    >
                      {ADMIN_OFFICES.map((office) => (
                        <option key={office} value={office}>
                          {office}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">Mega College ID</label>
            <div className="relative">
              <ShieldCheck className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
              <input
                type="text"
                placeholder={`e.g., MEGA-${faculty === 'Civil Engineering' ? 'CIV' : faculty === 'Computer Engineering' ? 'CMP' : faculty}-${batchYear}-042`}
                value={campusId}
                onChange={(e) => setCampusId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm font-semibold text-slate-950 placeholder-slate-400 focus:border-blue-950 focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-900 mb-1">Portal Passkey</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
              <input
                type="password"
                placeholder="Min 4 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm font-semibold text-slate-950 placeholder-slate-400 focus:border-blue-950 focus:outline-none"
                required
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-950 hover:bg-blue-900 py-3 text-sm font-bold text-white shadow-sm disabled:opacity-50 transition cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                {isSignup ? `Create ${selectedRole} Account` : `Sign In as ${selectedRole}`}
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}