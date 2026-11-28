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
          className="text-[#165B3A] underline hover:text-[#0E3B26] break-all font-medium"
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
  index = 0,
  nowMs,
  isAdmin,
  onEdit,
  onRequestDelete,
  onOpenLightbox,
}) {
  const countdown = getCountdownInfo(task.deadline, nowMs);
  const images = Array.isArray(task.image_urls) ? task.image_urls : [];
  const visibleImages = images.slice(0, 3);
  const extraCount = images.length > 3 ? images.length - 3 : 0;

  let statusBadge = (
    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#E8F5EE] text-[#165B3A] border border-[#C6E9D5] text-xs font-medium">
      Aktif
    </span>
  );

  if (countdown.isExpired) {
    statusBadge = (
      <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#F3F4F6] text-[#4B5563] border border-[#E5E7EB] text-xs font-medium">
        Expired
      </span>
    );
  } else if (countdown.isCritical) {
    statusBadge = (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA] text-xs font-semibold">
        <AlertCircle className="w-3.5 h-3.5" />
        <span>Kritis &lt; 3j</span>
      </span>
    );
  } else if (countdown.isUrgent) {
    statusBadge = (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] text-xs font-semibold">
        <AlertCircle className="w-3.5 h-3.5" />
        <span>&lt; 24 Jam</span>
      </span>
    );
  }

  return (
    <article
      style={{ animationDelay: `${Math.min(index * 55, 330)}ms` }}
      className={`group bento-card-hover animate-fade-in-up rounded-[20px] border border-[#EAECF0] p-5 flex flex-col justify-between shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:border-[#D0D5DD] ${
        countdown.isExpired ? 'bg-white bg-hatched' : 'bg-white'
      }`}
    >
      <div>
        {/* Card Header */}
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#E8F5EE] text-[#165B3A] text-xs font-semibold">
              {task.course_name}
            </span>
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#F3F4F6] text-[#374151] text-xs font-medium">
              Minggu {task.week}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {statusBadge}
            {isAdmin && (
              <div className="flex items-center gap-1 ml-1">
                <button
                  type="button"
                  onClick={() => onEdit(task)}
                  className="btn-press p-1.5 rounded-full text-[#6B7280] hover:text-[#165B3A] hover:bg-[#E8F5EE]"
                  title="Edit tugas"
                  aria-label="Edit tugas"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onRequestDelete(task)}
                  className="btn-press p-1.5 rounded-full text-[#6B7280] hover:text-[#B91C1C] hover:bg-[#FEE2E2]"
                  title="Hapus tugas"
                  aria-label="Hapus tugas"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Body */}
        <h3 className="text-base font-semibold text-[#111827] group-hover:text-[#165B3A] transition-colors duration-200 mt-3 leading-snug">
          {task.title}
        </h3>

        {task.description && (
          <p className="text-sm text-[#4B5563] mt-1.5 whitespace-pre-line leading-relaxed">
            {renderDescriptionWithLinks(task.description)}
          </p>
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
                  onClick={() => onOpenLightbox(images, idx)}
                  className="group relative h-20 w-24 rounded-xl overflow-hidden border border-[#EAECF0] bg-[#F9FAFB] shrink-0 focus:outline-none focus:ring-2 focus:ring-[#165B3A]"
                  aria-label={`Lihat lampiran gambar ${idx + 1}`}
                >
                  <img
                    src={url}
                    alt={`Lampiran ${task.title} ${idx + 1}`}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300 ease-out"
                    loading="lazy"
                  />
                  {showExtraOverlay ? (
                    <div className="absolute inset-0 bg-black/55 flex items-center justify-center text-white text-sm font-semibold">
                      +{extraCount}
                    </div>
                  ) : (
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/35 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all">
                      <ZoomIn className="w-5 h-5 text-white drop-shadow" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer: Deadline WIB & Countdown */}
      <div className="border-t border-[#F2F4F7] pt-3 mt-4 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 text-xs text-[#6B7280]">
          <CalendarClock className="w-4 h-4 text-[#165B3A] shrink-0" />
          <span>{formatDeadlineWib(task.deadline)}</span>
        </div>

        <span
          className={`font-mono text-xs font-semibold tabular-nums ${
            countdown.isExpired
              ? 'text-[#6B7280]'
              : countdown.isCritical
              ? 'text-[#B91C1C]'
              : countdown.isUrgent
              ? 'text-[#B45309]'
              : 'text-[#165B3A]'
          }`}
        >
          {countdown.label}
        </span>
      </div>
    </article>
  );
}
