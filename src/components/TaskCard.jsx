import React from 'react';
import { AlertCircle, CalendarClock, Pencil, Trash2, ZoomIn } from 'lucide-react';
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

export default function TaskCard({
  task,
  nowMs,
  isAdmin,
  canManage,
  onEdit,
  onRequestDelete,
  onOpenLightbox,
}) {
  const showManageActions = canManage !== undefined ? canManage : isAdmin;
  const countdown = getCountdownInfo(task.deadline, nowMs);
  const images = Array.isArray(task.image_urls) ? task.image_urls : [];
  const visibleImages = images.slice(0, 3);
  const extraCount = images.length > 3 ? images.length - 3 : 0;
  const gdriveLink = task.submit_via_gdrive && task.gdrive_link?.url ? task.gdrive_link : null;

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
      className={`group task-card-interactive rounded-2xl border border-[#D4DFD8] p-5 flex flex-col justify-between hover:border-[#73867B] ${urgencyEdgeClass} ${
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
              <div className="flex items-center gap-1.5 ml-1">
                <button
                  type="button"
                  onClick={() => onEdit(task)}
                  className="btn-press inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] rounded-lg border border-transparent text-[#3F5047] hover:text-[#14532D] hover:bg-[#E6F4EC] hover:border-[#D4DFD8]"
                  title="Edit tugas"
                  aria-label={`Edit tugas ${task.title}`}
                >
                  <Pencil className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onRequestDelete(task)}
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

        {/* Body */}
        <h3 className="text-base font-semibold text-[#102118] group-hover:text-[#14532D] transition-colors mt-3 leading-snug">
          {task.title}
        </h3>

        {(task.description || gdriveLink) && (
          <div className="text-sm text-[#3F5047] mt-1.5 whitespace-pre-line leading-relaxed space-y-1">
            {task.description && <p>{renderDescriptionWithLinks(task.description)}</p>}
            {gdriveLink && (
              <p className="break-words">
                <span className="font-semibold text-[#102118]">{gdriveLink.title}:</span>{' '}
                <a
                  href={gdriveLink.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#14532D] underline hover:text-[#0E3B26] break-all font-medium"
                >
                  {gdriveLink.url}
                </a>
              </p>
            )}
          </div>
        )}

        {/* Direct Thumbnail Gallery */}
        {visibleImages.length > 0 && (
          <div className="mt-3.5 flex items-center gap-2.5 flex-wrap">
            {visibleImages.map((url, idx) => {
              const showExtraOverlay = idx === 2 && extraCount > 0;
              return (
                <button
                  key={`${url}-${idx}`}
                  type="button"
                  onClick={() => onOpenLightbox(images, idx, task.title)}
                  className="btn-press group/thumb relative h-20 w-24 rounded-lg overflow-hidden border border-[#D4DFD8] bg-[#EBF5EF] shrink-0"
                  aria-label={`Perbesar lampiran ${idx + 1} dari ${images.length} untuk ${task.title}`}
                >
                  <img
                    src={url}
                    alt={`Lampiran ${task.title} ${idx + 1}`}
                    width={96}
                    height={80}
                    className="h-full w-full object-cover group-hover/thumb:scale-105 transition-transform duration-200 ease-out"
                    loading="lazy"
                  />
                  {showExtraOverlay ? (
                    <div className="absolute inset-0 bg-[#0B1F15]/70 flex items-center justify-center text-white text-sm font-semibold">
                      +{extraCount}
                    </div>
                  ) : (
                    <>
                      <div className="hidden sm:flex absolute inset-0 bg-black/0 group-hover/thumb:bg-black/40 items-center justify-center opacity-0 group-hover/thumb:opacity-100 transition-opacity">
                        <ZoomIn className="w-5 h-5 text-white drop-shadow" aria-hidden="true" />
                      </div>
                      <span
                        aria-hidden="true"
                        className="sm:hidden absolute bottom-1 right-1 inline-flex items-center justify-center w-6 h-6 rounded-md bg-[#0B1F15]/75 text-white"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                      </span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        )}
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
