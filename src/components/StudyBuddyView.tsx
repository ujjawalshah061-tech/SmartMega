import React, { useState } from 'react';
import { BookOpen, Lightbulb, HelpCircle, Award } from 'lucide-react';
import { StudyResponse } from '../types/campus';

export const StudyBuddyView: React.FC<{ data: StudyResponse }> = ({ data }) => {
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({});

  return (
    <div className="rounded-2xl border border-slate-700/80 bg-slate-900/80 p-6 backdrop-blur-xl shadow-2xl space-y-6">
      {/* Summary */}
      <div>
        <div className="flex items-center gap-2 text-base font-bold text-purple-300 mb-3">
          <BookOpen className="w-5 h-5 text-purple-400" />
          High-Yield Exam Revision Points
        </div>
        <ul className="space-y-2 text-sm text-slate-200">
          {data.summaryPoints.map((pt, i) => (
            <li key={i} className="flex items-start gap-2.5 rounded-lg bg-slate-950/60 p-3 border border-slate-800/80">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-purple-500/20 text-xs font-bold text-purple-300">
                {i + 1}
              </span>
              <span className="leading-relaxed">{pt}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Analogy */}
      <div className="rounded-xl border-l-4 border-purple-500 bg-purple-950/20 p-4">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-purple-300 mb-1">
          <Lightbulb className="w-4 h-4 text-amber-400" />
          Real-World Analogy
        </div>
        <p className="text-sm leading-relaxed text-slate-200">{data.analogy}</p>
      </div>

      {/* Interactive MCQs */}
      <div>
        <div className="flex items-center gap-2 text-base font-bold text-sky-300 mb-3">
          <HelpCircle className="w-5 h-5 text-sky-400" />
          Interactive Self-Test MCQs (Click an option!)
        </div>
        <div className="space-y-4">
          {data.mcqs.map((m, qIdx) => (
            <div key={qIdx} className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="font-semibold text-sm text-white mb-3">
                Q{qIdx + 1}. {m.question}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {m.options.map((opt, oIdx) => {
                  const chosen = selectedAnswers[qIdx] === opt;
                  const isCorrect = opt === m.answer;
                  let btnStyle = 'border-slate-800 bg-slate-900/90 text-slate-300 hover:border-slate-600 hover:text-white';
                  if (chosen) {
                    btnStyle = isCorrect
                      ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200 font-semibold'
                      : 'border-rose-500 bg-rose-500/20 text-rose-200';
                  }
                  return (
                    <button
                      key={oIdx}
                      onClick={() => setSelectedAnswers({ ...selectedAnswers, [qIdx]: opt })}
                      className={`rounded-lg border px-3.5 py-2.5 text-left text-xs sm:text-sm transition-all cursor-pointer ${btnStyle}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Viva */}
      <div className="rounded-xl border border-sky-500/30 bg-sky-950/20 p-4">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-400 mb-1.5">
          <Award className="w-4 h-4" />
          Likely Board Viva Question
        </div>
        <div className="font-semibold text-sm text-white mb-1">{data.vivaQuestion}</div>
        <div className="text-sm text-sky-200/90 leading-relaxed">
          <strong className="text-sky-300">Model Answer:</strong> {data.vivaAnswer}
        </div>
      </div>
    </div>
  );
};