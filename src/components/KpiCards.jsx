import React from 'react';
import { AlertCircle, ArrowUpRight, BookOpen, CheckCircle2, History } from 'lucide-react';

export default function KpiCards({
  activeCount,
  urgentCount,
  coursesCount,
  expiredCount,
  onSelectTab,
  onOpenCoursesModal,
}) {
  return (
    <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5">
      {/* Card 1: Hero Green - Tugas Aktif */}
      <button
        type="button"
        onClick={() => onSelectTab('active')}
        className="text-left hero-gradient rounded-[22px] p-5 text-white flex flex-col justify-between min-h-[144px] shadow-sm hover:opacity-95 transition-all"
      >
        <div className="flex items-start justify-between gap-2">
          <span className="text-sm font-medium text-emerald-50/90">Tugas Aktif</span>
          <span className="w-9 h-9 rounded-full bg-white text-[#165B3A] flex items-center justify-center shrink-0">
            <ArrowUpRight className="w-4 h-4" />
          </span>
        </div>

        <div className="mt-3">
          <div className="text-4xl font-bold tabular-nums tracking-tight">{activeCount}</div>
          <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-medium text-emerald-100">
            <CheckCircle2 className="w-3 h-3" />
            <span>WIB Real-time</span>
          </div>
        </div>
      </button>

      {/* Card 2: Mendesak < 24 Jam */}
      <button
        type="button"
        onClick={() => onSelectTab('active')}
        className="text-left bg-white rounded-[20px] border border-[#EAECF0] p-5 flex flex-col justify-between min-h-[144px] shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:border-[#D0D5DD] hover:shadow-[0_6px_16px_rgba(16,24,40,0.06)] transition-all"
      >
        <div className="flex items-start justify-between gap-2">
          <span className="text-sm font-medium text-[#6B7280]">Mendesak (&lt; 24 Jam)</span>
          <span className="w-9 h-9 rounded-full border border-[#EAECF0] text-[#111827] flex items-center justify-center shrink-0">
            <AlertCircle className={`w-4 h-4 ${urgentCount > 0 ? 'text-[#B45309]' : 'text-[#6B7280]'}`} />
          </span>
        </div>

        <div className="mt-3">
          <div className="text-4xl font-bold tabular-nums tracking-tight text-[#111827]">
            {urgentCount}
          </div>
          <div className="mt-2">
            {urgentCount > 0 ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] text-[11px] font-semibold">
                Segera dikerjakan
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E8F5EE] text-[#165B3A] text-[11px] font-medium">
                Aman terkendali
              </span>
            )}
          </div>
        </div>
      </button>

      {/* Card 3: Total Mata Kuliah */}
      <button
        type="button"
        onClick={onOpenCoursesModal}
        className="text-left bg-white rounded-[20px] border border-[#EAECF0] p-5 flex flex-col justify-between min-h-[144px] shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:border-[#D0D5DD] hover:shadow-[0_6px_16px_rgba(16,24,40,0.06)] transition-all"
      >
        <div className="flex items-start justify-between gap-2">
          <span className="text-sm font-medium text-[#6B7280]">Total Mata Kuliah</span>
          <span className="w-9 h-9 rounded-full border border-[#EAECF0] text-[#111827] flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4 text-[#165B3A]" />
          </span>
        </div>

        <div className="mt-3">
          <div className="text-4xl font-bold tabular-nums tracking-tight text-[#111827]">
            {coursesCount}
          </div>
          <div className="mt-2 inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F3F4F6] text-[#4B5563] text-[11px] font-medium">
            Lihat daftar MK
          </div>
        </div>
      </button>

      {/* Card 4: Tugas Expired */}
      <button
        type="button"
        onClick={() => onSelectTab('expired')}
        className="text-left bg-white bg-hatched rounded-[20px] border border-[#EAECF0] p-5 flex flex-col justify-between min-h-[144px] shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:border-[#D0D5DD] hover:shadow-[0_6px_16px_rgba(16,24,40,0.06)] transition-all"
      >
        <div className="flex items-start justify-between gap-2">
          <span className="text-sm font-medium text-[#6B7280]">Tugas Expired</span>
          <span className="w-9 h-9 rounded-full border border-[#EAECF0] bg-white text-[#111827] flex items-center justify-center shrink-0">
            <History className="w-4 h-4 text-[#4B5563]" />
          </span>
        </div>

        <div className="mt-3">
          <div className="text-4xl font-bold tabular-nums tracking-tight text-[#111827]">
            {expiredCount}
          </div>
          <div className="mt-2 inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F3F4F6] text-[#4B5563] border border-[#E5E7EB] text-[11px] font-medium">
            Arsip lewat tenggat
          </div>
        </div>
      </button>
    </section>
  );
}
