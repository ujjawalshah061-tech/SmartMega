import React from 'react';
import { Layers } from 'lucide-react';
import { SYSTEM_PROMPTS } from '../services/geminiService';
import { TabType } from '../types/campus';

export const PromptInspector: React.FC<{ activeTab: TabType }> = ({ activeTab }) => (
  <div className="rounded-2xl border border-indigo-500/40 bg-slate-950/90 p-5 mb-6 shadow-inner">
    <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-indigo-400 mb-2.5">
      <Layers className="w-4 h-4" />
      PROMPT ENGINEERING LAYER: ROLE + CONTEXT + STRICT JSON SCHEMA ENFORCEMENT
    </div>
    <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-300 bg-slate-900/80 p-3.5 rounded-xl border border-slate-800">
      {SYSTEM_PROMPTS[activeTab]}
    </pre>
  </div>
);