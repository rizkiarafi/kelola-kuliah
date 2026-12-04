import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, ExternalLink, Loader2, X } from 'lucide-react';
import useDialogA11y from '../hooks/useDialogA11y';

const MIME_EXT_MAP = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

function buildDownloadFilename(url, title, index, mimeType = '') {
  const slug = String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
  const baseName = slug || 'lampiran-tugas';

  const normalizedMime = String(mimeType || '').split(';')[0].trim().toLowerCase();
  let ext = MIME_EXT_MAP[normalizedMime] || '';

  if (!ext && url) {
    try {
      const pathname = new URL(url, window.location.href).pathname;
      const match = pathname.match(/\.([a-z0-9]{2,5})$/i);
      if (match) {
        ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
      }
    } catch {
      // ignore invalid URL parsing
    }
  }

  return `${baseName}-${index + 1}.${ext || 'jpg'}`;
}

export default function LightboxModal({ images, currentIndex, title = '', onChangeIndex, onClose }) {
  const dialogRef = useRef(null);
  const [isDownloading, setIsDownloading] = useState(false);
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

  async function handleDownload() {
    if (isDownloading || !currentUrl) return;
    setIsDownloading(true);

    try {
      const response = await fetch(currentUrl);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const blob = await response.blob();
      const filename = buildDownloadFilename(currentUrl, title, currentIndex, blob.type);
      const blobUrl = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch {
      const filename = buildDownloadFilename(currentUrl, title, currentIndex);
      let fallbackHref = currentUrl;
      try {
        const parsed = new URL(currentUrl, window.location.href);
        parsed.searchParams.set('download', filename);
        fallbackHref = parsed.toString();
      } catch {
        const sep = currentUrl.includes('?') ? '&' : '?';
        fallbackHref = `${currentUrl}${sep}download=${encodeURIComponent(filename)}`;
      }

      const link = document.createElement('a');
      link.href = fallbackHref;
      link.download = filename;
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setIsDownloading(false);
    }
  }

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau lampiran gambar"
      tabIndex={-1}
      className="animate-overlay-fade fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center p-4"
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
            className="focus-ring-light btn-press absolute left-2 sm:left-4 z-20 inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg bg-black/70 hover:bg-black/90 text-white border border-white/25"
            aria-label="Gambar sebelumnya"
          >
            <ChevronLeft className="w-6 h-6" aria-hidden="true" />
          </button>
        )}

        <div className="relative inline-block max-w-[90vw] max-h-[80dvh]">
          <img
            key={currentUrl}
            src={currentUrl}
            alt={`Lampiran tugas ${currentIndex + 1} dari ${images.length}`}
            className="animate-modal-pop block max-h-[80dvh] max-w-[90vw] w-auto h-auto object-contain rounded-xl shadow-2xl"
          />

          {/* Bottom-Right Semi-Transparent Overlay Actions */}
          <div className="absolute bottom-3 right-3 z-10 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleDownload}
              disabled={isDownloading}
              aria-busy={isDownloading}
              aria-label={isDownloading ? 'Sedang mengunduh gambar' : 'Download gambar ini'}
              title={isDownloading ? 'Mengunduh...' : 'Download gambar'}
              className="focus-ring-light btn-press inline-flex items-center justify-center w-[52px] h-[52px] rounded-2xl bg-neutral-900/60 hover:bg-neutral-900/80 disabled:opacity-70 backdrop-blur-md border border-white/20 text-white shadow-lg transition-colors"
            >
              {isDownloading ? (
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
            <a
              href={currentUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Buka gambar di tab baru"
              title="Buka di tab baru"
              className="focus-ring-light btn-press inline-flex items-center justify-center w-[52px] h-[52px] rounded-2xl bg-neutral-900/60 hover:bg-neutral-900/80 backdrop-blur-md border border-white/20 text-white shadow-lg transition-colors"
            >
              <ExternalLink className="w-5 h-5" aria-hidden="true" />
            </a>
          </div>
        </div>

        {images.length > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex((currentIndex + 1) % images.length)}
            className="focus-ring-light btn-press absolute right-2 sm:right-4 z-20 inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg bg-black/70 hover:bg-black/90 text-white border border-white/25"
            aria-label="Gambar berikutnya"
          >
            <ChevronRight className="w-6 h-6" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
