import React from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  Flame,
  History,
  Sparkles,
} from 'lucide-react';
import { getCountdownInfo } from '../utils/wibTime';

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
    .slice(0, 3);
  const remainingCourses = Math.max(0, courses.length - topCourses.length);

  const latestExpired = expiredTasks[0] || null;
  const latestExpiredInfo = latestExpired ? getCountdownInfo(latestExpired.deadline, nowMs) : null;

  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 md:gap-5">
      {/* Card 1: Hero Green - Tugas Aktif */}
      <button
        type="button"
        onClick={() => onSelectTab('active')}
        style={{ animationDelay: '0ms' }}
        className="group bento-card-hover animate-fade-in-up text-left hero-gradient rounded-[22px] p-5 text-white flex flex-col justify-between min-h-[218px] shadow-sm hover:opacity-95"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-sm font-semibold text-white">Tugas Aktif</span>
            <p className="text-xs text-emerald-100/75 mt-0.5">Jadwal pengerjaan berjalan</p>
          </div>
          <span className="w-9 h-9 rounded-full bg-white text-[#165B3A] flex items-center justify-center shrink-0 shadow-sm group-hover:scale-110 transition-transform duration-300">
            <ArrowUpRight className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform duration-300" />
          </span>
        </div>

        <div className="mt-4">
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-4xl font-bold tabular-nums tracking-tight">{activeCount}</div>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-medium text-emerald-100">
              <span className="w-1.5 h-1.5 rounded-full bg-[#52B788] animate-pulse" />
              <span>WIB Real-time</span>
            </span>
          </div>

          <div className="mt-2.5 flex items-center justify-between text-[11px] text-emerald-100/85">
            <span>
              Aman: <strong className="text-white tabular-nums">{safeCount}</strong> • Mendesak:{' '}
              <strong className="text-amber-200 tabular-nums">{urgentCount}</strong>
            </span>
            <span className="font-mono tabular-nums">{activePct}% aktif</span>
          </div>

          <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#52B788] transition-all duration-500"
              style={{ width: `${activePct}%` }}
            />
          </div>
        </div>

        <div className="mt-3.5 bg-white/10 border border-white/15 rounded-xl p-3">
          {nearestTask && nearestInfo ? (
            <>
              <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-wider text-emerald-100/80 font-semibold">
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3 text-[#52B788]" />
                  <span>Deadline Terdekat</span>
                </span>
                <span>Minggu {nearestTask.week}</span>
              </div>
              <p className="text-xs font-semibold text-white line-clamp-1 mt-1">
                {nearestTask.title}
              </p>
              <div className="flex items-center justify-between gap-2 mt-1 text-[11px]">
                <span className="text-emerald-100/80 truncate">
                  {nearestTask.course_name}
                </span>
                <span
                  className={`font-mono font-semibold tabular-nums shrink-0 ${
                    nearestInfo.isUrgent ? 'text-amber-200' : 'text-[#A7F3D0]'
                  }`}
                >
                  {nearestInfo.label}
                </span>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2 text-xs text-emerald-100/85">
              <CheckCircle2 className="w-4 h-4 text-[#52B788] shrink-0" />
              <span>Semua tugas aktif telah selesai</span>
            </div>
          )}
        </div>
      </button>

      {/* Card 2: Mendesak < 24 Jam */}
      <button
        type="button"
        onClick={() => onSelectTab('active')}
        style={{ animationDelay: '70ms' }}
        className="group bento-card-hover animate-fade-in-up text-left bg-white rounded-[22px] border border-[#EAECF0] p-5 flex flex-col justify-between min-h-[218px] shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:border-[#D0D5DD]"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-sm font-semibold text-[#111827]">Mendesak (&lt; 24 Jam)</span>
            <p className="text-xs text-[#6B7280] mt-0.5">Prioritas tenggat waktu dekat</p>
          </div>
          <span
            className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-300 ${
              urgentCount > 0
                ? 'border-[#FDE68A] bg-[#FEF3C7]/60 text-[#B45309]'
                : 'border-[#EAECF0] bg-white text-[#165B3A]'
            }`}
          >
            {urgentCount > 0 ? <Flame className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          </span>
        </div>

        <div className="mt-4">
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-4xl font-bold tabular-nums tracking-tight text-[#111827]">
              {urgentCount}
            </div>
            {urgentCount > 0 ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] text-[11px] font-semibold">
                Segera dikerjakan
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E8F5EE] text-[#165B3A] border border-[#C6E9D5] text-[11px] font-semibold">
                Aman terkendali
              </span>
            )}
          </div>

          <div className="mt-2.5 flex items-center gap-2 text-[11px] text-[#6B7280]">
            <span className="px-2 py-0.5 rounded-full bg-[#FEE2E2]/80 text-[#B91C1C] font-medium tabular-nums">
              Kritis (&lt;3j): {criticalTasks.length}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7]/80 text-[#B45309] font-medium tabular-nums">
              &lt;24j: {urgentCount}
            </span>
          </div>

          {/* 3-segment urgency indicator bar */}
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            <div
              className={`h-1.5 rounded-full ${
                criticalTasks.length > 0 ? 'bg-[#EF4444]' : 'bg-[#E5E7EB]'
              }`}
            />
            <div
              className={`h-1.5 rounded-full ${
                urgentCount > 0 ? 'bg-[#F59E0B]' : 'bg-[#E5E7EB]'
              }`}
            />
            <div
              className={`h-1.5 rounded-full ${
                safeCount > 0 ? 'bg-[#228B54]' : 'bg-[#E5E7EB]'
              }`}
            />
          </div>
        </div>

        {mostUrgentTask && mostUrgentInfo ? (
          <div
            className={`mt-3.5 rounded-xl p-3 border ${
              mostUrgentInfo.isCritical
                ? 'bg-[#FEE2E2]/60 border-[#FECACA]'
                : 'bg-[#FEF3C7]/60 border-[#FDE68A]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-wider font-semibold">
              <span className={mostUrgentInfo.isCritical ? 'text-[#B91C1C]' : 'text-[#B45309]'}>
                {mostUrgentInfo.isCritical ? 'Sangat Mendesak' : 'Prioritas Utama'}
              </span>
              <span className="text-[#6B7280]">
                {mostUrgentTask.course_name}
              </span>
            </div>
            <p className="text-xs font-semibold text-[#111827] line-clamp-1 mt-1">
              {mostUrgentTask.title}
            </p>
            <p
              className={`text-[11px] font-mono font-semibold mt-0.5 tabular-nums ${
                mostUrgentInfo.isCritical ? 'text-[#B91C1C]' : 'text-[#B45309]'
              }`}
            >
              {mostUrgentInfo.label}
            </p>
          </div>
        ) : (
          <div className="mt-3.5 rounded-xl p-3 bg-[#E8F5EE]/65 border border-[#C6E9D5] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#165B3A] shrink-0" />
            <p className="text-xs text-[#165B3A] font-medium">
              Tidak ada tugas dengan sisa waktu &lt; 24 jam
            </p>
          </div>
        )}
      </button>

      {/* Card 3: Total Mata Kuliah */}
      <button
        type="button"
        onClick={onOpenCoursesModal}
        style={{ animationDelay: '140ms' }}
        className="group bento-card-hover animate-fade-in-up text-left bg-white rounded-[22px] border border-[#EAECF0] p-5 flex flex-col justify-between min-h-[218px] shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:border-[#D0D5DD]"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-sm font-semibold text-[#111827]">Total Mata Kuliah</span>
            <p className="text-xs text-[#6B7280] mt-0.5">Distribusi beban tugas kuliah</p>
          </div>
          <span className="w-9 h-9 rounded-full border border-[#EAECF0] bg-[#E8F5EE]/50 text-[#165B3A] flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-300">
            <BookOpen className="w-4 h-4" />
          </span>
        </div>

        <div className="mt-4">
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-4xl font-bold tabular-nums tracking-tight text-[#111827]">
              {coursesCount}
            </div>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#E8F5EE] text-[#165B3A] border border-[#C6E9D5] text-[11px] font-semibold">
              {coursesWithActiveTasks} MK aktif
            </span>
          </div>
        </div>

        <div className="mt-3.5 bg-[#F9FAFB] border border-[#EAECF0] rounded-xl p-3 space-y-1.5">
          {topCourses.length > 0 ? (
            <>
              <div className="flex flex-wrap gap-1.5">
                {topCourses.map((course) => {
                  const cnt = activeCountByCourse[course.id] || 0;
                  return (
                    <span
                      key={course.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#EAECF0] text-[11px] font-medium text-[#374151] max-w-full"
                    >
                      <span className="truncate max-w-[110px]">
                        {course.name}
                      </span>
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[10px] font-semibold tabular-nums ${
                          cnt > 0
                            ? 'bg-[#E8F5EE] text-[#165B3A]'
                            : 'bg-[#F3F4F6] text-[#6B7280]'
                        }`}
                      >
                        {cnt}
                      </span>
                    </span>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#6B7280] pt-0.5">
                {remainingCourses > 0
                  ? `+${remainingCourses} MK lainnya • Klik untuk kelola MK`
                  : 'Klik untuk lihat & kelola daftar MK'}
              </p>
            </>
          ) : (
            <p className="text-xs text-[#6B7280]">Belum ada mata kuliah terdaftar</p>
          )}
        </div>
      </button>

      {/* Card 4: Tugas Expired */}
      <button
        type="button"
        onClick={() => onSelectTab('expired')}
        style={{ animationDelay: '210ms' }}
        className="group bento-card-hover animate-fade-in-up text-left bg-white bg-hatched rounded-[22px] border border-[#EAECF0] p-5 flex flex-col justify-between min-h-[218px] shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:border-[#D0D5DD]"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-sm font-semibold text-[#111827]">Tugas Expired</span>
            <p className="text-xs text-[#6B7280] mt-0.5">Arsip lewat tenggat waktu WIB</p>
          </div>
          <span className="w-9 h-9 rounded-full border border-[#EAECF0] bg-white text-[#4B5563] flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-300">
            <History className="w-4 h-4" />
          </span>
        </div>

        <div className="mt-4">
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-4xl font-bold tabular-nums tracking-tight text-[#111827]">
              {expiredCount}
            </div>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F3F4F6] text-[#4B5563] border border-[#E5E7EB] text-[11px] font-medium tabular-nums">
              {expiredPct}% arsip
            </span>
          </div>

          <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#6B7280]">
            <span>Total riwayat: {totalTasks} tugas</span>
            <span className="font-mono tabular-nums">{expiredCount}/{totalTasks}</span>
          </div>

          <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#E5E7EB] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#6B7280] transition-all duration-500"
              style={{ width: `${expiredPct}%` }}
            />
          </div>
        </div>

        <div className="mt-3.5 bg-white/90 border border-[#EAECF0] rounded-xl p-3">
          {latestExpired && latestExpiredInfo ? (
            <>
              <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-wider text-[#6B7280] font-semibold">
                <span className="flex items-center gap-1">
                  <CalendarClock className="w-3 h-3 text-[#6B7280]" />
                  <span>Terbaru Kedaluwarsa</span>
                </span>
                <span>{latestExpired.course_name || 'Arsip'}</span>
              </div>
              <p className="text-xs font-semibold text-[#111827] line-clamp-1 mt-1">
                {latestExpired.title}
              </p>
              <p className="text-[11px] font-mono text-[#6B7280] mt-0.5 tabular-nums">
                {latestExpiredInfo.label}
              </p>
            </>
          ) : (
            <p className="text-xs text-[#6B7280]">Belum ada tugas yang kedaluwarsa</p>
          )}
        </div>
      </button>
    </section>
  );
}
