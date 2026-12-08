import React from 'react';
import { Server, MapPin, Clock, CheckCircle2, BookMarked, Monitor } from 'lucide-react';
import { ResourceResponse } from '../types/campus';

export const ResourceManagerView: React.FC<{ data: ResourceResponse | null }> = ({ data }) => (
  <div className="space-y-5">
    {/* Live Campus Inventory Snapshot */}
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 flex items-center gap-3">
        <BookMarked className="w-6 h-6 text-indigo-400 shrink-0" />
        <div>
          <div className="text-xs text-slate-400">Central Library Books</div>
          <div className="text-sm font-bold text-white">1,420 Available • 18 Reserved</div>
        </div>
      </div>
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 flex items-center gap-3">
        <Monitor className="w-6 h-6 text-emerald-400 shrink-0" />
        <div>
          <div className="text-xs text-slate-400">IT Labs (Lab 1, 2, 3)</div>
          <div className="text-sm font-bold text-white">76 / 90 Workstations Free</div>
        </div>
      </div>
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 flex items-center gap-3">
        <Server className="w-6 h-6 text-amber-400 shrink-0" />
        <div>
          <div className="text-xs text-slate-400">Seminar Hall & Projectors</div>
          <div className="text-sm font-bold text-white">Hall A: Hackathon • Hall B: Open</div>
        </div>
      </div>
    </div>

    {/* AI Resource Allocation Result */}
    {data && (
      <div className="rounded-2xl border border-cyan-500/40 bg-slate-900/85 p-6 shadow-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <span className="text-[11px] font-bold tracking-widest text-cyan-400 uppercase">
              Smart Resource Allocation
            </span>
            <h2 className="text-xl font-extrabold text-white mt-1">{data.resourceName}</h2>
          </div>
          <span className="rounded-full border border-emerald-500/40 bg-emerald-500/20 px-4 py-1 text-xs font-extrabold text-emerald-300">
            {data.availabilityStatus}
          </span>
        </div>

        <p className="text-sm leading-relaxed text-slate-200">{data.allocationDetails}</p>

        <div className="flex flex-wrap gap-4 text-xs text-slate-300 pt-1">
          <span className="flex items-center gap-1.5 bg-slate-950 px-3 py-2 rounded-lg border border-slate-800">
            <MapPin className="w-4 h-4 text-cyan-400" />
            Location: <strong className="text-white">{data.location}</strong>
          </span>
          <span className="flex items-center gap-1.5 bg-slate-950 px-3 py-2 rounded-lg border border-slate-800">
            <Clock className="w-4 h-4 text-amber-400" />
            Next Slot: <strong className="text-white">{data.nextAvailableSlot}</strong>
          </span>
          <span className="flex items-center gap-1.5 bg-emerald-950/30 px-3 py-2 rounded-lg border border-emerald-500/30 text-emerald-300">
            <CheckCircle2 className="w-4 h-4" />
            Synced with Admin Inventory
          </span>
        </div>
      </div>
    )}
  </div>
);