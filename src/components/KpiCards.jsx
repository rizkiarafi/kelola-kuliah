import React from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  Flame,
  History,
} from 'lucide-react';
import { formatDeadlineWib, getCountdownInfo } from '../utils/wibTime';

export default function KpiCards({
  activeCount,
  urgentCount,
  coursesCount,
  expiredCount,
  activeTasks = [],
  expiredTasks = [],
  courses = [],
  nowMs = Date.now(),
  onSelectTab,
  onOpenCoursesModal,
}) {
  const totalTasks = activeCount + expiredCount;
  const activePct = totalTasks > 0 ? Math.round((activeCount / totalTasks) * 100) : 0;
  const expiredPct = totalTasks > 0 ? 100 - activePct : 0;

  const safeCount = Math.max(0, activeCount - urgentCount);
  const nearestTask = activeTasks[0] || null;
  const nearestInfo = nearestTask ? getCountdownInfo(nearestTask.deadline, nowMs) : null;

  const urgentTasks = activeTasks.filter((t) => {
    const info = getCountdownInfo(t.deadline, nowMs);
    return info.isUrgent;
  });
  const criticalTasks = activeTasks.filter((t) => {
    const info = getCountdownInfo(t.deadline, nowMs);
    return info.isCritical;
  });
  const mostUrgentTask = urgentTasks[0] || null;
  const mostUrgentInfo = mostUrgentTask ? getCountdownInfo(mostUrgentTask.deadline, nowMs) : null;

  const activeCountByCourse = {};
  for (const t of activeTasks) {
    activeCountByCourse[t.course_id] = (activeCountByCourse[t.course_id] || 0) + 1;
  }
  const coursesWithActiveTasks = courses.filter((c) => (activeCountByCourse[c.id] || 0) > 0).length;
  const topCourses = [...courses]
    .sort((a, b) => (activeCountByCourse[b.id] || 0) - (activeCountByCourse[a.id] || 0))
    .slice(0, 2);
  const remainingCourses = Math.max(0, courses.length - topCourses.length);

  const latestExpired = expiredTasks[0] || null;
  const latestExpiredInfo = latestExpired ? getCountdownInfo(latestExpired.deadline, nowMs) : null;

  return (
    <section aria-label="Ringkasan deadline dan status tugas" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left Focal Panel: Fokus Deadline Terdekat */}
      <div className="lg:col-span-7 hero-gradient rounded-2xl p-5 sm:p-6 text-white flex flex-col justify-between gap-4 border border-[#0E3B26]">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#D1FAE5]">
            <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Fokus Deadline Terdekat</span>
          </div>
          <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-white/15 text-xs font-semibold text-white tabular-nums">
            {activeCount} Tugas Aktif
          </span>
        </div>

        <div className="space-y-3">
          {nearestTask && nearestInfo ? (
            <>
              <div className="flex items-center gap-2 flex-wrap text-xs">
                <span className="px-2.5 py-1 rounded-md bg-white/15 font-medium text-white">
                  {nearestTask.course_name}
                </span>
                <span className="px-2.5 py-1 rounded-md bg-white/10 font-mono text-[#D1FAE5]">
                  Minggu {nearestTask.week}
                </span>
              </div>

              <div>
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white leading-snug">
                  {nearestTask.title}
                </h2>
                <div className="mt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-[#D1FAE5]">
                    <CalendarClock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{formatDeadlineWib(nearestTask.deadline)}</span>
                  </span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      nearestInfo.isUrgent ? 'text-[#FDE68A]' : 'text-[#D1FAE5]'
                    }`}
                  >
                    {nearestInfo.label}
                  </span>
                </div>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => onSelectTab('active')}
                  className="focus-ring-light btn-press inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-lg bg-white text-[#0E3B26] font-semibold text-xs hover:bg-[#E6F4EC]"
                >
                  Lihat Daftar Tugas Aktif
                </button>
              </div>
            </>
          ) : (
            <div className="py-2 space-y-2">
              <div className="flex items-center gap-2 text-base font-bold text-white">
                <CheckCircle2 className="w-5 h-5 text-[#D1FAE5] shrink-0" aria-hidden="true" />
                <span>Tidak ada tugas aktif saat ini</span>
              </div>
              <p className="text-sm text-[#D1FAE5] leading-relaxed">
                Semua tenggat waktu yang tercatat telah selesai atau berpindah ke arsip Expired.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => onSelectTab('active')}
                  className="focus-ring-light btn-press inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-lg bg-white text-[#0E3B26] font-semibold text-xs hover:bg-[#E6F4EC]"
                >
                  Lihat Daftar Tugas Aktif
                </button>
              </div>
            </div>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-[#D1FAE5] flex-wrap">
            <span>
              Aman: <strong className="text-white tabular-nums">{safeCount}</strong> | Mendesak &lt;24j:{' '}
              <strong className={urgentCount > 0 ? 'text-[#FDE68A] tabular-nums' : 'text-white tabular-nums'}>
                {urgentCount}
              </strong>
            </span>
            <span className="font-mono tabular-nums text-white">
              {activePct}% aktif ({activeCount}/{totalTasks})
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-white/20 overflow-hidden" aria-hidden="true">
            <div
              className="h-full rounded-full bg-[#D1FAE5] transition-all duration-300"
              style={{ width: `${activePct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Right Compact Metric Stack */}
      <div className="lg:col-span-5 flex flex-col gap-4">
        {/* Top Priority Strip: Mendesak < 24 Jam */}
        <button
          type="button"
          onClick={() => onSelectTab('active')}
          className={`btn-press w-full text-left rounded-2xl p-4 sm:p-5 border transition-colors min-h-[44px] ${
            criticalTasks.length > 0
              ? 'bg-[#FEF2F2] border-[#DC2626]/60 hover:border-[#B91C1C]'
              : urgentCount > 0
              ? 'bg-[#FFFBEB] border-[#D97706]/60 hover:border-[#B45309]'
              : 'bg-white border-[#DCDCD4] hover:border-[#4A524D]'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-semibold text-[#141816]">Mendesak (&lt; 24 Jam)</span>
                {urgentCount > 0 ? (
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold ${
                      criticalTasks.length > 0
                        ? 'bg-[#FEE2E2] text-[#991B1B]'
                        : 'bg-[#FEF3C7] text-[#92400E]'
                    }`}
                  >
                    Kritis (&lt;3j): {criticalTasks.length}
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#E6F4EC] text-[#14532D] text-xs font-semibold">
                    Aman terkendali
                  </span>
                )}
              </div>

              {mostUrgentTask && mostUrgentInfo ? (
                <div className="mt-2 space-y-0.5">
                  <p className="text-xs font-semibold text-[#141816] line-clamp-1">
                    {mostUrgentTask.title}
                  </p>
                  <p
                    className={`text-xs font-mono font-semibold tabular-nums ${
                      mostUrgentInfo.isCritical ? 'text-[#991B1B]' : 'text-[#92400E]'
                    }`}
                  >
                    {mostUrgentTask.course_name}: {mostUrgentInfo.label}
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-xs text-[#4A524D]">
                  Tidak ada tugas dengan sisa waktu kurang dari 24 jam.
                </p>
              )}
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <span className="text-3xl font-bold tabular-nums tracking-tight text-[#141816]">
                {urgentCount}
              </span>
              <span
                className={`w-9 h-9 rounded-lg border flex items-center justify-center ${
                  criticalTasks.length > 0
                    ? 'border-[#FECACA] bg-[#FEE2E2] text-[#991B1B]'
                    : urgentCount > 0
                    ? 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]'
                    : 'border-[#DCDCD4] bg-[#F6F6F2] text-[#14532D]'
                }`}
              >
                {urgentCount > 0 ? (
                  <Flame className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <AlertCircle className="w-4 h-4" aria-hidden="true" />
                )}
              </span>
            </div>
          </div>
        </button>

        {/* Bottom Operational Pair */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
          {/* Card: Mata Kuliah */}
          <button
            type="button"
            onClick={onOpenCoursesModal}
            className="btn-press rounded-2xl bg-white border border-[#DCDCD4] hover:border-[#4A524D] p-4 text-left flex flex-col justify-between gap-3 min-h-[44px]"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-sm font-semibold text-[#141816]">Mata Kuliah</span>
                <p className="text-xs text-[#59635D] mt-0.5 tabular-nums">
                  {coursesWithActiveTasks} MK aktif
                </p>
              </div>
              <span className="w-8 h-8 rounded-lg border border-[#DCDCD4] bg-[#E6F4EC] text-[#14532D] flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>

            <div className="space-y-2">
              <div className="text-3xl font-bold tabular-nums tracking-tight text-[#141816]">
                {coursesCount}
              </div>

              {topCourses.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {topCourses.map((course) => {
                    const cnt = activeCountByCourse[course.id] || 0;
                    return (
                      <span
                        key={course.id}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F6F6F2] border border-[#DCDCD4] text-xs font-medium text-[#141816] max-w-full"
                      >
                        <span className="truncate max-w-[96px]">{course.name}</span>
                        <span className="font-mono text-xs text-[#14532D] tabular-nums">{cnt}</span>
                      </span>
                    );
                  })}
                </div>
              ) : null}

              <p className="text-xs font-medium text-[#165B3A]">
                {remainingCourses > 0 ? `+${remainingCourses} MK lainnya, kelola MK` : 'Kelola mata kuliah'}
              </p>
            </div>
          </button>

          {/* Card: Arsip Expired */}
          <button
            type="button"
            onClick={() => onSelectTab('expired')}
            className="btn-press rounded-2xl bg-white bg-hatched border border-[#DCDCD4] hover:border-[#4A524D] p-4 text-left flex flex-col justify-between gap-3 min-h-[44px]"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-sm font-semibold text-[#141816]">Arsip Expired</span>
                <p className="text-xs text-[#59635D] mt-0.5 tabular-nums">{expiredPct}% arsip</p>
              </div>
              <span className="w-8 h-8 rounded-lg border border-[#DCDCD4] bg-[#F0F0EB] text-[#374151] flex items-center justify-center shrink-0">
                <History className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="text-3xl font-bold tabular-nums tracking-tight text-[#141816]">
                {expiredCount}
              </div>
              {latestExpired && latestExpiredInfo ? (
                <div className="rounded-lg bg-white border border-[#DCDCD4] px-2.5 py-2">
                  <p className="text-xs font-semibold text-[#141816] line-clamp-1">
                    {latestExpired.title}
                  </p>
                  <p className="text-xs font-mono text-[#4A524D] mt-0.5 tabular-nums">
                    {latestExpiredInfo.label}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[#4A524D]">Belum ada arsip kedaluwarsa.</p>
              )}
            </div>
          </button>
        </div>
      </div>
    </section>
  );
}
