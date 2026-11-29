import React, { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, X } from 'lucide-react';
import useDialogA11y from '../hooks/useDialogA11y';

export default function LightboxModal({ images, currentIndex, onChangeIndex, onClose }) {
  const dialogRef = useRef(null);
  const hasImages = Boolean(images && images.length > 0);

  useDialogA11y({ isOpen: hasImages, onClose, containerRef: dialogRef });

  useEffect(() => {
    if (!hasImages) return undefined;
    function handleKeyDown(e) {
      if (e.key === 'ArrowLeft' && images.length > 1) {
        onChangeIndex((currentIndex - 1 + images.length) % images.length);
      }
      if (e.key === 'ArrowRight' && images.length > 1) {
        onChangeIndex((currentIndex + 1) % images.length);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasImages, images, currentIndex, onChangeIndex]);

  if (!hasImages) return null;

  const currentUrl = images[currentIndex] || images[0];

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau lampiran gambar"
      tabIndex={-1}
      className="animate-overlay-fade fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center p-4"
      onClick={onClose}
    >
      {/* Top Toolbar */}
      <div
        className="w-full max-w-5xl flex items-center justify-between text-white mb-3 gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="px-3 py-1.5 rounded-md bg-white/15 text-xs font-mono font-medium">
            {currentIndex + 1} / {images.length}
          </span>
          <a
            href={currentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="focus-ring-light btn-press inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold text-white transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Buka di Tab Baru</span>
          </a>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="focus-ring-light btn-press inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg bg-white/15 hover:bg-white/25 text-white"
          aria-label="Tutup lightbox"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Main Image Stage */}
      <div
        className="relative flex items-center justify-center max-w-5xl w-full"
        onClick={(e) => e.stopPropagation()}
      >
        {images.length > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex((currentIndex - 1 + images.length) % images.length)}
            className="focus-ring-light btn-press absolute left-2 sm:left-4 z-10 inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg bg-black/70 hover:bg-black/90 text-white border border-white/25"
            aria-label="Gambar sebelumnya"
          >
            <ChevronLeft className="w-6 h-6" aria-hidden="true" />
          </button>
        )}

        <img
          key={currentUrl}
          src={currentUrl}
          alt={`Lampiran tugas ${currentIndex + 1} dari ${images.length}`}
          className="animate-modal-pop max-h-[80dvh] max-w-[90vw] object-contain rounded-xl shadow-2xl"
        />

        {images.length > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex((currentIndex + 1) % images.length)}
            className="focus-ring-light btn-press absolute right-2 sm:right-4 z-10 inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg bg-black/70 hover:bg-black/90 text-white border border-white/25"
            aria-label="Gambar berikutnya"
          >
            <ChevronRight className="w-6 h-6" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
