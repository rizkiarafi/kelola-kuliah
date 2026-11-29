import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, Lock, Plus, RotateCcw, UploadCloud, X } from 'lucide-react';
import useDialogA11y from '../hooks/useDialogA11y';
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
  lockedCourseId = null,
  canManageCourses = true,
  onOpenCoursesModal,
  onSaved,
  onNotify,
}) {
  const hasLockedCourse = Boolean(lockedCourseId);
  const lockedCourse = hasLockedCourse
    ? courses.find((c) => Number(c.id) === Number(lockedCourseId)) || null
    : null;
  const dialogRef = useRef(null);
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

  useDialogA11y({ isOpen, onClose, disabled: submitting, containerRef: dialogRef });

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
      setCourseId(hasLockedCourse ? String(lockedCourseId) : String(initialTask.course_id || ''));
      setTitle(initialTask.title || '');
      setWeek(initialTask.week || 1);
      setDeadline(toWibDateTimeLocal(initialTask.deadline));
      setDescription(initialTask.description || '');
      setExistingUrls(Array.isArray(initialTask.image_urls) ? initialTask.image_urls : []);
      setPendingFiles([]);
    } else {
      const draft = readDraft();
      const defaultCourseId = hasLockedCourse
        ? String(lockedCourseId)
        : courses[0]?.id
        ? String(courses[0].id)
        : '';
      const validDraftCourse = hasLockedCourse
        ? String(lockedCourseId)
        : draft?.courseId && courses.some((c) => String(c.id) === String(draft.courseId))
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
  }, [isOpen, initialTask?.id, lockedCourseId]);

  // Set default courseId only if it's still empty after courses load
  useEffect(() => {
    if (isOpen && hasLockedCourse && String(courseId) !== String(lockedCourseId)) {
      setCourseId(String(lockedCourseId));
    } else if (isOpen && !initialTask && !courseId && courses.length > 0) {
      setCourseId(String(courses[0].id));
    }
  }, [isOpen, initialTask, courseId, courses, hasLockedCourse, lockedCourseId]);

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
    setCourseId(hasLockedCourse ? String(lockedCourseId) : courses[0]?.id ? String(courses[0].id) : '');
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
    <div className="animate-overlay-fade fixed inset-0 z-50 bg-[#0B1F15]/60 flex items-center justify-center p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-modal-title"
        tabIndex={-1}
        className="animate-modal-pop w-full max-w-2xl bg-white rounded-2xl p-6 pb-8 border border-[#DCDCD4] shadow-2xl max-h-[90dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between pb-4 border-b border-[#DCDCD4]">
          <div>
            <h2 id="task-modal-title" className="text-lg font-semibold text-[#141816]">
              {initialTask ? 'Edit Tugas Kuliah' : 'Tambah Tugas Kuliah'}
            </h2>
            <p className="text-xs text-[#4A524D] mt-0.5">
              Seluruh tenggat waktu diproses dalam zona waktu WIB (Asia/Jakarta).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="btn-press inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg text-[#4A524D] hover:bg-[#EDEDEA] hover:text-[#141816]"
            aria-label="Tutup modal tugas"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {/* Course Select */}
          <div>
            <label htmlFor="task-course" className="block text-xs font-semibold text-[#141816] mb-1.5">
              Mata Kuliah <span className="text-[#991B1B]">*</span>
            </label>
            {hasLockedCourse ? (
              <div>
                <div
                  id="task-course"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-[#D4DFD8] bg-[#F4F9F6] text-sm font-semibold text-[#102118] flex items-center justify-between gap-2"
                >
                  <span className="truncate">{lockedCourse?.name || 'Mata Kuliah PJ'}</span>
                  <Lock className="w-4 h-4 text-[#14532D] shrink-0" aria-hidden="true" />
                </div>
                <p className="text-[11px] text-[#4A524D] mt-1">
                  Mata kuliah terkunci sesuai hak akses akun PJ Anda.
                </p>
              </div>
            ) : courses.length === 0 ? (
              <div className="p-3.5 rounded-xl bg-[#FEF3C7] border border-[#D97706]/50 flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2 text-xs text-[#92400E] font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Belum ada mata kuliah. Tambahkan mata kuliah terlebih dahulu.</span>
                </div>
                {canManageCourses && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenCoursesModal();
                    }}
                    className="btn-press inline-flex items-center gap-1 min-h-[40px] px-3 py-1.5 rounded-lg bg-[#165B3A] text-white text-xs font-semibold shrink-0 hover:bg-[#124B30]"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Tambah MK</span>
                  </button>
                )}
              </div>
            ) : (
              <select
                id="task-course"
                required
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-[#868E88] bg-white text-sm text-[#141816] focus:border-[#165B3A]"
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
            <label htmlFor="task-title" className="block text-xs font-semibold text-[#141816] mb-1.5">
              Judul Tugas <span className="text-[#991B1B]">*</span>
            </label>
            <input
              id="task-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Laporan Praktikum Modul 3"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-[#868E88] text-sm text-[#141816] placeholder-[#59635D] focus:border-[#165B3A]"
            />
          </div>

          {/* Week & Deadline Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="task-week" className="block text-xs font-semibold text-[#141816] mb-1.5">
                Minggu Keberapa <span className="text-[#991B1B]">*</span>
              </label>
              <select
                id="task-week"
                required
                value={week}
                onChange={(e) => setWeek(Number(e.target.value))}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-[#868E88] bg-white text-sm text-[#141816] focus:border-[#165B3A]"
              >
                {Array.from({ length: 16 }, (_, i) => i + 1).map((w) => (
                  <option key={w} value={w}>
                    Minggu {w}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="task-deadline" className="block text-xs font-semibold text-[#141816] mb-1.5">
                Deadline (WIB / Asia/Jakarta) <span className="text-[#991B1B]">*</span>
              </label>
              <input
                id="task-deadline"
                type="datetime-local"
                required
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-[#868E88] text-sm text-[#141816] focus:border-[#165B3A]"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <div className="flex items-center justify-between gap-2 flex-wrap mb-1.5">
              <label htmlFor="task-description" className="block text-xs font-semibold text-[#141816]">
                Deskripsi / Instruksi Tugas (Opsional)
              </label>
              <span className="text-xs text-[#59635D]">
                Link (https://...) akan otomatis bisa diklik
              </span>
            </div>
            <textarea
              id="task-description"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detail pengerjaan, format file, atau tautan pengumpulan (Google Classroom/Drive)..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#868E88] text-sm text-[#141816] placeholder-[#59635D] focus:border-[#165B3A]"
            />
          </div>

          {/* Image Upload Drag & Drop + Keyboard Accessible Button */}
          <div>
            <span id="task-upload-label" className="block text-xs font-semibold text-[#141816] mb-1.5">
              Lampiran Foto / Gambar (Opsional)
            </span>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              aria-labelledby="task-upload-label"
              onChange={(e) => {
                handleSelectFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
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
              className={`w-full border-2 border-dashed rounded-xl p-5 text-center transition-colors ${
                isDragging
                  ? 'border-[#165B3A] bg-[#E6F4EC]'
                  : 'border-[#868E88] hover:border-[#165B3A] bg-[#FAFAF7]'
              }`}
            >
              <UploadCloud className="w-7 h-7 text-[#14532D] mx-auto mb-2" aria-hidden="true" />
              <span className="block text-sm font-medium text-[#141816]">
                Klik atau seret foto ke sini untuk mengunggah
              </span>
              <span className="block text-xs text-[#4A524D] mt-0.5">
                Mendukung JPG, PNG, WEBP (maks. 5 MB per file, bisa beberapa foto)
              </span>
            </button>

            {(existingUrls.length > 0 || pendingFiles.length > 0) && (
              <div className="mt-3 grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                {existingUrls.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="relative h-20 rounded-lg overflow-hidden border border-[#DCDCD4] bg-[#F6F6F2]"
                  >
                    <img
                      src={url}
                      alt={`Lampiran ${idx + 1}`}
                      width={120}
                      height={80}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeExistingUrl(url)}
                      className="absolute top-1 right-1 inline-flex items-center justify-center min-h-[28px] min-w-[28px] p-1 rounded-md bg-[#B91C1C] text-white hover:bg-[#991B1B] shadow"
                      aria-label={`Hapus lampiran ${idx + 1}`}
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}

                {pendingFiles.map((item) => (
                  <div
                    key={item.id}
                    className="relative h-20 rounded-lg overflow-hidden border-2 border-[#165B3A] bg-[#F6F6F2]"
                  >
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      width={120}
                      height={80}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removePendingFile(item.id)}
                      className="absolute top-1 right-1 inline-flex items-center justify-center min-h-[28px] min-w-[28px] p-1 rounded-md bg-[#B91C1C] text-white hover:bg-[#991B1B] shadow"
                      aria-label={`Batalkan unggahan ${item.file.name}`}
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="pt-3 border-t border-[#DCDCD4] flex items-center justify-between gap-2.5 flex-wrap">
            <div>
              {!initialTask && hasDraftInput && (
                <button
                  type="button"
                  onClick={handleResetForm}
                  className="btn-press inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-lg border border-[#868E88] bg-white text-xs font-semibold text-[#4A524D] hover:text-[#991B1B] hover:border-[#B91C1C]"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset Form</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="btn-press min-h-[44px] px-4 py-2 rounded-lg border border-[#868E88] bg-white text-sm font-medium text-[#141816] hover:bg-[#EDEDEA]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting || courses.length === 0}
                className="btn-press inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-full bg-[#165B3A] hover:bg-[#124B30] disabled:opacity-60 text-white text-sm font-semibold"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{initialTask ? 'Simpan Perubahan' : 'Simpan Tugas'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
