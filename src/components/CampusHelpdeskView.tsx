import React from 'react';
import { ArrowRight, MapPin, Building, Sparkles } from 'lucide-react';
import { CampusResponse } from '../types/campus';

export const CampusHelpdeskView: React.FC<{ data: CampusResponse }> = ({ data }) => (
  <div className="rounded-2xl border border-slate-700/80 bg-slate-900/80 p-6 backdrop-blur-xl shadow-2xl space-y-5">
    <div className="flex flex-wrap gap-2.5">
      <span className="flex items-center gap-1.5 rounded-lg border border-blue-500/30 bg-blue-500/15 px-3 py-1.5 text-xs font-bold text-blue-300">
        <Building className="w-3.5 h-3.5" />
        Desk: {data.department}
      </span>
      <span className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-300">
        <MapPin className="w-3.5 h-3.5" />
        Location: {data.location}
      </span>
    </div>

    <p className="text-sm sm:text-base leading-relaxed text-slate-100">{data.answer}</p>

    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
      <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
        Step-by-Step Action Checklist
      </div>
      <div className="space-y-2.5">
        {data.actionSteps.map((step, i) => (
          <div key={i} className="flex items-start gap-2.5 text-sm text-slate-200">
            <ArrowRight className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
            <span>{step}</span>
          </div>
        ))}
      </div>
    </div>

    <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs sm:text-sm text-amber-200">
      <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
      <div>
        <strong className="text-amber-300">Smart Campus Tip:</strong> {data.proTip}
      </div>
    </div>
  </div>
);