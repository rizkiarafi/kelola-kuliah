import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  RefreshCw,
  RotateCcw,
  Search,
  User,
  X,
} from 'lucide-react';
import { formatDeadlineWib, getWibDayAndMinutes } from '../utils/wibTime';

function parseClockMinutes(clockStr) {
  if (!clockStr || typeof clockStr !== 'string') return null;
  const parts = clockStr.split(':');
  if (parts.length !== 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function getSessionLiveStatus(item, wibNow) {
  if (item.day_order !== wibNow.dayOrder) return null;
  const startMin = parseClockMinutes(item.start_time);
  const endMin = parseClockMinutes(item.end_time);
  if (startMin === null || endMin === null) return null;
  if (wibNow.totalMinutes >= startMin && wibNow.totalMinutes < endMin) return 'ongoing';
  if (wibNow.totalMinutes < startMin) return 'upcoming';
  return 'done';
}

export default function SchedulePage({
  schedule,
  loading = false,
  fetchError = '',
  syncing = false,
  nowMs = Date.now(),
  isSuperadmin = false,
  onRetry,
  onSyncSchedule,
}) {
  const [selectedDay, setSelectedDay] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef(null);

  useEffect(() => {
    function handleKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const items = useMemo(
    () => (Array.isArray(schedule?.items) ? schedule.items : []),
    [schedule]
  );

  const wibNow = useMemo(() => getWibDayAndMinutes(nowMs), [nowMs]);

  const dayGroups = useMemo(() => {
    const map = new Map();
    for (const item of items) {
      const key = item.day_name || 'Lainnya';
      if (!map.has(key)) {
        map.set(key, {
          dayName: key,
          dayOrder: item.day_order ?? 99,
          sessions: [],
        });
      }
      map.get(key).sessions.push(item);
    }
    return Array.from(map.values()).sort((a, b) => a.dayOrder - b.dayOrder);
  }, [items]);

  const todayGroup = useMemo(
    () => dayGroups.find((g) => g.dayOrder === wibNow.dayOrder) || null,
    [dayGroups, wibNow.dayOrder]
  );

  const nextScheduledDay = useMemo(() => {
    if (dayGroups.length === 0) return null;
    const afterToday = dayGroups.find((g) => g.dayOrder > wibNow.dayOrder);
    return afterToday || dayGroups[0];
  }, [dayGroups, wibNow.dayOrder]);

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dayGroups
      .filter((group) => selectedDay === 'all' || group.dayName === selectedDay)
      .map((group) => {
        if (!q) return group;
        const matched = group.sessions.filter((item) => {
          const hay = `${item.course_name} ${item.lecturer} ${item.room} ${item.day_name} ${item.time_slot}`.toLowerCase();
          return hay.includes(q);
        });
        return { ...group, sessions: matched };
      })
      .filter((group) => group.sessions.length > 0);
  }, [dayGroups, selectedDay, searchQuery]);

  const filteredTotal = useMemo(
    () => filteredGroups.reduce((sum, g) => sum + g.sessions.length, 0),
    [filteredGroups]
  );

  const hasActiveFilters = selectedDay !== 'all' || Boolean(searchQuery.trim());

  function resetFilters() {
    setSelectedDay('all');
    setSearchQuery('');
  }

  const showSyncCard = isSuperadmin && schedule?.sync_meta_visible !== false;
  const classCode = schedule?.class_code || '1IA06';
  const semesterTitle = schedule?.semester || 'Jadwal Perkuliahan';
  const effectiveDate = schedule?.effective_date || '';
  const sourceUrl =
    schedule?.source_url ||
    'https://baak.gunadarma.ac.id/jadwal/cariJadKul?_token=w6XtPXCkm9Q18xF541TITNm3dvpVMeK2yO2tscJF&teks=1ia06';

  return (
    <div className="space-y-6 animate-content-enter">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="page-title-fluid font-bold tracking-tight text-[#102118]">
            Jadwal Kuliah
          </h1>
          <p className="text-sm text-[#3F5047] mt-1">
            Kelas <strong className="font-semibold text-[#102118]">{classCode}</strong>
            {semesterTitle ? ` • ${semesterTitle}` : ''}
            {effectiveDate ? ` • Berlaku mulai ${effectiveDate}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-press inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-white border border-[#73867B] hover:border-[#102118] text-[#102118] text-sm font-semibold"
          >
            <span>Sumber BAAK</span>
            <ExternalLink className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
          </a>

          {isSuperadmin && onSyncSchedule && (
            <button
              type="button"
              onClick={() => onSyncSchedule({ force: true })}
              disabled={syncing || loading}
              className="btn-press inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-[#165B3A] hover:bg-[#124B30] disabled:opacity-60 text-white text-sm font-semibold"
            >
              {syncing ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{syncing ? 'Menyinkronkan...' : 'Perbarui Jadwal'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Loading State */}
      {loading ? (
        <div className="space-y-4">
          <div
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#3F5047]"
          >
            <Loader2 className="w-4 h-4 animate-spin text-[#165B3A]" aria-hidden="true" />
            <span>Memuat jadwal perkuliahan kelas {classCode}...</span>
          </div>
          <div
            className={`grid grid-cols-1 ${
              isSuperadmin ? 'lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]' : ''
            } gap-4`}
          >
            <div className="h-44 rounded-2xl border border-[#D4DFD8] bg-white p-5 space-y-3">
              <div className="h-4 w-36 rounded bg-[#E2ECE6]" />
              <div className="h-6 w-2/3 rounded bg-[#E2ECE6]" />
              <div className="h-12 w-full rounded-xl bg-[#E2ECE6]" />
            </div>
            {isSuperadmin && (
              <div className="h-44 rounded-2xl border border-[#D4DFD8] bg-white p-5 space-y-3">
                <div className="h-4 w-32 rounded bg-[#E2ECE6]" />
                <div className="h-4 w-full rounded bg-[#E2ECE6]" />
                <div className="h-4 w-4/5 rounded bg-[#E2ECE6]" />
              </div>
            )}
          </div>
          <div className="space-y-4">
            {[1, 2].map((skeleton) => (
              <div
                key={skeleton}
                className="rounded-2xl border border-[#D4DFD8] bg-white p-5 space-y-3"
              >
                <div className="h-5 w-28 rounded bg-[#E2ECE6]" />
                <div className="h-12 w-full rounded-lg bg-[#E2ECE6]" />
                <div className="h-12 w-full rounded-lg bg-[#E2ECE6]" />
              </div>
            ))}
          </div>
        </div>
      ) : fetchError ? (
        <div
          role="alert"
          className="animate-content-enter bg-[#FEF2F2] rounded-2xl border border-[#FECACA] p-8 text-center flex flex-col items-center justify-center"
        >
          <div className="w-12 h-12 rounded-xl bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center mb-3">
            <AlertTriangle className="w-6 h-6" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-[#991B1B]">
            Gagal memuat jadwal perkuliahan
          </h2>
          <p className="text-sm text-[#7F1D1D] mt-1 max-w-md">{fetchError}</p>
          <button
            type="button"
            onClick={onRetry}
            className="btn-press mt-4 inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-semibold"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>Coba Muat Ulang</span>
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="animate-content-enter bg-white rounded-2xl border border-[#D4DFD8] p-8 sm:p-10 text-center flex flex-col items-center justify-center">
          <div className="w-12 h-12 rounded-xl bg-[#E6F4EC] text-[#14532D] flex items-center justify-center mb-3">
            <CalendarDays className="w-6 h-6" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-[#102118]">
            Belum ada data jadwal untuk kelas {classCode}
          </h2>
          <p className="text-sm text-[#3F5047] mt-1 max-w-md">
            Data jadwal mingguan dari BAAK Gunadarma belum tersedia di database. Muat ulang atau jalankan sinkronisasi jadwal.
          </p>
          <div className="mt-4 flex items-center gap-2.5 flex-wrap justify-center">
            <button
              type="button"
              onClick={onRetry}
              className="btn-press inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-white border border-[#73867B] hover:border-[#102118] text-[#102118] text-sm font-semibold"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Muat Ulang</span>
            </button>
            {isSuperadmin && onSyncSchedule && (
              <button
                type="button"
                onClick={() => onSyncSchedule({ force: true })}
                disabled={syncing}
                className="btn-press inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-[#165B3A] hover:bg-[#124B30] text-white text-sm font-semibold"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Sinkronkan Sekarang</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Today Overview + Superadmin-Only Weekly Sync Routine Metadata */}
          <section
            aria-label={
              showSyncCard
                ? 'Ringkasan jadwal hari ini dan pembaruan mingguan'
                : 'Ringkasan jadwal hari ini'
            }
            className={`grid grid-cols-1 ${
              showSyncCard ? 'lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]' : ''
            } gap-4`}
          >
            {/* Today's Schedule Focus Card */}
            <div className="hero-gradient rounded-2xl p-5 text-white flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <p className="text-xs font-semibold text-[#D1FAE5] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Agenda Hari Ini ({wibNow.dayName})</span>
                  </p>
                  <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white mt-1">
                    {todayGroup
                      ? `${todayGroup.sessions.length} Sesi Perkuliahan`
                      : 'Tidak Ada Jadwal Kuliah Hari Ini'}
                  </h2>
                </div>
                {todayGroup && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedDay((prev) =>
                        prev === todayGroup.dayName ? 'all' : todayGroup.dayName
                      )
                    }
                    className="focus-ring-light btn-press inline-flex items-center min-h-[40px] px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold text-white"
                  >
                    {selectedDay === todayGroup.dayName
                      ? 'Tampilkan Semua Hari'
                      : `Fokus ${todayGroup.dayName}`}
                  </button>
                )}
              </div>

              {todayGroup ? (
                <ul className="space-y-2">
                  {todayGroup.sessions.map((item) => {
                    const liveStatus = getSessionLiveStatus(item, wibNow);
                    return (
                      <li
                        key={item.id ?? `${item.day_name}-${item.time_slot}-${item.course_name}`}
                        className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-semibold text-[#D1FAE5] tabular-nums">
                              {item.time_range || `Jam ${item.time_slot}`}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-white/15 text-[11px] font-mono font-semibold text-white">
                              Ruang {item.room}
                            </span>
                            {liveStatus === 'ongoing' && (
                              <span className="px-2 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] text-[11px] font-semibold">
                                Sedang Berlangsung
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-semibold text-white mt-0.5 break-words">
                            {item.course_name}
                          </p>
                        </div>
                        <span className="text-xs text-[#D1FAE5] sm:text-right shrink-0">
                          {item.lecturer}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="rounded-xl bg-white/10 border border-white/15 p-3.5 text-sm text-[#D1FAE5]">
                  {nextScheduledDay && nextScheduledDay.sessions[0] ? (
                    <p>
                      Perkuliahan terdekat pada{' '}
                      <strong className="font-semibold text-white">
                        {nextScheduledDay.dayName}
                      </strong>
                      , dimulai{' '}
                      <span className="font-mono text-white">
                        {nextScheduledDay.sessions[0].time_range ||
                          `Jam ${nextScheduledDay.sessions[0].time_slot}`}
                      </span>{' '}
                      ({nextScheduledDay.sessions[0].course_name}, Ruang{' '}
                      {nextScheduledDay.sessions[0].room}).
                    </p>
                  ) : (
                    <p>Gunakan waktu luang untuk menyiapkan tugas minggu ini.</p>
                  )}
                </div>
              )}
            </div>

            {/* Weekly Auto-Sync Metadata Card (Superadmin Only) */}
            {showSyncCard && (
              <div className="rounded-2xl bg-white border border-[#D4DFD8] p-5 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[#102118] flex items-center gap-2">
                      <CalendarClock className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
                      <span>Rutinitas Sinkronisasi</span>
                    </h2>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold ${
                        schedule?.scrape_status === 'error'
                          ? 'bg-[#FEE2E2] text-[#991B1B]'
                          : 'bg-[#E6F4EC] text-[#14532D]'
                      }`}
                    >
                      {schedule?.scrape_status === 'error' ? 'Perlu Cek' : 'Mingguan Aktif'}
                    </span>
                  </div>

                  <dl className="space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <dt className="text-[#4E5E55]">Total Sesi Mingguan</dt>
                      <dd className="font-semibold text-[#102118] text-right tabular-nums">
                        {items.length} sesi ({dayGroups.length} hari)
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <dt className="text-[#4E5E55]">Terakhir Di-scrape</dt>
                      <dd className="font-medium text-[#102118] text-right tabular-nums">
                        {schedule?.last_scraped_at
                          ? formatDeadlineWib(schedule.last_scraped_at)
                          : 'Belum tercatat'}
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <dt className="text-[#4E5E55]">Scrape Berikutnya</dt>
                      <dd className="font-medium text-[#102118] text-right tabular-nums">
                        {schedule?.next_scrape_at
                          ? formatDeadlineWib(schedule.next_scrape_at)
                          : 'Setiap Minggu, 18:00 WIB'}
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <dt className="text-[#4E5E55]">Interval Scrape</dt>
                      <dd className="font-medium text-[#14532D] text-right">
                        Setiap Minggu, 18:00 WIB (Firecrawl)
                      </dd>
                    </div>
                  </dl>
                </div>

                {schedule?.scrape_status === 'error' && schedule?.last_error ? (
                  <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                    Catatan sinkronisasi terakhir: {schedule.last_error}
                  </p>
                ) : (
                  <p className="text-xs text-[#3F5047] bg-[#F2F7F4] border border-[#D4DFD8] rounded-lg px-3 py-2">
                    Halaman ini membaca data tersimpan dan di-scrape otomatis setiap hari Minggu pukul 18:00 WIB.
                  </p>
                )}
              </div>
            )}
          </section>

          {/* Day Filter Tabs & Search */}
          <section aria-label="Filter hari dan pencarian jadwal" className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedDay('all')}
                aria-pressed={selectedDay === 'all'}
                className={`btn-press inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-semibold border transition-colors ${
                  selectedDay === 'all'
                    ? 'bg-[#165B3A] border-[#165B3A] text-white'
                    : 'bg-white border-[#D4DFD8] text-[#3F5047] hover:border-[#73867B] hover:text-[#102118]'
                }`}
              >
                <span>Semua Hari</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-mono tabular-nums ${
                    selectedDay === 'all'
                      ? 'bg-white/20 text-white'
                      : 'bg-[#EEF3F0] text-[#102118]'
                  }`}
                >
                  {items.length}
                </span>
              </button>

              {dayGroups.map((group) => {
                const isSelected = selectedDay === group.dayName;
                const isToday = group.dayOrder === wibNow.dayOrder;
                return (
                  <button
                    key={group.dayName}
                    type="button"
                    onClick={() => setSelectedDay(group.dayName)}
                    aria-pressed={isSelected}
                    className={`btn-press inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-semibold border transition-colors ${
                      isSelected
                        ? 'bg-[#165B3A] border-[#165B3A] text-white'
                        : isToday
                        ? 'bg-[#E6F4EC] border-[#165B3A] text-[#14532D] hover:bg-[#D4ECDF]'
                        : 'bg-white border-[#D4DFD8] text-[#3F5047] hover:border-[#73867B] hover:text-[#102118]'
                    }`}
                  >
                    <span>{group.dayName}</span>
                    {isToday && (
                      <span
                        className={`text-[11px] font-medium ${
                          isSelected ? 'text-[#D1FAE5]' : 'text-[#14532D]'
                        }`}
                      >
                        (Hari ini)
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-mono tabular-nums ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-[#EEF3F0] text-[#102118]'
                      }`}
                    >
                      {group.sessions.length}
                    </span>
                  </button>
                );
              })}

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="btn-press inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-white border border-[#73867B] hover:border-[#165B3A] text-xs font-semibold text-[#14532D] transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset Filter</span>
                </button>
              )}
            </div>

            {/* Search Input */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="relative flex-1 min-w-0">
                <label htmlFor="schedule-search-input" className="sr-only">
                  Cari mata kuliah, dosen, atau ruang
                </label>
                <Search
                  className="w-4 h-4 text-[#4E5E55] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="schedule-search-input"
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari mata kuliah, nama dosen, atau ruang (misal E133, Algoritma)..."
                  className="w-full h-11 min-h-[44px] pl-10 pr-12 rounded-lg bg-white border border-[#73867B] text-sm text-[#102118] placeholder-[#4E5E55] focus:border-[#165B3A] transition-colors"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg text-[#3F5047] hover:text-[#102118] hover:bg-[#EBF5EF]"
                    aria-label="Hapus pencarian jadwal"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : (
                  <span
                    aria-hidden="true"
                    className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-[#EEF3F0] border border-[#D4DFD8] text-xs font-mono text-[#3F5047] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  >
                    /
                  </span>
                )}
              </div>

              {hasActiveFilters && (
                <p className="text-xs font-medium text-[#3F5047] shrink-0 tabular-nums">
                  Menampilkan {filteredTotal} dari {items.length} sesi
                </p>
              )}
            </div>
          </section>

          {/* Filtered Empty State or Chronological Schedule List */}
          {filteredGroups.length === 0 ? (
            <div className="animate-content-enter bg-white rounded-2xl border border-[#D4DFD8] p-8 sm:p-10 text-center flex flex-col items-center justify-center">
              <div className="w-12 h-12 rounded-xl bg-[#E6F4EC] text-[#14532D] flex items-center justify-center mb-3">
                <Search className="w-6 h-6" aria-hidden="true" />
              </div>
              <h2 className="text-base font-semibold text-[#102118]">
                Tidak ada jadwal yang cocok dengan pencarian
              </h2>
              <p className="text-sm text-[#3F5047] mt-1 max-w-md">
                Coba ubah hari yang dipilih atau gunakan kata kunci lain untuk mata kuliah, ruang, atau nama dosen.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="btn-press mt-4 inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-[#165B3A] hover:bg-[#124B30] text-white text-sm font-semibold"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Reset Filter</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredGroups.map((group) => {
                const isToday = group.dayOrder === wibNow.dayOrder;
                return (
                  <section
                    key={group.dayName}
                    aria-label={`Jadwal hari ${group.dayName}`}
                    className={`rounded-2xl bg-white border overflow-hidden ${
                      isToday ? 'border-[#165B3A]' : 'border-[#D4DFD8]'
                    }`}
                  >
                    {/* Day Section Header */}
                    <div
                      className={`px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-2 flex-wrap ${
                        isToday
                          ? 'bg-[#E6F4EC] border-[#C6E9D5]'
                          : 'bg-[#F9FCFA] border-[#E6EFEA]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <h2 className="text-base font-bold text-[#102118]">
                          {group.dayName}
                        </h2>
                        {isToday && (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#165B3A] text-white text-xs font-semibold">
                            Hari Ini
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-semibold text-[#3F5047] tabular-nums">
                        {group.sessions.length} mata kuliah
                      </span>
                    </div>

                    {/* Desktop & Tablet Table View */}
                    <div className="hidden md:block">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#E6EFEA] bg-white text-xs font-semibold text-[#4E5E55]">
                            <th scope="col" className="py-2.5 pl-5 pr-3 w-[22%]">
                              Waktu (WIB)
                            </th>
                            <th scope="col" className="py-2.5 px-3 w-[34%]">
                              Mata Kuliah
                            </th>
                            <th scope="col" className="py-2.5 px-3 w-[12%]">
                              Ruang
                            </th>
                            <th scope="col" className="py-2.5 pl-3 pr-5 w-[32%]">
                              Dosen
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E6EFEA]">
                          {group.sessions.map((item) => {
                            const liveStatus = getSessionLiveStatus(item, wibNow);
                            return (
                              <tr
                                key={item.id ?? `${item.day_name}-${item.time_slot}-${item.course_name}`}
                                className={`transition-colors ${
                                  liveStatus === 'ongoing'
                                    ? 'bg-[#E6F4EC]/60'
                                    : 'hover:bg-[#F9FCFA]'
                                }`}
                              >
                                <td className="py-3.5 pl-5 pr-3 align-top">
                                  <div className="font-mono text-sm font-semibold text-[#102118] tabular-nums">
                                    {item.time_range || `Jam ${item.time_slot}`}
                                  </div>
                                  <div className="text-xs text-[#4E5E55] mt-0.5 font-mono tabular-nums">
                                    Jam ke-{item.time_slot}
                                  </div>
                                </td>
                                <td className="py-3.5 px-3 align-top">
                                  <div className="text-sm font-semibold text-[#102118] leading-snug">
                                    {item.course_name}
                                  </div>
                                  {liveStatus === 'ongoing' && (
                                    <span className="mt-1 inline-flex items-center px-2 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] text-[11px] font-semibold">
                                      Sedang Berlangsung
                                    </span>
                                  )}
                                </td>
                                <td className="py-3.5 px-3 align-top">
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E6F4EC] text-[#14532D] font-mono text-xs font-semibold">
                                    <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                    <span>{item.room}</span>
                                  </span>
                                </td>
                                <td className="py-3.5 pl-3 pr-5 align-top text-sm text-[#3F5047]">
                                  {item.lecturer}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile Stacked Reflow View */}
                    <ul className="md:hidden divide-y divide-[#E6EFEA]">
                      {group.sessions.map((item) => {
                        const liveStatus = getSessionLiveStatus(item, wibNow);
                        return (
                          <li
                            key={item.id ?? `${item.day_name}-${item.time_slot}-${item.course_name}`}
                            className={`p-4 space-y-2 ${
                              liveStatus === 'ongoing' ? 'bg-[#E6F4EC]/55' : 'bg-white'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono text-xs font-semibold text-[#102118] tabular-nums">
                                  {item.time_range || `Jam ${item.time_slot}`}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-[#EEF3F0] text-[#3F5047] font-mono text-[11px] font-medium tabular-nums">
                                  Jam {item.time_slot}
                                </span>
                              </div>
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#E6F4EC] text-[#14532D] font-mono text-xs font-semibold">
                                <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span>{item.room}</span>
                              </span>
                            </div>

                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-sm font-semibold text-[#102118] leading-snug break-words">
                                {item.course_name}
                              </h3>
                              {liveStatus === 'ongoing' && (
                                <span className="shrink-0 px-2 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] text-[11px] font-semibold">
                                  Berlangsung
                                </span>
                              )}
                            </div>

                            <p className="text-xs text-[#3F5047] flex items-center gap-1.5 break-words">
                              <User className="w-3.5 h-3.5 text-[#4E5E55] shrink-0" aria-hidden="true" />
                              <span>{item.lecturer}</span>
                            </p>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
            </div>
          )}

          {/* Official BAAK Footer Note */}
          {(effectiveDate || schedule?.note) && (
            <footer className="rounded-xl bg-white border border-[#D4DFD8] px-4 py-3 text-xs text-[#3F5047] space-y-1">
              {effectiveDate && (
                <p>
                  <strong className="font-semibold text-[#102118]">Berlaku Mulai:</strong>{' '}
                  {effectiveDate}
                </p>
              )}
              {schedule?.note && <p>{schedule.note}</p>}
            </footer>
          )}
        </>
      )}
    </div>
  );
}
