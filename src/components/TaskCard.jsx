import React from 'react';
import { AlertCircle, CalendarClock, FolderOpen, Pencil, Trash2 } from 'lucide-react';
import { formatDeadlineWib, getCountdownInfo } from '../utils/wibTime';
import { getDescriptionPreview } from '../utils/markdownPreview';

export default function TaskCard({
  task,
  nowMs,
  isAdmin,
  canManage,
  onEdit,
  onRequestDelete,
  onSelectTask,
}) {
  const showManageActions = canManage !== undefined ? canManage : isAdmin;
  const countdown = getCountdownInfo(task.deadline, nowMs);
  const images = Array.isArray(task.image_urls) ? task.image_urls : [];
  const gdriveLink = task.submit_via_gdrive && task.gdrive_link?.url ? task.gdrive_link : null;
  const { firstLine, hasMore } = getDescriptionPreview(task.description);

  let statusBadge = (
    <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#E6F4EC] text-[#14532D] text-xs font-semibold">
      Aktif
    </span>
  );

  if (countdown.isExpired) {
    statusBadge = (
      <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#EEF3F0] text-[#3F5047] text-xs font-medium">
        Expired
      </span>
    );
  } else if (countdown.isCritical) {
    statusBadge = (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FEE2E2] text-[#991B1B] text-xs font-semibold">
        <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Kritis &lt; 3j</span>
      </span>
    );
  } else if (countdown.isUrgent) {
    statusBadge = (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FEF3C7] text-[#92400E] text-xs font-semibold">
        <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
        <span>&lt; 24 Jam</span>
      </span>
    );
  }

  const urgencyEdgeClass = !countdown.isExpired
    ? countdown.isCritical
      ? 'border-l-4 border-l-[#B91C1C]'
      : countdown.isUrgent
      ? 'border-l-4 border-l-[#D97706]'
      : ''
    : '';

  return (
    <article
      className={`relative group task-card-interactive rounded-2xl border border-[#D4DFD8] p-5 flex flex-col justify-between hover:border-[#165B3A]/60 focus-within:ring-2 focus-within:ring-[#165B3A]/35 focus-within:border-[#165B3A] ${urgencyEdgeClass} ${
        countdown.isExpired ? 'bg-white bg-hatched' : 'bg-white'
      }`}
    >
      <div>
        {/* Card Header */}
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#E6F4EC] text-[#14532D] text-xs font-semibold">
              {task.course_name}
            </span>
            <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#EEF3F0] text-[#3F5047] font-mono text-xs font-medium">
              Minggu {task.week}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {statusBadge}
            {showManageActions && (
              <div className="relative z-10 flex items-center gap-1.5 ml-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit(task);
                  }}
                  className="btn-press inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] rounded-lg border border-transparent text-[#3F5047] hover:text-[#14532D] hover:bg-[#E6F4EC] hover:border-[#D4DFD8]"
                  title="Edit tugas"
                  aria-label={`Edit tugas ${task.title}`}
                >
                  <Pencil className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRequestDelete(task);
                  }}
                  className="btn-press inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] rounded-lg border border-transparent text-[#3F5047] hover:text-[#991B1B] hover:bg-[#FEE2E2] hover:border-[#FECACA]"
                  title="Hapus tugas"
                  aria-label={`Hapus tugas ${task.title}`}
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Title with stretched card trigger */}
        <h3 className="text-base font-semibold text-[#102118] group-hover:text-[#14532D] transition-colors mt-3 leading-snug">
          <button
            type="button"
            onClick={() => onSelectTask(task)}
            className="text-left w-full rounded-md after:content-[''] after:absolute after:inset-0"
          >
            {task.title}
          </button>
        </h3>

        {/* Horizontal Preview Row: First-line description (left) + Single thumbnail (right) */}
        <div className="mt-2.5 flex items-start justify-between gap-3.5">
          <div className="flex-1 min-w-0 space-y-1.5">
            {firstLine ? (
              <p className="text-sm text-[#3F5047] leading-relaxed line-clamp-2 break-words">
                {firstLine}
              </p>
            ) : (
              images.length > 0 &&
              !gdriveLink && (
                <p className="text-sm text-[#4E5E55] leading-relaxed">
                  Lampiran foto tersedia. Klik untuk lihat detail.
                </p>
              )
            )}

            {gdriveLink && (
              <span className="inline-flex items-center gap-1.5 max-w-full px-2 py-0.5 rounded-md bg-[#F2F7F4] border border-[#D4DFD8] text-xs font-medium text-[#14532D]">
                <FolderOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{gdriveLink.title}</span>
              </span>
            )}

            <span className="block text-xs font-semibold text-[#14532D] group-hover:underline">
              {hasMore || images.length > 0 || gdriveLink ? 'Lihat detail lengkap' : 'Lihat detail'}
            </span>
          </div>

          {images.length > 0 && (
            <div className="relative shrink-0 w-20 h-[64px] sm:w-24 sm:h-[72px] rounded-xl overflow-hidden border border-[#D4DFD8] bg-[#EBF5EF]">
              <img
                src={images[0]}
                alt={`Pratinjau lampiran ${task.title}`}
                width={96}
                height={72}
                loading="lazy"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200 ease-out"
              />
              {images.length > 1 && (
                <span
                  aria-label={`${images.length} lampiran foto`}
                  className="absolute bottom-1 right-1 bg-[#0B1F15]/80 text-white font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded-md tabular-nums"
                >
                  +{images.length - 1}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Footer: Deadline WIB & Countdown */}
      <div className="border-t border-[#E6EFEA] pt-3 mt-4 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 text-xs text-[#3F5047]">
          <CalendarClock className="w-4 h-4 text-[#14532D] shrink-0" aria-hidden="true" />
          <span>{formatDeadlineWib(task.deadline)}</span>
        </div>

        <span
          className={`font-mono text-xs font-semibold tabular-nums ${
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
    </article>
  );
}
