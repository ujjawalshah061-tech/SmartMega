import React from 'react';
import { Clock, CheckCircle2, FileText, Zap } from 'lucide-react';
import { IssueResponse } from '../types/campus';

const badgeStyles: Record<string, string> = {
  CRITICAL: 'bg-rose-500/20 text-rose-300 border-rose-500/50 shadow-rose-500/20',
  HIGH: 'bg-orange-500/20 text-orange-300 border-orange-500/50 shadow-orange-500/20',
  MEDIUM: 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-amber-500/20',
  LOW: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-emerald-500/20',
};

export const IssueRouterView: React.FC<{ data: IssueResponse }> = ({ data }) => (
  <div className="rounded-2xl border border-slate-700/80 bg-slate-900/80 p-6 backdrop-blur-xl shadow-2xl transition-all">
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5 mb-5">
      <div>
        <span className="text-[11px] font-bold tracking-widest text-indigo-400 uppercase">
          Auto-Generated Campus Ticket
        </span>
        <h2 className="text-xl sm:text-2xl font-extrabold text-white mt-1">
          {data.ticketId} <span className="text-slate-500">•</span>{' '}
          <span className="text-sky-400">{data.department}</span>
        </h2>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <span
          className={`rounded-full border px-3.5 py-1.5 text-xs font-extrabold tracking-wide shadow-md ${
            badgeStyles[data.priority] || badgeStyles.CRITICAL
          }`}
        >
          {data.priority} PRIORITY
        </span>
        <span className="flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-3.5 py-1.5 text-xs font-semibold text-sky-300">
          <Clock className="w-3.5 h-3.5" />
          SLA: {data.sla}
        </span>
      </div>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
        <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-slate-400 mb-2">
          <FileText className="w-4 h-4 text-indigo-400" />
          FORMAL DISPATCH REPORT
        </div>
        <p className="text-sm leading-relaxed text-slate-200">{data.formalSummary}</p>
      </div>

      <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-4">
        <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-emerald-400 mb-2">
          <Zap className="w-4 h-4" />
          AUTOMATED WORKFLOW TRIGGERED
        </div>
        <div className="flex items-start gap-2 text-sm leading-relaxed text-emerald-100">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-1" />
          <span>{data.autoAction}</span>
        </div>
      </div>
    </div>
  </div>
);