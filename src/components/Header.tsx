import React, { useState } from 'react';
import { Bell, LogOut, UserCircle2 } from 'lucide-react';
import type { AuthUser } from './LoginScreen';

interface Props {
  onOpenNotices: () => void;
  currentUser: AuthUser;
  onLogout: () => void;
}

const COLLEGE_LOGO_CANDIDATES = [
  '/mega-logo.jpeg',
  '/mega-crest.png',
  '/mega-logo.png',
];

export const Header: React.FC<Props> = ({
  onOpenNotices,
  currentUser,
  onLogout,
}) => {
  const [logoIndex, setLogoIndex] = useState(0);

  const activeLogoSrc =
    logoIndex < COLLEGE_LOGO_CANDIDATES.length ? COLLEGE_LOGO_CANDIDATES[logoIndex] : '';

  const handleLogoError = () => {
    setLogoIndex((prev) => prev + 1);
  };

  return (
    <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-blue-800/50 bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-950 px-5 py-4 mb-6 shadow-md text-white">
      <div className="flex items-center gap-3.5 min-w-0">
        {activeLogoSrc ? (
          <img
            src={activeLogoSrc}
            alt="College Logo"
            onError={handleLogoError}
            className="h-12 w-12 rounded-xl border border-blue-200/40 bg-white object-contain p-1 shrink-0"
          />
        ) : (
          <div className="h-12 w-12 rounded-xl border border-blue-200/40 bg-blue-800 text-white flex items-center justify-center text-sm font-semibold shrink-0">
            MNC
          </div>
        )}

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              SmartMega
            </h1>
            <span className="rounded-full border border-blue-200/30 bg-blue-800/80 px-2.5 py-0.5 text-[11px] font-medium text-blue-100">
              {currentUser.role} Dashboard
            </span>
          </div>
          <p className="text-xs text-blue-100/85 mt-0.5 truncate">
            One College. One Platform. Everything Connected.
          </p>
        </div>
      </div>

      {/* Authenticated User Badge + Notices Shortcut + Logout */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2 rounded-xl border border-blue-200/25 bg-blue-950/50 px-3 py-1.5">
          <UserCircle2 className="w-4 h-4 text-blue-200 shrink-0" />
          <div className="text-left">
            <div className="text-xs font-medium text-white leading-tight">
              {currentUser.name}
            </div>
            <div className="text-[11px] text-blue-200">{currentUser.campusId}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenNotices}
          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200/30 bg-blue-950/60 hover:bg-blue-800 px-3 py-1.5 text-xs font-medium text-blue-100 transition cursor-pointer"
        >
          <Bell className="w-3.5 h-3.5 text-blue-200" />
          Notices
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200/30 bg-blue-700/80 hover:bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Logout
        </button>
      </div>
    </header>
  );
};