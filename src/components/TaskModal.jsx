import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, Plus, RotateCcw, UploadCloud, X } from 'lucide-react';
import { api } from '../utils/api';
import { toWibDateTimeLocal } from '../utils/wibTime';

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const DRAFT_STORAGE_KEY = 'kelola_kuliah_task_draft_v1';

function readDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeDraft(draft) {
  try {
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage quota errors
  }
}

function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export default function TaskModal({
  isOpen,
  onClose,
  initialTask,
  courses,
  onOpenCoursesModal,
  onSaved,
  onNotify,
}) {
  const fileInputRef = useRef(null);
  const pendingFilesRef = useRef([]);
  const wasOpenRef = useRef(false);
  const activeSessionKeyRef = useRef(null);
  const skipNextDraftSaveRef = useRef(false);

  const [courseId, setCourseId] = useState('');
  const [title, setTitle] = useState('');
  const [week, setWeek] = useState(1);
  const [deadline, setDeadline] = useState('');
  const [description, setDescription] = useState('');
  const [existingUrls, setExistingUrls] = useState([]);
  const [pendingFiles, setPendingFiles] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    pendingFilesRef.current = pendingFiles;
  }, [pendingFiles]);

  // Strict open-transition & session guard: never reset form while already open on the same task
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      activeSessionKeyRef.current = null;
      pendingFilesRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      pendingFilesRef.current = [];
      setPendingFiles([]);
      return;
    }

    const sessionKey = initialTask ? `edit-${initialTask.id}` : 'new';
    const shouldInitialize = !wasOpenRef.current || activeSessionKeyRef.current !== sessionKey;
    if (!shouldInitialize) return;

    wasOpenRef.current = true;
    activeSessionKeyRef.current = sessionKey;
    skipNextDraftSaveRef.current = true;

    if (initialTask) {
      setCourseId(String(initialTask.course_id || ''));
      setTitle(initialTask.title || '');
      setWeek(initialTask.week || 1);
      setDeadline(toWibDateTimeLocal(initialTask.deadline));
      setDescription(initialTask.description || '');
      setExistingUrls(Array.isArray(initialTask.image_urls) ? initialTask.image_urls : []);
      setPendingFiles([]);
    } else {
      const draft = readDraft();
      const defaultCourseId = courses[0]?.id ? String(courses[0].id) : '';
      const validDraftCourse =
        draft?.courseId && courses.some((c) => String(c.id) === String(draft.courseId))
          ? String(draft.courseId)
          : defaultCourseId;

      setCourseId(validDraftCourse);
      setTitle(draft?.title || '');
      setWeek(draft?.week ? Number(draft.week) : 1);
      setDeadline(draft?.deadline || '');
      setDescription(draft?.description || '');
      setExistingUrls([]);
      setPendingFiles([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialTask?.id]);

  // Set default courseId only if it's still empty after courses load
  useEffect(() => {
    if (isOpen && !initialTask && !courseId && courses.length > 0) {
      setCourseId(String(courses[0].id));
    }
  }, [isOpen, initialTask, courseId, courses]);

  // Auto-save draft to localStorage while adding a new task
  useEffect(() => {
    if (!isOpen || initialTask || activeSessionKeyRef.current !== 'new') return;
    if (skipNextDraftSaveRef.current) {
      skipNextDraftSaveRef.current = false;
      return;
    }
    writeDraft({
      courseId,
      title,
      week,
      deadline,
      description,
    });
  }, [isOpen, initialTask, courseId, title, week, deadline, description]);

  useEffect(() => {
    return () => {
      pendingFilesRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  if (!isOpen) return null;

  function handleResetForm() {
    clearDraft();
    pendingFilesRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    pendingFilesRef.current = [];
    setCourseId(courses[0]?.id ? String(courses[0].id) : '');
    setTitle('');
    setWeek(1);
    setDeadline('');
    setDescription('');
    setExistingUrls([]);
    setPendingFiles([]);
    onNotify('Form tugas dikosongkan');
  }

  function handleSelectFiles(fileList) {
    const valid = [];
    for (const file of Array.from(fileList || [])) {
      if (!ALLOWED_TYPES.includes(file.type.toLowerCase())) {
        onNotify(`Format "${file.name}" harus JPG, PNG, atau WEBP`, 'error');
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        onNotify(`Ukuran "${file.name}" melebihi 5 MB`, 'error');
        continue;
      }
      valid.push({
        id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }
    if (valid.length > 0) {
      setPendingFiles((prev) => [...prev, ...valid]);
    }
  }

  function removeExistingUrl(urlToRemove) {
    setExistingUrls((prev) => prev.filter((u) => u !== urlToRemove));
  }

  function removePendingFile(idToRemove) {
    setPendingFiles((prev) => {
      const target = prev.find((item) => item.id === idToRemove);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== idToRemove);
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!courseId) {
      onNotify('Silakan pilih atau tambahkan mata kuliah terlebih dahulu', 'error');
      return;
    }
    if (!title.trim() || !deadline) {
      onNotify('Judul tugas dan deadline wajib diisi', 'error');
      return;
    }

    setSubmitting(true);
    try {
      let uploadedUrls = [];
      if (pendingFiles.length > 0) {
        const uploadRes = await api.uploadImages(pendingFiles.map((p) => p.file));
        uploadedUrls = uploadRes.urls || (uploadRes.url ? [uploadRes.url] : []);
      }

      const finalImageUrls = [...existingUrls, ...uploadedUrls];
      const payload = {
        course_id: Number(courseId),
        title: title.trim(),
        week: Number(week),
        deadline: `${deadline}:00+07:00`,
        description: description.trim() || null,
        image_urls: finalImageUrls,
      };

      if (initialTask) {
        await api.updateTask(initialTask.id, payload);
        onNotify('Tugas berhasil diperbarui');
      } else {
        await api.createTask(payload);
        clearDraft();
        onNotify('Tugas berhasil ditambahkan');
      }
      await onSaved();
      onClose();
    } catch (err) {
      onNotify(err.message || 'Gagal menyimpan tugas', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  const hasDraftInput = Boolean(title || deadline || description || pendingFiles.length > 0);

  return (
    <div className="animate-overlay-fade fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="animate-modal-pop w-full max-w-2xl bg-white rounded-3xl p-6 border border-[#EAECF0] shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-[#EAECF0]">
          <div>
            <h2 className="text-lg font-semibold text-[#111827]">
              {initialTask ? 'Edit Tugas Kuliah' : 'Tambah Tugas Kuliah'}
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Seluruh tenggat waktu diproses dalam zona waktu WIB (Asia/Jakarta).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
            aria-label="Tutup modal tugas"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {/* Course Select */}
          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1.5">
              Mata Kuliah <span className="text-[#B91C1C]">*</span>
            </label>
            {courses.length === 0 ? (
              <div className="p-3.5 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-[#B45309] font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Belum ada mata kuliah. Tambahkan mata kuliah terlebih dahulu.</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCoursesModal();
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#165B3A] text-white text-xs font-semibold shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah MK</span>
                </button>
              </div>
            ) : (
              <select
                required
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EAECF0] bg-white text-sm text-[#111827] focus:outline-none focus:border-[#165B3A] focus:ring-2 focus:ring-[#165B3A]/15"
              >
                <option value="" disabled>
                  Pilih Mata Kuliah
                </option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Title */}
          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1.5">
              Judul Tugas <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Laporan Praktikum Modul 3"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#EAECF0] text-sm text-[#111827] focus:outline-none focus:border-[#165B3A] focus:ring-2 focus:ring-[#165B3A]/15"
            />
          </div>

          {/* Week & Deadline Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                Minggu Keberapa <span className="text-[#B91C1C]">*</span>
              </label>
              <select
                required
                value={week}
                onChange={(e) => setWeek(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EAECF0] bg-white text-sm text-[#111827] focus:outline-none focus:border-[#165B3A] focus:ring-2 focus:ring-[#165B3A]/15"
              >
                {Array.from({ length: 16 }, (_, i) => i + 1).map((w) => (
                  <option key={w} value={w}>
                    Minggu {w}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#374151] mb-1.5">
                Deadline (WIB / Asia/Jakarta) <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                type="datetime-local"
                required
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EAECF0] text-sm text-[#111827] focus:outline-none focus:border-[#165B3A] focus:ring-2 focus:ring-[#165B3A]/15"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-[#374151]">
                Deskripsi / Instruksi Tugas (Opsional)
              </label>
              <span className="text-[11px] text-[#6B7280]">
                Link (https://...) akan otomatis bisa diklik
              </span>
            </div>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detail pengerjaan, format file, atau tautan pengumpulan (Google Classroom/Drive)..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#EAECF0] text-sm text-[#111827] focus:outline-none focus:border-[#165B3A] focus:ring-2 focus:ring-[#165B3A]/15"
            />
          </div>

          {/* Image Upload Drag & Drop */}
          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1.5">
              Lampiran Foto / Gambar (Opsional)
            </label>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleSelectFiles(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`cursor-pointer border-2 border-dashed rounded-2xl p-5 text-center transition-colors ${
                isDragging
                  ? 'border-[#165B3A] bg-[#E8F5EE]/50'
                  : 'border-[#D0D5DD] hover:border-[#165B3A] bg-[#FAFAFA]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  handleSelectFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <UploadCloud className="w-7 h-7 text-[#165B3A] mx-auto mb-2" />
              <p className="text-sm font-medium text-[#111827]">
                Klik atau seret foto ke sini untuk mengunggah
              </p>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Mendukung JPG, PNG, WEBP (maks. 5 MB per file, bisa beberapa foto)
              </p>
            </div>

            {(existingUrls.length > 0 || pendingFiles.length > 0) && (
              <div className="mt-3 grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                {existingUrls.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="relative h-20 rounded-xl overflow-hidden border border-[#EAECF0] bg-[#F9FAFB]"
                  >
                    <img src={url} alt={`Lampiran ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removeExistingUrl(url)}
                      className="absolute top-1 right-1 p-1 rounded-full bg-[#B91C1C] text-white hover:bg-[#991B1B] shadow"
                      aria-label="Hapus foto"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}

                {pendingFiles.map((item) => (
                  <div
                    key={item.id}
                    className="relative h-20 rounded-xl overflow-hidden border border-[#52B788] bg-[#F9FAFB]"
                  >
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removePendingFile(item.id)}
                      className="absolute top-1 right-1 p-1 rounded-full bg-[#B91C1C] text-white hover:bg-[#991B1B] shadow"
                      aria-label="Batalkan foto"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="pt-3 border-t border-[#EAECF0] flex items-center justify-between gap-2.5 flex-wrap">
            <div>
              {!initialTask && hasDraftInput && (
                <button
                  type="button"
                  onClick={handleResetForm}
                  className="btn-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#EAECF0] bg-white text-xs font-medium text-[#6B7280] hover:text-[#B91C1C] hover:border-[#FECACA]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Form</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="btn-press px-4 py-2.5 rounded-full border border-[#EAECF0] bg-white text-sm font-medium text-[#374151] hover:bg-[#F9FAFB]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting || courses.length === 0}
                className="btn-press inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#165B3A] hover:bg-[#124B30] disabled:opacity-60 text-white text-sm font-semibold shadow-sm"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{initialTask ? 'Simpan Perubahan' : 'Simpan Tugas'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
