import React, { useEffect } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, X } from 'lucide-react';

export default function LightboxModal({ images, currentIndex, onChangeIndex, onClose }) {
  useEffect(() => {
    if (!images?.length) return;
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && images.length > 1) {
        onChangeIndex((currentIndex - 1 + images.length) % images.length);
      }
      if (e.key === 'ArrowRight' && images.length > 1) {
        onChangeIndex((currentIndex + 1) % images.length);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [images, currentIndex, onChangeIndex, onClose]);

  if (!images || !images.length) return null;

  const currentUrl = images[currentIndex] || images[0];

  return (
    <div
      className="animate-overlay-fade fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex flex-col items-center justify-center p-4"
      onClick={onClose}
    >
      {/* Top Toolbar */}
      <div
        className="w-full max-w-5xl flex items-center justify-between text-white mb-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <span className="px-3 py-1 rounded-full bg-white/10 text-xs font-mono font-medium">
            {currentIndex + 1} / {images.length}
          </span>
          <a
            href={currentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Buka di Tab Baru</span>
          </a>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="btn-press p-2 rounded-full bg-white/10 hover:bg-white/20 text-white"
          aria-label="Tutup lightbox"
        >
          <X className="w-5 h-5" />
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
            className="btn-press absolute left-2 sm:left-4 z-10 p-2.5 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/15"
            aria-label="Gambar sebelumnya"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        <img
          key={currentUrl}
          src={currentUrl}
          alt={`Lampiran tugas ${currentIndex + 1}`}
          className="animate-modal-pop max-h-[82vh] max-w-[90vw] object-contain rounded-xl shadow-2xl"
        />

        {images.length > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex((currentIndex + 1) % images.length)}
            className="btn-press absolute right-2 sm:right-4 z-10 p-2.5 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/15"
            aria-label="Gambar berikutnya"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}
      </div>
    </div>
  );
}
