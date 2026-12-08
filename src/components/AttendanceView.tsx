import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  UserCheck,
  FileSignature,
  Calculator,
  QrCode,
  ScanLine,
  RefreshCw,
  CheckCircle2,
  GraduationCap,
  Briefcase,
  BookMarked,
  ShieldCheck,
  Users,
  Camera,
  IdCard,
  XCircle,
} from 'lucide-react';
import type { AttendanceResponse, AttendanceRole, UserRole } from '../types/campus';

interface Props {
  data: AttendanceResponse | null;
  selectedRole: AttendanceRole;
  userRole?: UserRole;
  onRoleChange: (role: AttendanceRole) => void;
}

interface PresentRecord {
  status: 'PRESENT';
  studentName: string;
  registrationNumber: string;
  token: string;
  markedAt: string;
}

interface RosterEntry {
  name: string;
  registrationNumber: string;
  token: string;
  time: string;
  method: 'QR_SCAN';
}

const ACTIVE_CLASS_QR_KEY = 'smartmega_active_class_qr';
const PRESENT_ROSTER_KEY = 'smartmega_live_present_roster';

function buildQrMatrix(seed: string, size = 21): boolean[][] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const grid: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false)
  );

  const drawFinder = (rowStart: number, colStart: number) => {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[rowStart + r][colStart + c] = isBorder || isCenter;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let state = hash >>> 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      if (inTopLeft || inTopRight || inBottomLeft) continue;

      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      grid[r][c] = ((state >>> ((r + c) % 16)) & 1) === 1;
    }
  }

  return grid;
}

const LocalQrCode: React.FC<{ value: string; boxSize?: number }> = ({
  value,
  boxSize = 128,
}) => {
  const matrix = useMemo(() => buildQrMatrix(value, 21), [value]);
  const cells = matrix.length;

  return (
    <svg
      width={boxSize}
      height={boxSize}
      viewBox={`0 0 ${cells} ${cells}`}
      shapeRendering="crispEdges"
      className="rounded-lg bg-white"
      role="img"
      aria-label={`QR code for ${value}`}
    >
      <rect width={cells} height={cells} fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((filled, c) =>
          filled ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#0f172a" /> : null
        )
      )}
    </svg>
  );
};

const readStoredRoster = (): RosterEntry[] => {
  try {
    const saved = JSON.parse(localStorage.getItem(PRESENT_ROSTER_KEY) || '[]');
    if (Array.isArray(saved) && saved.length > 0) return saved;
  } catch {
    // Ignore storage errors
  }
  return [
    {
      name: 'Neha Shah',
      registrationNumber: 'MEGA-BCA-2080-019',
      token: 'MEGA-CLASS-7420',
      time: '12:01:40 PM',
      method: 'QR_SCAN',
    },
  ];
};

function extractTokenFromQrRaw(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/MEGA-CLASS-\d+/i);
  if (match) return match[0].toUpperCase();
  try {
    const url = new URL(trimmed);
    const paramToken = url.searchParams.get('qrToken') || url.searchParams.get('token');
    if (paramToken) return paramToken.trim().toUpperCase();
  } catch {
    // Not a URL
  }
  return trimmed.toUpperCase();
}

export const AttendanceView: React.FC<Props> = ({
  data,
  selectedRole,
  userRole = 'STUDENT',
  onRoleChange,
}) => {
  const [classQrToken, setClassQrToken] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    const urlToken = params.get('qrToken');
    if (urlToken) return urlToken.trim().toUpperCase();
    return localStorage.getItem(ACTIVE_CLASS_QR_KEY) || 'MEGA-CLASS-7420';
  });
  const [timeLeft, setTimeLeft] = useState<number>(60);

  // Student QR Scan -> Registration Form states (NO QR displayed in Student view)
  const [enteredToken, setEnteredToken] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('qrToken') || '').trim().toUpperCase();
  });
  const [regFormOpen, setRegFormOpen] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return Boolean(params.get('qrToken') || params.get('openReg'));
  });
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [regNumber, setRegNumber] = useState<string>('');
  const [studentNameInput, setStudentNameInput] = useState<string>('Ujjawal Kumar Sah');
  const [studentPresent, setStudentPresent] = useState<PresentRecord | null>(null);
  const [scanError, setScanError] = useState<string>('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Teacher live present students roster
  const [presentRoster, setPresentRoster] = useState<RosterEntry[]>(() => readStoredRoster());

  // Staff shift state
  const [staffPresent, setStaffPresent] = useState<PresentRecord | null>(null);

  const isStudentAccount = userRole === 'STUDENT';
  const effectiveRole: AttendanceRole = isStudentAccount ? 'STUDENT' : selectedRole;

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_CLASS_QR_KEY, classQrToken);
    } catch {
      // Ignore storage quota errors
    }
  }, [classQrToken]);

  useEffect(() => {
    try {
      localStorage.setItem(PRESENT_ROSTER_KEY, JSON.stringify(presentRoster));
    } catch {
      // Ignore storage quota errors
    }
  }, [presentRoster]);

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [classQrToken]);

  // Live phone/laptop camera QR scanner loop -> opens Registration Form on scan
  useEffect(() => {
    if (!cameraActive) return;

    let cancelled = false;
    let rafId = 0;

    const startScanner = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const BarcodeDetectorCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts: { formats: string[] }) => {
              detect: (source: HTMLVideoElement) => Promise<{ rawValue?: string }[]>;
            };
          }
        ).BarcodeDetector;

        if (!BarcodeDetectorCtor) return;
        const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });

        const tick = async () => {
          if (cancelled) return;
          if (videoRef.current && videoRef.current.readyState >= 2) {
            try {
              const codes = await detector.detect(videoRef.current);
              const rawVal = codes[0]?.rawValue;
              if (rawVal) {
                const decodedToken = extractTokenFromQrRaw(rawVal);
                stopCamera();
                handleQrDetectedOpenForm(decodedToken);
                return;
              }
            } catch {
              // Keep scanning frames
            }
          }
          rafId = requestAnimationFrame(tick);
        };

        rafId = requestAnimationFrame(tick);
      } catch {
        setScanError(
          'Camera permission denied or unavailable. Enter the classroom token and submit to open the Registration Form.'
        );
        setCameraActive(false);
      }
    };

    startScanner();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, [cameraActive]);

  const generateNewClassQR = () => {
    stopCamera();
    const code = Math.floor(1000 + Math.random() * 9000);
    const freshToken = `MEGA-CLASS-${code}`;
    setClassQrToken(freshToken);
    setTimeLeft(60);
    setRegFormOpen(false);
    setStudentPresent(null);
    setScanError('');
  };

  // Opens the Registration Form as soon as Teacher's QR is scanned or token is verified
  const handleQrDetectedOpenForm = (scannedRaw: string) => {
    setScanError('');
    if (timeLeft === 0) {
      setScanError('Classroom QR expired! Ask your teacher to generate a fresh QR.');
      return;
    }

    const activeToken = localStorage.getItem(ACTIVE_CLASS_QR_KEY) || classQrToken;
    const cleanToken = extractTokenFromQrRaw(scannedRaw);

    if (!cleanToken) {
      setScanError('Enter or scan the classroom token first.');
      return;
    }

    if (cleanToken !== activeToken.toUpperCase()) {
      setScanError(`Invalid QR token. Active classroom token is ${activeToken}.`);
      return;
    }

    stopCamera();
    setEnteredToken(cleanToken);
    setRegFormOpen(true);
  };

  const handleConfirmRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setScanError('');

    if (timeLeft === 0) {
      setScanError('QR window expired before registration form was submitted.');
      setRegFormOpen(false);
      return;
    }

    const cleanReg = regNumber.trim().toUpperCase();
    const cleanName = studentNameInput.trim() || 'Student';
    const cleanToken = enteredToken.trim().toUpperCase() || classQrToken;

    if (!cleanReg || cleanReg.length < 4) {
      setScanError('Please enter your valid College Registration Number (e.g., MEGA-BCA-2080-042).');
      return;
    }

    const alreadyMarked = presentRoster.some(
      (item) =>
        item.registrationNumber.toUpperCase() === cleanReg &&
        item.token.toUpperCase() === cleanToken
    );

    if (alreadyMarked) {
      setScanError(`Registration No. ${cleanReg} has already marked PRESENT for ${cleanToken}.`);
      return;
    }

    const nowTime = new Date().toLocaleTimeString();
    const record: PresentRecord = {
      status: 'PRESENT',
      studentName: cleanName,
      registrationNumber: cleanReg,
      token: cleanToken,
      markedAt: nowTime,
    };

    setStudentPresent(record);
    setRegFormOpen(false);

    setPresentRoster((prev) => [
      {
        name: cleanName,
        registrationNumber: cleanReg,
        token: cleanToken,
        time: nowTime,
        method: 'QR_SCAN',
      },
      ...prev,
    ]);

    const authToken = sessionStorage.getItem('mega_token');
    if (authToken) {
      try {
        await fetch('http://localhost:5000/api/attendance/scan', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            qrToken: cleanToken,
            registrationNumber: cleanReg,
            studentName: cleanName,
          }),
        });
      } catch {
        // Keep instant PRESENT state if backend is offline
      }
    }
  };

  const handleStaffPunchIn = () => {
    const nowTime = new Date().toLocaleTimeString();
    setStaffPresent({
      status: 'PRESENT',
      studentName: 'IT & Lab Support Duty',
      registrationNumber: 'MEGA-STF-204',
      token: `SHIFT-${classQrToken}`,
      markedAt: nowTime,
    });
  };

  const qrPayload = useMemo(() => {
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}?qrToken=${encodeURIComponent(classQrToken)}&openReg=1`;
  }, [classQrToken]);

  const scanned =
    effectiveRole === 'STUDENT' ? Boolean(studentPresent) : Boolean(staffPresent);
  const displayPercentage = data
    ? scanned
      ? Math.min(100, data.percentage + 1.5)
      : data.percentage
    : 0;
  const isSafe = data ? displayPercentage >= 80 || data.status === 'SAFE' : true;

  const badgeColor = isSafe
    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
    : data?.status === 'WARNING'
    ? 'bg-amber-100 text-amber-900 border-amber-300'
    : 'bg-red-100 text-red-800 border-red-300';

  const roleTabs: { id: AttendanceRole; label: string; icon: React.ElementType }[] = isStudentAccount
    ? [{ id: 'STUDENT', label: 'Student Check-in & Eligibility', icon: GraduationCap }]
    : [
        { id: 'TEACHER', label: 'Teacher (Project Class QR)', icon: BookMarked },
        { id: 'STAFF', label: 'Admin & Support Staff', icon: Briefcase },
      ];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
          <UserCheck className="w-4 h-4 text-slate-600" />
          Classroom Attendance & AI Eligibility Guard
        </div>

        <div className="flex flex-wrap gap-2">
          {roleTabs.map((item) => {
            const Icon = item.icon;
            const active = effectiveRole === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onRoleChange(item.id)}
                className={`flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                  active
                    ? 'border-blue-950 bg-blue-950 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. TEACHER VIEW: Live Classroom QR + Present Students Roster with Registration Numbers */}
      {!isStudentAccount && effectiveRole === 'TEACHER' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-blue-900/40 bg-gradient-to-r from-slate-950 via-blue-950 to-slate-900 p-5 flex flex-col sm:flex-row items-center justify-between gap-5 text-white">
            <div className="space-y-2 text-center sm:text-left">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/20 px-3 py-1 text-xs font-medium text-blue-200">
                <QrCode className="w-3.5 h-3.5" />
                Teacher Classroom Live QR Projector
              </div>
              <h3 className="text-base sm:text-lg font-semibold text-white">
                Active Class Token: <span className="font-mono text-amber-300">{classQrToken}</span>
              </h3>
              <p className="text-xs text-blue-100/90 max-w-md leading-relaxed">
                Students scan this QR on their phone to open the Registration Form and mark PRESENT. Expires in{' '}
                <strong className="text-amber-300">{timeLeft}s</strong>.
              </p>

              <div className="pt-1.5">
                <button
                  type="button"
                  onClick={generateNewClassQR}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-3.5 py-2 text-xs font-medium text-white transition cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Generate Fresh Class QR
                </button>
              </div>
            </div>

            <div className="bg-white p-3 rounded-xl shrink-0 border border-slate-200 text-center">
              <LocalQrCode value={qrPayload} boxSize={128} />
              <div className="text-[11px] font-mono font-semibold text-slate-900 mt-1.5">
                {classQrToken}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <Users className="w-4 h-4 text-slate-600" />
                Live Present Students ({presentRoster.length})
              </div>
              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
                Reg. No. Verified
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {presentRoster.map((student, idx) => (
                <div
                  key={`${student.registrationNumber}-${idx}`}
                  className="flex items-center justify-between rounded-lg bg-white border border-slate-200 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {student.registrationNumber}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {student.name} · <span className="font-mono">{student.time}</span>
                    </div>
                  </div>
                  <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-semibold text-white uppercase">
                    Present
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. STUDENT VIEW: NO QR Shown — Scan/Token Opens Write Registration Form */}
      {effectiveRole === 'STUDENT' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-blue-900/40 bg-gradient-to-r from-slate-950 via-blue-950 to-slate-900 p-5 text-white space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/20 px-3 py-1 text-xs font-medium text-blue-200">
                <ScanLine className="w-3.5 h-3.5" />
                Scan Teacher's Class QR → Write Registration Form
              </div>
              <span className="text-xs text-blue-200">
                Window: <strong className="text-amber-300">{timeLeft}s</strong>
              </span>
            </div>

            <div>
              <h3 className="text-base sm:text-lg font-semibold text-white">
                Scan Classroom QR to Write Registration Form
              </h3>
              <p className="text-xs text-blue-100/85 mt-0.5">
                Scan the QR displayed on your teacher's screen—the Registration Form opens automatically so you can write your Registration Number and mark PRESENT.
              </p>
            </div>

            {/* Live Camera Preview When Scanning */}
            {cameraActive && !regFormOpen && !studentPresent && (
              <div className="rounded-xl border border-amber-300/50 bg-slate-950 p-3.5 space-y-3">
                <div className="flex items-center justify-between text-xs text-amber-300 font-medium">
                  <span>Point phone camera at teacher's classroom QR...</span>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex items-center gap-1 text-blue-200 hover:text-white cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" />
                    Stop Camera
                  </button>
                </div>

                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full max-h-52 rounded-lg bg-black object-cover"
                />

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleQrDetectedOpenForm(classQrToken)}
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
                  >
                    QR Scanned — Open Registration Form
                  </button>
                </div>
              </div>
            )}

            {/* Token / Scan Trigger (Before Form Opens) */}
            {!regFormOpen && !studentPresent && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleQrDetectedOpenForm(enteredToken);
                }}
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <input
                  type="text"
                  value={enteredToken}
                  onChange={(e) => setEnteredToken(e.target.value)}
                  placeholder="Enter classroom token (e.g., MEGA-CLASS-7420)"
                  className="flex-1 rounded-lg border border-white/25 bg-white/10 px-3.5 py-2 text-xs sm:text-sm font-mono text-white placeholder-blue-200/60 focus:border-amber-300 focus:bg-white/15 focus:outline-none"
                  disabled={timeLeft === 0}
                />

                <button
                  type="button"
                  onClick={() => {
                    setScanError('');
                    setCameraActive(true);
                  }}
                  disabled={timeLeft === 0 || cameraActive}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white transition cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  {cameraActive ? 'Scanning...' : 'Scan Class QR'}
                </button>

                <button
                  type="submit"
                  disabled={timeLeft === 0 || !enteredToken.trim()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white transition cursor-pointer"
                >
                  Write Registration Form
                </button>
              </form>
            )}

            {/* Registration Form Opened After QR Scan */}
            {regFormOpen && !studentPresent && (
              <form
                onSubmit={handleConfirmRegistration}
                className="rounded-xl border border-amber-300/60 bg-slate-900/95 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                    <IdCard className="w-4 h-4" />
                    Write Registration Form · Token: {enteredToken}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setRegFormOpen(false);
                      setScanError('');
                    }}
                    className="text-[11px] text-blue-200 hover:text-white underline cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={regNumber}
                    onChange={(e) => setRegNumber(e.target.value)}
                    placeholder="Write Registration No. (e.g., MEGA-BCA-2080-042)"
                    className="sm:col-span-2 rounded-lg border border-amber-300/70 bg-white px-3.5 py-2 text-xs sm:text-sm font-mono font-semibold text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:outline-none"
                    autoFocus
                    required
                  />

                  <input
                    type="text"
                    value={studentNameInput}
                    onChange={(e) => setStudentNameInput(e.target.value)}
                    placeholder="Your Full Name"
                    className="rounded-lg border border-white/25 bg-white/10 px-3.5 py-2 text-xs sm:text-sm text-white placeholder-blue-200/60 focus:border-amber-300 focus:outline-none"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Submit & Mark Present
                  </button>
                </div>
              </form>
            )}

            {scanError && (
              <div className="rounded-lg border border-rose-400/50 bg-rose-950/70 px-3.5 py-2 text-xs font-medium text-rose-200">
                {scanError}
              </div>
            )}
          </div>

          {studentPresent && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-emerald-600 p-2.5 text-white shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-emerald-700 px-2.5 py-0.5 text-[11px] font-semibold text-white uppercase">
                      Present
                    </span>
                    <span className="font-mono text-xs font-bold text-emerald-950">
                      Reg No: {studentPresent.registrationNumber}
                    </span>
                    <span className="text-xs font-medium text-slate-700">
                      ({studentPresent.studentName})
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 mt-0.5">
                    Verified via QR <span className="font-mono font-medium">{studentPresent.token}</span> at{' '}
                    <span className="font-mono">{studentPresent.markedAt}</span>
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. STAFF VIEW (Only when not logged in as STUDENT) */}
      {!isStudentAccount && effectiveRole === 'STAFF' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-blue-900/40 bg-gradient-to-r from-slate-950 via-blue-950 to-slate-900 p-5 flex flex-col sm:flex-row items-center justify-between gap-5 text-white">
            <div className="space-y-2 text-center sm:text-left">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/20 px-3 py-1 text-xs font-medium text-blue-200">
                <QrCode className="w-3.5 h-3.5" />
                Campus Staff Duty QR
              </div>
              <h3 className="text-base sm:text-lg font-semibold text-white">
                Duty Gate Token: <span className="font-mono text-amber-300">{classQrToken}</span>
              </h3>
              <p className="text-xs text-blue-100/90 max-w-md leading-relaxed">
                Admin, IT & Lab staff check-in at Main Gate/Admin Block for shift logging.
              </p>
              <div className="pt-1.5 flex flex-wrap gap-2 justify-center sm:justify-start">
                <button
                  type="button"
                  onClick={handleStaffPunchIn}
                  disabled={Boolean(staffPresent)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 px-3.5 py-2 text-xs font-medium text-white transition cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {staffPresent ? 'Shift Present Marked' : 'Mark Staff Present'}
                </button>
                <button
                  type="button"
                  onClick={generateNewClassQR}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 px-3.5 py-2 text-xs font-medium text-white transition cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Refresh Gate QR
                </button>
              </div>
            </div>

            <div className="bg-white p-3 rounded-xl shrink-0 border border-slate-200">
              <LocalQrCode value={`SMARTMEGA-GATE-QR:${classQrToken}`} boxSize={112} />
            </div>
          </div>

          {staffPresent && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
              <div className="text-xs font-medium text-slate-900">
                <span className="rounded-full bg-emerald-700 px-2 py-0.5 text-[11px] font-semibold text-white mr-2">
                  PRESENT
                </span>
                {staffPresent.studentName} ({staffPresent.registrationNumber}) · {staffPresent.markedAt}
              </div>
            </div>
          )}
        </div>
      )}

      {/* AI Eligibility & Leave Calculation Result (Once Executed) */}
      {data && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {data.metricLabel}
              </div>
              <div className="text-2xl font-bold text-slate-900 flex items-center gap-2.5 mt-0.5">
                {displayPercentage.toFixed(1)}%
                {scanned && (
                  <span className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                    Present · Updated via QR
                  </span>
                )}
              </div>
            </div>

            <span
              className={`rounded-full border px-3.5 py-1 text-xs font-semibold ${badgeColor}`}
            >
              {isSafe ? 'Eligible (80%+)' : data.status.replace('_', ' ')}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 mb-1.5">
                <Calculator className="w-4 h-4 text-slate-600" />
                AI Eligibility & Recovery Plan
              </div>
              <p className="text-sm font-medium text-slate-900">{data.actionPlan}</p>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">{data.advisorNote}</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 mb-1.5">
                <FileSignature className="w-4 h-4 text-slate-600" />
                Auto-Drafted Application / Handover
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-800">
                {data.draftDocument}
              </pre>
            </div>
          </div>
        </>
      )}
    </div>
  );
};