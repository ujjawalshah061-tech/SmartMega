import React, { useState, useEffect, useCallback } from 'react';
import {
  BellRing,
  Calendar,
  FileCheck2,
  Users,
  Sparkles,
  Loader2,
  PlusCircle,
  Megaphone,
  RefreshCw,
} from 'lucide-react';
import { NoticeResponse } from '../types/campus';
import { generateNoticeSummary } from '../services/geminiService';

interface CollegeNotice {
  id: string;
  tag: string;
  postedBy: string;
  date: string;
  title: string;
  body: string;
}

const INITIAL_NOTICES: CollegeNotice[] = [
  {
    id: 'N-101',
    tag: 'EXAM CELL',
    postedBy: 'Exam Controller · Mega College',
    date: 'Today, 09:30 AM',
    title: 'TU BCA 7th Semester Board Exam Form Submission (2083 Batch)',
    body: 'URGENT NOTICE: All BCA 7th Semester students of Mega College are hereby informed that Tribhuvan University exam form submission opens from Mangsir 22 to Poush 2 with regular fee NPR 2,500 and double late fee till Poush 7. Students must clear all library dues, bring 2 passport-size photos, previous semester marksheet photocopy, and minimum 80% attendance clearance from respective subject teachers before submitting at Admin Block Room 102.',
  },
  {
    id: 'N-102',
    tag: 'ACADEMICS & LAB',
    postedBy: 'BCA Department Head',
    date: 'Yesterday',
    title: 'Pre-Board Practical & Project Viva Schedule (DBA & Cloud Computing)',
    body: 'All 7th-semester students must submit their bound practical lab reports for Database Administration (CACS405) and Cloud Computing by Friday 2:00 PM at IT Block Lab 2. Students without signed lab sheets, GitHub repository links, and college ID cards will not be permitted to sit for the internal viva examination.',
  },
  {
    id: 'N-103',
    tag: 'MEGA COMPUTING CLUB',
    postedBy: 'Club Coordinator',
    date: 'Dec 6, 2026',
    title: 'Mega AI Hackathon 2026 — Final Pitch & Submission Guidelines',
    body: 'Participants of Mega AI Hackathon 2026 must finalize their prompt-engineered prototypes by 1:30 PM today. Each team gets 4 minutes for live product demonstration followed by 2 minutes of Q&A with the judging panel in Seminar Hall A. Ensure backup mobile hotspot is ready.',
  },
];

const LOCAL_NOTICES_KEY = 'mega_published_notices';

const readLocalNotices = (): CollegeNotice[] => {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(LOCAL_NOTICES_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const NoticeSimplifierView: React.FC = () => {
  const [notices, setNotices] = useState<CollegeNotice[]>(() => {
    const cached = readLocalNotices();
    return [...cached, ...INITIAL_NOTICES];
  });
  const [summaries, setSummaries] = useState<Record<string, NoticeResponse>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customBody, setCustomBody] = useState('');
  const [showPostBox, setShowPostBox] = useState(false);

  const fetchNoticesFromDb = useCallback(async () => {
    setSyncing(true);
    try {
      const token = sessionStorage.getItem('mega_token') || '';
      const res = await fetch('http://localhost:5000/api/notices', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) return;

      const rows = await res.json();
      if (Array.isArray(rows)) {
        const dbNotices: CollegeNotice[] = rows.map(
          (
            r: {
              id?: number | string;
              noticeCode?: string;
              tag?: string;
              postedBy?: string;
              date?: string;
              title?: string;
              body?: string;
            },
            idx: number
          ) => ({
            id: String(r.noticeCode || r.id || `DB-${idx}`),
            tag: (r.tag || 'OFFICIAL CIRCULAR').toUpperCase(),
            postedBy: r.postedBy || 'Admin Office · Mega College',
            date: r.date || new Date().toLocaleDateString(),
            title: r.title || 'Campus Circular',
            body: r.body || '',
          })
        );

        const cached = readLocalNotices();
        const combined = [...dbNotices, ...cached, ...INITIAL_NOTICES];
        const seen = new Set<string>();
        const deduped = combined.filter((item) => {
          const key = `${item.title.trim().toLowerCase()}::${item.body.trim().toLowerCase()}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });

        setNotices(deduped);
      }
    } catch {
      // Fallback to cached + initial notices when offline
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    fetchNoticesFromDb();
  }, [fetchNoticesFromDb]);

  const handleSummarize = async (notice: CollegeNotice) => {
    setLoadingId(notice.id);
    try {
      const result = await generateNoticeSummary(`${notice.title}\n\n${notice.body}`);
      setSummaries((prev) => ({ ...prev, [notice.id]: result }));
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingId(null);
    }
  };

  const handleAddNotice = async () => {
    if (!customTitle.trim() || !customBody.trim()) return;

    const newNotice: CollegeNotice = {
      id: `N-${Math.floor(104 + Math.random() * 800)}`,
      tag: 'NEW CIRCULAR',
      postedBy: 'Admin Office · Mega College',
      date: new Date().toLocaleDateString(),
      title: customTitle.trim(),
      body: customBody.trim(),
    };

    const updatedLocal = [newNotice, ...readLocalNotices()];
    try {
      sessionStorage.setItem(LOCAL_NOTICES_KEY, JSON.stringify(updatedLocal));
    } catch {
      // Ignore storage errors
    }

    setNotices((prev) => [newNotice, ...prev]);
    setCustomTitle('');
    setCustomBody('');
    setShowPostBox(false);

    try {
      const token = sessionStorage.getItem('mega_token') || '';
      await fetch('http://localhost:5000/api/notices', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          tag: newNotice.tag,
          date: newNotice.date,
          title: newNotice.title,
          body: newNotice.body,
        }),
      });
      await fetchNoticesFromDb();
    } catch {
      // Keep local notice if backend unreachable
    }
  };

  return (
    <div className="rounded-2xl border border-zinc-800 bg-black p-4 sm:p-6 text-zinc-100 space-y-5 shadow-2xl">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2">
            <Megaphone className="w-5 h-5 text-amber-400" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">
              Mega College Official Digital Notice Board
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Click <span className="text-amber-300 font-medium">“Summarize with AI”</span> below any notice to decode deadlines & checklists
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchNoticesFromDb}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 px-3 py-2 text-xs font-medium text-zinc-200 transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing...' : 'Refresh'}
          </button>

          <button
            type="button"
            onClick={() => setShowPostBox(!showPostBox)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 transition cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            {showPostBox ? 'Close Post Box' : 'Publish New Notice'}
          </button>
        </div>
      </div>

      {/* Optional Post New Notice Box */}
      {showPostBox && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-5 space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-amber-400">
            Publish New College Circular
          </div>
          <input
            type="text"
            placeholder="Notice Title (e.g., Scholarship Form Deadline 2083)"
            value={customTitle}
            onChange={(e) => setCustomTitle(e.target.value)}
            className="w-full rounded-lg border border-zinc-800 bg-black p-3 text-sm text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
          />
          <textarea
            rows={3}
            placeholder="Paste full official notice text here..."
            value={customBody}
            onChange={(e) => setCustomBody(e.target.value)}
            className="w-full rounded-lg border border-zinc-800 bg-black p-3 text-sm text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleAddNotice}
            className="rounded-lg bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-bold text-black transition cursor-pointer"
          >
            Post to Notice Board
          </button>
        </div>
      )}

      {/* Feed of College Notices */}
      <div className="space-y-4">
        {notices.map((notice) => {
          const summary = summaries[notice.id];
          const isLoading = loadingId === notice.id;

          return (
            <div
              key={notice.id}
              className="rounded-xl border border-zinc-800 bg-zinc-950 p-5 sm:p-6 transition hover:border-zinc-700"
            >
              {/* Notice Meta */}
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                    {notice.tag}
                  </span>
                  <span className="text-xs text-zinc-400">{notice.postedBy}</span>
                </div>
                <span className="text-xs text-zinc-500">{notice.date}</span>
              </div>

              {/* Notice Title & Body */}
              <h3 className="text-base sm:text-lg font-bold text-white mb-2.5">{notice.title}</h3>
              <p className="text-sm leading-relaxed text-zinc-300 bg-black p-4 rounded-xl border border-zinc-800/90">
                {notice.body}
              </p>

              {/* Summarize Button right below notice */}
              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={() => handleSummarize(notice)}
                  disabled={isLoading}
                  className="inline-flex items-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-bold text-black disabled:opacity-50 transition cursor-pointer"
                >
                  {isLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  {isLoading
                    ? 'AI Decoding Notice...'
                    : summary
                    ? 'Re-Summarize with AI'
                    : 'Summarize with AI'}
                </button>
              </div>

              {/* AI Decoded Summary Drawer right inside the card */}
              {summary && (
                <div className="mt-4 rounded-xl border border-zinc-800 bg-black p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2.5">
                    <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-400">
                      <BellRing className="w-4 h-4" />
                      AI Decoded Summary (TL;DR)
                    </span>
                    <span className="flex items-center gap-1 text-xs font-medium text-zinc-300">
                      <Users className="w-3.5 h-3.5 text-zinc-400" />
                      For: {summary.targetAudience}
                    </span>
                  </div>

                  <ul className="space-y-1.5 text-xs sm:text-sm text-zinc-200">
                    {summary.tldr.map((pt, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-amber-400 font-bold">•</span>
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="rounded-lg border border-rose-500/30 bg-rose-950/20 p-3">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-rose-400 mb-2">
                        <Calendar className="w-3.5 h-3.5" />
                        Key Deadlines
                      </div>
                      <div className="space-y-1.5">
                        {summary.deadlines.map((d, idx) => (
                          <div
                            key={idx}
                            className="flex justify-between text-xs bg-zinc-950 border border-zinc-800 px-2.5 py-1.5 rounded"
                          >
                            <span className="text-zinc-300">{d.event}</span>
                            <span className="font-bold text-rose-300">{d.date}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-3">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-emerald-400 mb-2">
                        <FileCheck2 className="w-3.5 h-3.5" />
                        Required Documents
                      </div>
                      <div className="space-y-1 text-xs text-emerald-100">
                        {summary.requiredDocs.map((doc, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                            <span>{doc}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};