import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  FolderOpen,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  SlidersHorizontal,
  X,
} from 'lucide-react';

export default function GdriveLinksPage({
  courses = [],
  loading = false,
  fetchError = '',
  isAdmin = false,
  isPj = false,
  pjCourseId = null,
  onRetry,
  onManageCourseLinks,
  onNotify,
}) {
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [onlyWithLinks, setOnlyWithLinks] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedLinkId, setCopiedLinkId] = useState(null);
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

  const totalLinks = useMemo(
    () =>
      courses.reduce(
        (sum, c) => sum + (Array.isArray(c.gdrive_links) ? c.gdrive_links.length : 0),
        0
      ),
    [courses]
  );

  const coursesWithLinksCount = useMemo(
    () =>
      courses.filter((c) => Array.isArray(c.gdrive_links) && c.gdrive_links.length > 0).length,
    [courses]
  );

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return courses
      .filter((course) => {
        if (selectedCourseId && String(course.id) !== selectedCourseId) return false;
        const links = Array.isArray(course.gdrive_links) ? course.gdrive_links : [];
        if (onlyWithLinks && links.length === 0) return false;
        if (!q) return true;
        const courseMatch = (course.name || '').toLowerCase().includes(q);
        const linkMatch = links.some(
          (l) =>
            (l.title || '').toLowerCase().includes(q) || (l.url || '').toLowerCase().includes(q)
        );
        return courseMatch || linkMatch;
      })
      .map((course) => {
        const links = Array.isArray(course.gdrive_links) ? course.gdrive_links : [];
        if (!q || (course.name || '').toLowerCase().includes(q)) {
          return { ...course, gdrive_links: links };
        }
        return {
          ...course,
          gdrive_links: links.filter(
            (l) =>
              (l.title || '').toLowerCase().includes(q) ||
              (l.url || '').toLowerCase().includes(q)
          ),
        };
      });
  }, [courses, selectedCourseId, onlyWithLinks, searchQuery]);

  const hasActiveFilters = Boolean(selectedCourseId || onlyWithLinks || searchQuery.trim());

  function resetFilters() {
    setSelectedCourseId('');
    setOnlyWithLinks(false);
    setSearchQuery('');
  }

  async function handleCopyLink(link) {
    try {
      await navigator.clipboard.writeText(link.url);
      setCopiedLinkId(link.id);
      if (onNotify) onNotify(`Link "${link.title}" disalin ke clipboard`);
      setTimeout(() => {
        setCopiedLinkId((prev) => (prev === link.id ? null : prev));
      }, 2000);
    } catch {
      if (onNotify) onNotify('Gagal menyalin link secara otomatis', 'error');
    }
  }

  return (
    <div className="space-y-6 animate-content-enter">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="page-title-fluid font-bold tracking-tight text-[#102118]">Link Gdrive</h1>
          <p className="text-sm text-[#3F5047] mt-1">
            Daftar tautan Google Drive pengumpulan tugas dari setiap mata kuliah.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-[#D4DFD8] text-xs font-semibold text-[#102118]">
            <Link2 className="w-4 h-4 text-[#165B3A]" aria-hidden="true" />
            <span className="tabular-nums">{totalLinks} Link Tersedia</span>
          </div>
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-[#D4DFD8] text-xs font-semibold text-[#102118]">
            <BookOpen className="w-4 h-4 text-[#165B3A]" aria-hidden="true" />
            <span className="tabular-nums">
              {coursesWithLinksCount} / {courses.length} MK Terisi
            </span>
          </div>
          {(isAdmin || isPj) && onManageCourseLinks && (
            <button
              type="button"
              onClick={() => onManageCourseLinks(isPj && !isAdmin ? pjCourseId : null)}
              className="btn-press inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-[#165B3A] hover:bg-[#124B30] text-white text-xs font-semibold"
            >
              <Settings2 className="w-4 h-4" aria-hidden="true" />
              <span>Kelola Link GDrive</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter & Search Bar */}
      <section aria-label="Filter dan pencarian link Google Drive" className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 flex-wrap">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2.5">
            <div className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[#3F5047] mr-0.5">
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Filter:</span>
            </div>

            <div className="grid grid-cols-1 sm:flex sm:items-center gap-2">
              <div className="relative min-w-[200px]">
                <label htmlFor="gdrive-filter-course" className="sr-only">
                  Filter link Google Drive berdasarkan mata kuliah
                </label>
                <select
                  id="gdrive-filter-course"
                  value={selectedCourseId}
                  onChange={(e) => setSelectedCourseId(e.target.value)}
                  className="w-full appearance-none min-h-[44px] py-2.5 pl-3.5 pr-9 rounded-lg bg-white border border-[#73867B] text-xs font-medium text-[#102118] focus:border-[#165B3A]"
                >
                  <option value="">Semua Mata Kuliah</option>
                  {courses.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="w-4 h-4 text-[#3F5047] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
              </div>

              <button
                type="button"
                aria-pressed={onlyWithLinks}
                onClick={() => setOnlyWithLinks((prev) => !prev)}
                className={`btn-press inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                  onlyWithLinks
                    ? 'bg-[#165B3A] border-[#165B3A] text-white'
                    : 'bg-white border-[#73867B] text-[#102118] hover:bg-[#EBF5EF]'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Hanya MK dengan Link</span>
              </button>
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

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <label htmlFor="gdrive-search-input" className="sr-only">
              Cari mata kuliah atau judul link Google Drive
            </label>
            <Search
              className="w-4 h-4 text-[#4E5E55] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="gdrive-search-input"
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama mata kuliah, judul link, atau tautan Drive..."
              className="w-full h-11 min-h-[44px] pl-10 pr-12 rounded-lg bg-white border border-[#73867B] text-sm text-[#102118] placeholder-[#4E5E55] focus:border-[#165B3A] transition-colors"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg text-[#3F5047] hover:text-[#102118] hover:bg-[#EBF5EF]"
                aria-label="Hapus pencarian link Google Drive"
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
              Menampilkan {filteredCourses.length} mata kuliah
            </p>
          )}
        </div>
      </section>

      {/* Content States */}
      {loading ? (
        <div className="space-y-4">
          <div
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#3F5047]"
          >
            <Loader2 className="w-4 h-4 animate-spin text-[#165B3A]" aria-hidden="true" />
            <span>Memuat daftar link Google Drive mata kuliah...</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((sk) => (
              <div
                key={sk}
                className="h-40 rounded-2xl border border-[#D4DFD8] bg-white p-5 space-y-3"
              >
                <div className="h-5 w-1/2 rounded-md bg-[#E2ECE6]" />
                <div className="h-10 w-full rounded-lg bg-[#E2ECE6]" />
                <div className="h-10 w-full rounded-lg bg-[#E2ECE6]" />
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
            Gagal memuat daftar link Google Drive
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
      ) : filteredCourses.length === 0 ? (
        <div className="animate-content-enter bg-white rounded-2xl border border-[#D4DFD8] p-8 sm:p-10 text-center flex flex-col items-center justify-center">
          <div className="w-12 h-12 rounded-xl bg-[#E6F4EC] text-[#14532D] flex items-center justify-center mb-3">
            <FolderOpen className="w-6 h-6" aria-hidden="true" />
          </div>
          {hasActiveFilters ? (
            <>
              <h2 className="text-base font-semibold text-[#102118]">
                Tidak ada link Google Drive yang cocok dengan filter
              </h2>
              <p className="text-sm text-[#3F5047] mt-1">
                Ubah pilihan mata kuliah atau kata kunci pencarian untuk melihat daftar lainnya.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="btn-press mt-4 inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-[#165B3A] hover:bg-[#124B30] text-white text-sm font-semibold"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Reset Filter</span>
              </button>
            </>
          ) : (
            <>
              <h2 className="text-base font-semibold text-[#102118]">
                Belum ada mata kuliah terdaftar
              </h2>
              <p className="text-sm text-[#3F5047] mt-1 max-w-md">
                Setelah mata kuliah dan link Google Drive ditambahkan, seluruh tautan pengumpulan tugas akan tampil di halaman ini.
              </p>
            </>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredCourses.map((course) => {
            const links = Array.isArray(course.gdrive_links) ? course.gdrive_links : [];
            const canManageThisCourse =
              isAdmin || (isPj && Number(course.id) === Number(pjCourseId));

            return (
              <section
                key={course.id}
                aria-label={`Link Google Drive ${course.name}`}
                className="rounded-2xl bg-white border border-[#D4DFD8] p-5 flex flex-col justify-between gap-4 hover:border-[#73867B] transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 space-y-1">
                      <h2 className="text-base font-semibold text-[#102118] leading-snug break-words">
                        {course.name}
                      </h2>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold tabular-nums ${
                          links.length > 0
                            ? 'bg-[#E6F4EC] text-[#14532D]'
                            : 'bg-[#EEF3F0] text-[#4E5E55]'
                        }`}
                      >
                        <FolderOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{links.length} Link Pengumpulan</span>
                      </span>
                    </div>

                    {canManageThisCourse && onManageCourseLinks && (
                      <button
                        type="button"
                        onClick={() => onManageCourseLinks(course.id)}
                        className="btn-press inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-lg bg-[#F4F9F6] border border-[#D4DFD8] hover:border-[#165B3A] text-xs font-semibold text-[#14532D] shrink-0"
                      >
                        <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Kelola</span>
                      </button>
                    )}
                  </div>

                  {links.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#D4DFD8] bg-[#F9FCFA] px-3.5 py-4 text-xs text-[#4E5E55] flex items-center justify-between gap-2 flex-wrap">
                      <span>Belum ada link Google Drive untuk mata kuliah ini.</span>
                      {canManageThisCourse && onManageCourseLinks && (
                        <button
                          type="button"
                          onClick={() => onManageCourseLinks(course.id)}
                          className="btn-press inline-flex items-center gap-1 min-h-[40px] px-3 py-1.5 rounded-lg bg-[#165B3A] hover:bg-[#124B30] text-white text-xs font-semibold"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Tambah Link</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <ul className="space-y-2.5">
                      {links.map((link) => {
                        const isCopied = copiedLinkId === link.id;
                        return (
                          <li
                            key={link.id}
                            className="rounded-xl border border-[#D4DFD8] bg-[#F9FCFA] p-3 space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <p className="text-sm font-semibold text-[#102118] break-words">
                                  {link.title}
                                </p>
                                <a
                                  href={link.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs text-[#14532D] underline hover:text-[#0E3B26] break-all font-medium block"
                                >
                                  {link.url}
                                </a>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 flex-wrap">
                              <a
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn-press inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-lg bg-[#165B3A] hover:bg-[#124B30] text-white text-xs font-semibold"
                              >
                                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Buka Drive</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => handleCopyLink(link)}
                                className="btn-press inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-[#73867B] hover:border-[#165B3A] text-xs font-semibold text-[#102118]"
                              >
                                {isCopied ? (
                                  <Check className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5 text-[#3F5047]" aria-hidden="true" />
                                )}
                                <span>{isCopied ? 'Tersalin' : 'Salin Link'}</span>
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
