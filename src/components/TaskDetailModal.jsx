import React, { useRef } from 'react';
import {
  AlertCircle,
  CalendarClock,
  ExternalLink,
  FolderOpen,
  Pencil,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import useDialogA11y from '../hooks/useDialogA11y';
import { formatDeadlineWib, getCountdownInfo } from '../utils/wibTime';
import MarkdownViewer from './MarkdownViewer';

/**
 * Full-detail modal displaying a task's metadata, Markdown description,
 * Google Drive submission link, and photo attachments.
 */
export default function TaskDetailModal({
  task,
  nowMs,
  canManage = false,
  isLightboxOpen = false,
  onClose,
  onEdit,
  onRequestDelete,
  onOpenLightbox,
}) {
  const dialogRef = useRef(null);

  useDialogA11y({
    isOpen: Boolean(task),
    onClose,
    paused: isLightboxOpen,
    containerRef: dialogRef,
  });

  if (!task) return null;

  const countdown = getCountdownInfo(task.deadline, nowMs);
  const images = Array.isArray(task.image_urls) ? task.image_urls : [];
  const gdriveLink = task.submit_via_gdrive && task.gdrive_link?.url ? task.gdrive_link : null;
  const trimmedDescription = typeof task.description === 'string' ? task.description.trim() : '';

  let statusBadge = (
    <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#E6F4EC] text-[#14532D] text-xs font-semibold">
      Aktif
    </span>
  );

  let deadlineBannerClass = 'bg-[#F2F7F4] border-[#D4DFD8] text-[#102118]';
  let countdownTextClass = 'text-[#14532D]';
  let calendarIconClass = 'text-[#14532D]';

  if (countdown.isExpired) {
    statusBadge = (
      <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#EEF3F0] text-[#3F5047] text-xs font-medium">
        Expired
      </span>
    );
    deadlineBannerClass = 'bg-[#F6F8F7] bg-hatched border-[#D4DFD8] text-[#3F5047]';
    countdownTextClass = 'text-[#3F5047]';
    calendarIconClass = 'text-[#3F5047]';
  } else if (countdown.isCritical) {
    statusBadge = (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FEE2E2] text-[#991B1B] text-xs font-semibold">
        <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Kritis &lt; 3j</span>
      </span>
    );
    deadlineBannerClass = 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]';
    countdownTextClass = 'text-[#991B1B]';
    calendarIconClass = 'text-[#991B1B]';
  } else if (countdown.isUrgent) {
    statusBadge = (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FEF3C7] text-[#92400E] text-xs font-semibold">
        <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
        <span>&lt; 24 Jam</span>
      </span>
    );
    deadlineBannerClass = 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]';
    countdownTextClass = 'text-[#92400E]';
    calendarIconClass = 'text-[#B45309]';
  }

  return (
    <div
      className="animate-overlay-fade fixed inset-0 z-50 bg-[#0B1F15]/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-detail-modal-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-pop w-full max-w-2xl bg-white rounded-t-2xl sm:rounded-2xl border border-[#D4DFD8] shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden"
      >
        {/* Sticky Header */}
        <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-[#E6EFEA] shrink-0 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap pt-1">
              <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#E6F4EC] text-[#14532D] text-xs font-semibold">
                {task.course_name}
              </span>
              <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#EEF3F0] text-[#3F5047] font-mono text-xs font-medium">
                Minggu {task.week}
              </span>
              {statusBadge}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="btn-press inline-flex items-center justify-center min-h-[44px] min-w-[44px] -mr-2 -mt-1 rounded-lg text-[#3F5047] hover:bg-[#EBF5EF] hover:text-[#102118] shrink-0"
              aria-label="Tutup detail tugas"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <h2
            id="task-detail-modal-title"
            className="text-lg sm:text-xl font-bold text-[#102118] leading-snug break-words"
          >
            {task.title}
          </h2>

          <div
            className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 flex-wrap ${deadlineBannerClass}`}
          >
            <div className="flex items-center gap-2 text-xs font-medium">
              <CalendarClock className={`w-4 h-4 shrink-0 ${calendarIconClass}`} aria-hidden="true" />
              <span>{formatDeadlineWib(task.deadline)}</span>
            </div>
            <span className={`font-mono text-xs font-semibold tabular-nums ${countdownTextClass}`}>
              {countdown.label}
            </span>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="px-5 sm:px-6 py-5 overflow-y-auto space-y-5 flex-1">
          <section aria-labelledby="task-detail-desc-heading">
            <h3
              id="task-detail-desc-heading"
              className="text-xs font-semibold text-[#3F5047] mb-2"
            >
              Deskripsi Tugas
            </h3>
            {trimmedDescription ? (
              <div className="rounded-xl border border-[#E6EFEA] bg-[#FAFCFB] p-4 sm:p-5">
                <MarkdownViewer content={task.description} />
              </div>
            ) : (
              <p className="rounded-xl border border-[#E6EFEA] bg-[#FAFCFB] px-4 py-3 text-sm text-[#4E5E55]">
                Belum ada deskripsi tertulis untuk tugas ini.
              </p>
            )}
          </section>

          {gdriveLink && (
            <section aria-labelledby="task-detail-gdrive-heading">
              <h3
                id="task-detail-gdrive-heading"
                className="text-xs font-semibold text-[#3F5047] mb-2"
              >
                Link Pengumpulan Google Drive
              </h3>
              <div className="rounded-xl border border-[#D4DFD8] bg-[#F7FBF8] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-[#102118]">
                    <FolderOpen className="w-4 h-4 text-[#14532D] shrink-0" aria-hidden="true" />
                    <span className="truncate">{gdriveLink.title}</span>
                  </div>
                  <p className="text-xs text-[#3F5047] break-all">{gdriveLink.url}</p>
                </div>

                <a
                  href={gdriveLink.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-press inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-[#165B3A] hover:bg-[#124B30] text-white text-xs font-semibold shrink-0"
                >
                  <span>Buka Drive</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            </section>
          )}

          {images.length > 0 && (
            <section aria-labelledby="task-detail-images-heading">
              <h3
                id="task-detail-images-heading"
                className="text-xs font-semibold text-[#3F5047] mb-2"
              >
                Lampiran Foto ({images.length})
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {images.map((url, idx) => (
                  <button
                    key={`${url}-${idx}`}
                    type="button"
                    onClick={() => onOpenLightbox(images, idx, task.title)}
                    className="btn-press group/img relative aspect-[4/3] w-full rounded-xl overflow-hidden border border-[#D4DFD8] bg-[#EBF5EF]"
                    aria-label={`Perbesar lampiran ${idx + 1} dari ${images.length} untuk ${task.title}`}
                  >
                    <img
                      src={url}
                      alt={`Lampiran ${task.title} ${idx + 1}`}
                      width={320}
                      height={240}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover/img:scale-105 transition-transform duration-200 ease-out"
                    />
                    <div className="hidden sm:flex absolute inset-0 bg-black/0 group-hover/img:bg-black/40 items-center justify-center opacity-0 group-hover/img:opacity-100 transition-opacity">
                      <ZoomIn className="w-5 h-5 text-white drop-shadow" aria-hidden="true" />
                    </div>
                    <span
                      aria-hidden="true"
                      className="sm:hidden absolute bottom-1.5 right-1.5 inline-flex items-center justify-center w-7 h-7 rounded-md bg-[#0B1F15]/75 text-white"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-[#E6EFEA] bg-[#FAFCFB] shrink-0 flex items-center justify-between gap-2.5 flex-wrap">
          {canManage && (
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(task);
                }}
                className="btn-press inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-lg border border-[#73867B] bg-white hover:bg-[#EBF5EF] text-xs font-semibold text-[#102118]"
              >
                <Pencil className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" />
                <span>Edit Tugas</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequestDelete(task);
                }}
                className="btn-press inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-xs font-semibold text-[#991B1B]"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Hapus</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="btn-press ml-auto min-h-[44px] px-4 py-2 rounded-lg border border-[#73867B] bg-white hover:bg-[#EBF5EF] text-sm font-semibold text-[#102118]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
