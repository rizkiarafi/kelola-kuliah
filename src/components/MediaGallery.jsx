import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  ChevronDown,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
  ZoomIn,
} from 'lucide-react';
import { formatDeadlineWib, getCountdownInfo } from '../utils/wibTime';

function renderDescriptionWithLinks(text) {
  if (!text) return null;
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const parts = text.split(urlRegex);
  return parts.map((part, idx) => {
    if (/^https?:\/\/[^\s]+$/.test(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#14532D] underline hover:text-[#0E3B26] break-all font-medium"
        >
          {part}
        </a>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export default function MediaGallery({
  tasks = [],
  courses = [],
  loading = false,
  fetchError = '',
  nowMs = Date.now(),
  isAdmin = false,
  canAddTask,
  onRetry,
  onOpenTaskModal,
  onBackToDashboard,
  onOpenLightbox,
}) {
  const showAddTask = canAddTask !== undefined ? canAddTask : isAdmin;
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedWeek, setSelectedWeek] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef(null);

  // Global keyboard shortcut (Ctrl/Cmd+F or '/') to focus media search input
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

  const { mediaItems, tasksWithMediaCount } = useMemo(() => {
    const active = [];
    const expired = [];

    for (const task of tasks) {
      const imgs = Array.isArray(task.image_urls) ? task.image_urls : [];
      if (imgs.length === 0) continue;
      const deadlineMs = new Date(task.deadline).getTime();
      if (deadlineMs >= nowMs) {
        active.push({ task, isExpired: false });
      } else {
        expired.push({ task, isExpired: true });
      }
    }

    active.sort((a, b) => new Date(a.task.deadline).getTime() - new Date(b.task.deadline).getTime());
    expired.sort((a, b) => new Date(b.task.deadline).getTime() - new Date(a.task.deadline).getTime());

    const orderedTasks = [...active, ...expired];
    const items = [];
    for (const entry of orderedTasks) {
      const imgs = entry.task.image_urls;
      imgs.forEach((url, idx) => {
        items.push({
          id: `${entry.task.id}-${idx}`,
          url,
          imageIndex: idx,
          totalTaskImages: imgs.length,
          taskImages: imgs,
          task: entry.task,
          isExpired: entry.isExpired,
        });
      });
    }

    return {
      mediaItems: items,
      tasksWithMediaCount: orderedTasks.length,
    };
  }, [tasks, nowMs]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mediaItems.filter((item) => {
      if (statusFilter === 'active' && item.isExpired) return false;
      if (statusFilter === 'expired' && !item.isExpired) return false;
      if (selectedCourseId && String(item.task.course_id) !== selectedCourseId) return false;
      if (selectedWeek && String(item.task.week) !== selectedWeek) return false;
      if (q) {
        const hay = `${item.task.title} ${item.task.description || ''} ${item.task.course_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [mediaItems, statusFilter, selectedCourseId, selectedWeek, searchQuery]);

  const hasActiveFilters = Boolean(
    selectedCourseId || selectedWeek || statusFilter !== 'all' || searchQuery.trim()
  );

  function resetFilters() {
    setSelectedCourseId('');
    setSelectedWeek('');
    setStatusFilter('all');
    setSearchQuery('');
  }

  return (
    <div className="space-y-6 animate-content-enter">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-title-fluid font-bold tracking-tight text-[#102118]">Media Tugas</h1>
          <p className="text-sm text-[#3F5047] mt-1">
            Foto lampiran soal, papan tulis, dan catatan dari seluruh tugas kuliah ({mediaItems.length} foto dari {tasksWithMediaCount} tugas).
          </p>
        </div>

        {showAddTask && (
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={onOpenTaskModal}
              className="btn-press inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-[#165B3A] hover:bg-[#124B30] text-white text-sm font-semibold"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Tambah Tugas</span>
            </button>
          </div>
        )}
      </div>

      {/* Filter & Search Bar */}
      <section aria-label="Filter dan pencarian media tugas" className="space-y-3">
        <div className="w-full flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="w-full sm:w-auto flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2.5">
            <div className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[#3F5047] mr-0.5">
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Filter:</span>
            </div>

            <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)] gap-1.5 w-full sm:w-auto sm:flex sm:items-center sm:gap-2.5">
              <div className="relative min-w-0">
                <label htmlFor="media-filter-course" className="sr-only">
                  Filter media berdasarkan mata kuliah
                </label>
                <select
                  id="media-filter-course"
                  value={selectedCourseId}
                  onChange={(e) => setSelectedCourseId(e.target.value)}
                  className="w-full min-w-0 truncate appearance-none min-h-[44px] py-2.5 pl-2.5 pr-7 sm:pl-3.5 sm:pr-9 rounded-lg bg-white border border-[#73867B] text-xs font-medium text-[#102118] leading-tight focus:border-[#165B3A]"
                >
                  <option value="">Semua Mata Kuliah</option>
                  {courses.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="w-4 h-4 text-[#3F5047] absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
              </div>

              <div className="relative min-w-0">
                <label htmlFor="media-filter-week" className="sr-only">
                  Filter media berdasarkan minggu perkuliahan
                </label>
                <select
                  id="media-filter-week"
                  value={selectedWeek}
                  onChange={(e) => setSelectedWeek(e.target.value)}
                  className="w-full min-w-0 truncate appearance-none min-h-[44px] py-2.5 pl-2.5 pr-7 sm:pl-3.5 sm:pr-9 rounded-lg bg-white border border-[#73867B] text-xs font-medium text-[#102118] leading-tight focus:border-[#165B3A]"
                >
                  <option value="">Semua Minggu</option>
                  {Array.from({ length: 16 }, (_, i) => i + 1).map((w) => (
                    <option key={w} value={String(w)}>
                      Minggu {w}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="w-4 h-4 text-[#3F5047] absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
              </div>

              <div className="relative min-w-0">
                <label htmlFor="media-filter-status" className="sr-only">
                  Filter media berdasarkan status tugas
                </label>
                <select
                  id="media-filter-status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full min-w-0 truncate appearance-none min-h-[44px] py-2.5 pl-2.5 pr-7 sm:pl-3.5 sm:pr-9 rounded-lg bg-white border border-[#73867B] text-xs font-medium text-[#102118] leading-tight focus:border-[#165B3A]"
                >
                  <option value="all">Semua Status</option>
                  <option value="active">Tugas Aktif</option>
                  <option value="expired">Expired</option>
                </select>
                <ChevronDown
                  className="w-4 h-4 text-[#3F5047] absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
              </div>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="self-start sm:self-auto btn-press inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg bg-white border border-[#73867B] hover:border-[#165B3A] text-xs font-semibold text-[#14532D] transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Filter</span>
              </button>
            )}
          </div>
        </div>

        {/* Search Input below filter controls */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <label htmlFor="media-search-input" className="sr-only">
              Cari foto berdasarkan judul atau deskripsi tugas
            </label>
            <Search
              className="w-4 h-4 text-[#4E5E55] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="media-search-input"
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari foto berdasarkan judul tugas, deskripsi, atau mata kuliah..."
              className="w-full h-11 min-h-[44px] pl-10 pr-12 rounded-lg bg-white border border-[#73867B] text-sm text-[#102118] placeholder-[#4E5E55] focus:border-[#165B3A] transition-colors"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg text-[#3F5047] hover:text-[#102118] hover:bg-[#EBF5EF]"
                aria-label="Hapus pencarian media"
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

          {hasActiveFilters && !loading && !fetchError && (
            <p className="text-xs font-medium text-[#3F5047] shrink-0 tabular-nums">
              Menampilkan {filteredItems.length} foto
            </p>
          )}
        </div>
      </section>

      {/* Content Panel: Loading / Error / Empty / Photo-Dominant Grid */}
      {loading ? (
        <div className="space-y-4">
          <div
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#3F5047]"
          >
            <Loader2 className="w-4 h-4 animate-spin text-[#165B3A]" aria-hidden="true" />
            <span>Memuat galeri foto lampiran...</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-5">
            {[1, 2, 3].map((skeleton) => (
              <div
                key={skeleton}
                className="rounded-2xl border border-[#D4DFD8] bg-white overflow-hidden"
              >
                <div className="aspect-[4/3] min-h-[220px] bg-[#E2ECE6]" />
                <div className="p-4 space-y-2.5">
                  <div className="flex gap-2">
                    <div className="h-5 w-28 rounded-md bg-[#E2ECE6]" />
                    <div className="h-5 w-16 rounded-md bg-[#E2ECE6]" />
                  </div>
                  <div className="h-4 w-3/4 rounded-md bg-[#E2ECE6]" />
                  <div className="h-3.5 w-full rounded-md bg-[#E2ECE6]" />
                </div>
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
            Gagal memuat galeri media tugas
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
      ) : filteredItems.length === 0 ? (
        <div className="animate-content-enter bg-white rounded-2xl border border-[#D4DFD8] p-8 sm:p-10 text-center flex flex-col items-center justify-center">
          <div className="w-12 h-12 rounded-xl bg-[#E6F4EC] text-[#14532D] flex items-center justify-center mb-3">
            <ImageIcon className="w-6 h-6" aria-hidden="true" />
          </div>
          {hasActiveFilters ? (
            <>
              <h2 className="text-base font-semibold text-[#102118]">
                Tidak ada foto yang cocok dengan filter
              </h2>
              <p className="text-sm text-[#3F5047] mt-1">
                Ubah pilihan mata kuliah, minggu, status, atau kata kunci pencarian untuk melihat lampiran lain.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="btn-press mt-4 inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-[#165B3A] text-white text-sm font-semibold hover:bg-[#124B30]"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Reset Filter</span>
              </button>
            </>
          ) : (
            <>
              <h2 className="text-base font-semibold text-[#102118]">
                Belum ada foto lampiran tugas
              </h2>
              <p className="text-sm text-[#3F5047] mt-1 max-w-md">
                Foto soal, papan tulis, atau catatan yang diunggah pada tugas kuliah akan tampil di sini bersama judul dan deskripsinya.
              </p>
              <div className="mt-4 flex items-center gap-2.5 flex-wrap justify-center">
                {showAddTask ? (
                  <button
                    type="button"
                    onClick={onOpenTaskModal}
                    className="btn-press inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-[#165B3A] text-white text-sm font-semibold hover:bg-[#124B30]"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Tambah Tugas</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onBackToDashboard}
                    className="btn-press inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-white border border-[#73867B] text-[#102118] text-sm font-semibold hover:bg-[#EBF5EF]"
                  >
                    <span>Kembali ke Dashboard</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-5">
          {filteredItems.map((item) => {
            const countdown = getCountdownInfo(item.task.deadline, nowMs);

            let statusBadge = (
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#E6F4EC] text-[#14532D] text-[11px] font-semibold">
                Aktif
              </span>
            );

            if (countdown.isExpired) {
              statusBadge = (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#EEF3F0] text-[#3F5047] text-[11px] font-medium">
                  Expired
                </span>
              );
            } else if (countdown.isCritical) {
              statusBadge = (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FEE2E2] text-[#991B1B] text-[11px] font-semibold">
                  <AlertCircle className="w-3 h-3" aria-hidden="true" />
                  <span>Kritis &lt; 3j</span>
                </span>
              );
            } else if (countdown.isUrgent) {
              statusBadge = (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FEF3C7] text-[#92400E] text-[11px] font-semibold">
                  <AlertCircle className="w-3 h-3" aria-hidden="true" />
                  <span>&lt; 24 Jam</span>
                </span>
              );
            }

            return (
              <article
                key={item.id}
                className={`group task-card-interactive rounded-2xl bg-white border border-[#D4DFD8] overflow-hidden flex flex-col hover:border-[#73867B] ${
                  countdown.isExpired ? 'bg-hatched' : ''
                }`}
              >
                {/* Dominant Photo Stage */}
                <button
                  type="button"
                  onClick={() => onOpenLightbox(item.taskImages, item.imageIndex, item.task.title)}
                  className="relative block w-full aspect-[4/3] min-h-[220px] sm:min-h-[250px] bg-[#E8F0EB] overflow-hidden text-left border-b border-[#D4DFD8]"
                  aria-label={`Perbesar foto ${item.imageIndex + 1} dari tugas ${item.task.title}`}
                >
                  <img
                    src={item.url}
                    alt={`Lampiran ${item.task.title} (${item.imageIndex + 1})`}
                    width={640}
                    height={480}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200 ease-out"
                  />

                  {item.totalTaskImages > 1 && (
                    <span className="absolute top-3 right-3 px-2 py-0.5 rounded-md bg-[#0B1F15]/80 text-white text-xs font-mono font-medium">
                      {item.imageIndex + 1}/{item.totalTaskImages}
                    </span>
                  )}

                  <span
                    aria-hidden="true"
                    className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0B1F15]/80 text-white text-xs font-medium"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                    <span>Perbesar</span>
                  </span>
                </button>

                {/* Compact Caption Area (smaller than dominant photo) */}
                <div className="p-4 flex-1 flex flex-col justify-between gap-2.5 bg-white">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#E6F4EC] text-[#14532D] text-[11px] font-semibold">
                          {item.task.course_name}
                        </span>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#EEF3F0] text-[#3F5047] font-mono text-[11px] font-medium">
                          Minggu {item.task.week}
                        </span>
                      </div>
                      {statusBadge}
                    </div>

                    <h2 className="text-sm font-semibold text-[#102118] leading-snug line-clamp-2 pt-0.5">
                      {item.task.title}
                    </h2>

                    {item.task.description || (item.task.submit_via_gdrive && item.task.gdrive_link?.url) ? (
                      <div className="text-xs text-[#3F5047] leading-relaxed space-y-1 whitespace-pre-line">
                        {item.task.description && (
                          <p className="line-clamp-3">{renderDescriptionWithLinks(item.task.description)}</p>
                        )}
                        {item.task.submit_via_gdrive && item.task.gdrive_link?.url && (
                          <p className="break-words">
                            <span className="font-semibold text-[#102118]">
                              {item.task.gdrive_link.title}:
                            </span>{' '}
                            <a
                              href={item.task.gdrive_link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#14532D] underline hover:text-[#0E3B26] break-all font-medium"
                            >
                              {item.task.gdrive_link.url}
                            </a>
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-[#4E5E55]">Tidak ada deskripsi tambahan.</p>
                    )}
                  </div>

                  <div className="border-t border-[#E6EFEA] pt-2.5 flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-[#3F5047]">
                      <CalendarClock className="w-3.5 h-3.5 text-[#14532D] shrink-0" aria-hidden="true" />
                      <span>{formatDeadlineWib(item.task.deadline)}</span>
                    </span>
                    <span
                      className={`font-mono text-[11px] font-semibold tabular-nums ${
                        countdown.isExpired
                          ? 'text-[#3F5047]'
                          : countdown.isCritical
                          ? 'text-[#991B1B]'
                          : countdown.isUrgent
                          ? 'text-[#92400E]'
                          : 'text-[#14532D]'
                      }`}
                    >
                      {countdown.label}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
