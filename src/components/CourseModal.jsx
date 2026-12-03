import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FolderOpen,
  Link2,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import useDialogA11y from '../hooks/useDialogA11y';
import { api } from '../utils/api';

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export default function CourseModal({
  isOpen,
  onClose,
  courses,
  isAdmin,
  isPj = false,
  pjCourseId = null,
  pjCourseName = '',
  initialExpandedCourseId = null,
  onCoursesChanged,
  onNotify,
}) {
  const dialogRef = useRef(null);
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [savingId, setSavingId] = useState(null);

  const [confirmDeleteCourse, setConfirmDeleteCourse] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const [expandedCourseId, setExpandedCourseId] = useState(null);
  const [newLinkTitle, setNewLinkTitle] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [addingLinkCourseId, setAddingLinkCourseId] = useState(null);

  const [editingLinkId, setEditingLinkId] = useState(null);
  const [editLinkTitle, setEditLinkTitle] = useState('');
  const [editLinkUrl, setEditLinkUrl] = useState('');
  const [savingLinkId, setSavingLinkId] = useState(null);
  const [deletingLinkId, setDeletingLinkId] = useState(null);

  const isBusy =
    creating ||
    Boolean(savingId) ||
    Boolean(deletingId) ||
    Boolean(addingLinkCourseId) ||
    Boolean(savingLinkId) ||
    Boolean(deletingLinkId);

  useDialogA11y({ isOpen, onClose, disabled: isBusy, containerRef: dialogRef });

  useEffect(() => {
    if (!isOpen) {
      setExpandedCourseId(null);
      setEditingId(null);
      setEditingLinkId(null);
      setConfirmDeleteCourse(null);
      setNewLinkTitle('');
      setNewLinkUrl('');
      return;
    }
    if (initialExpandedCourseId) {
      setExpandedCourseId(Number(initialExpandedCourseId));
    } else if (isPj && pjCourseId) {
      setExpandedCourseId(Number(pjCourseId));
    }
  }, [isOpen, initialExpandedCourseId, isPj, pjCourseId]);

  const orderedCourses = useMemo(() => {
    if (!isPj || !pjCourseId) return courses;
    return [...courses].sort((a, b) => {
      const aOwn = Number(a.id) === Number(pjCourseId) ? 0 : 1;
      const bOwn = Number(b.id) === Number(pjCourseId) ? 0 : 1;
      return aOwn - bOwn;
    });
  }, [courses, isPj, pjCourseId]);

  if (!isOpen) return null;

  async function handleAddCourse(e) {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      await api.createCourse({ name: name.trim(), code: null });
      setName('');
      onNotify('Mata kuliah berhasil ditambahkan');
      await onCoursesChanged();
    } catch (err) {
      onNotify(err.message || 'Gagal menambahkan mata kuliah', 'error');
    } finally {
      setCreating(false);
    }
  }

  function startEdit(course) {
    setEditingId(course.id);
    setEditName(course.name);
  }

  async function handleSaveEdit(courseId) {
    if (!editName.trim()) return;
    setSavingId(courseId);
    try {
      await api.updateCourse(courseId, {
        name: editName.trim(),
        code: null,
      });
      setEditingId(null);
      onNotify('Mata kuliah diperbarui');
      await onCoursesChanged();
    } catch (err) {
      onNotify(err.message || 'Gagal memperbarui mata kuliah', 'error');
    } finally {
      setSavingId(null);
    }
  }

  async function handleDelete(courseId) {
    setDeletingId(courseId);
    try {
      await api.deleteCourse(courseId);
      setConfirmDeleteCourse(null);
      if (Number(expandedCourseId) === Number(courseId)) {
        setExpandedCourseId(null);
      }
      onNotify('Mata kuliah dan tugas terkait dihapus');
      await onCoursesChanged();
    } catch (err) {
      onNotify(err.message || 'Gagal menghapus mata kuliah', 'error');
    } finally {
      setDeletingId(null);
    }
  }

  function toggleCourseLinks(courseId) {
    setEditingLinkId(null);
    setNewLinkTitle('');
    setNewLinkUrl('');
    setExpandedCourseId((prev) => (Number(prev) === Number(courseId) ? null : Number(courseId)));
  }

  async function handleAddGdriveLink(e, courseId) {
    e.preventDefault();
    const cleanTitle = newLinkTitle.trim();
    const cleanUrl = newLinkUrl.trim();
    if (!cleanTitle || !cleanUrl) {
      onNotify('Judul dan link Google Drive wajib diisi', 'error');
      return;
    }
    if (!isValidHttpUrl(cleanUrl)) {
      onNotify('Format link harus diawali http:// atau https://', 'error');
      return;
    }
    setAddingLinkCourseId(courseId);
    try {
      await api.createCourseGdriveLink(courseId, { title: cleanTitle, url: cleanUrl });
      setNewLinkTitle('');
      setNewLinkUrl('');
      onNotify('Link Google Drive berhasil ditambahkan');
      await onCoursesChanged();
    } catch (err) {
      onNotify(err.message || 'Gagal menambahkan link Google Drive', 'error');
    } finally {
      setAddingLinkCourseId(null);
    }
  }

  function startEditLink(link) {
    setEditingLinkId(link.id);
    setEditLinkTitle(link.title || '');
    setEditLinkUrl(link.url || '');
  }

  async function handleSaveEditLink(courseId, linkId) {
    const cleanTitle = editLinkTitle.trim();
    const cleanUrl = editLinkUrl.trim();
    if (!cleanTitle || !cleanUrl) {
      onNotify('Judul dan link Google Drive wajib diisi', 'error');
      return;
    }
    if (!isValidHttpUrl(cleanUrl)) {
      onNotify('Format link harus diawali http:// atau https://', 'error');
      return;
    }
    setSavingLinkId(linkId);
    try {
      await api.updateCourseGdriveLink(courseId, linkId, { title: cleanTitle, url: cleanUrl });
      setEditingLinkId(null);
      onNotify('Link Google Drive diperbarui');
      await onCoursesChanged();
    } catch (err) {
      onNotify(err.message || 'Gagal memperbarui link Google Drive', 'error');
    } finally {
      setSavingLinkId(null);
    }
  }

  async function handleDeleteLink(courseId, linkId) {
    setDeletingLinkId(linkId);
    try {
      await api.deleteCourseGdriveLink(courseId, linkId);
      if (editingLinkId === linkId) {
        setEditingLinkId(null);
      }
      onNotify('Link Google Drive dihapus');
      await onCoursesChanged();
    } catch (err) {
      onNotify(err.message || 'Gagal menghapus link Google Drive', 'error');
    } finally {
      setDeletingLinkId(null);
    }
  }

  return (
    <div
      className="animate-overlay-fade fixed inset-0 z-50 bg-[#0B1F15]/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="course-modal-title"
        tabIndex={-1}
        className="animate-modal-pop w-full max-w-2xl bg-white rounded-2xl p-5 sm:p-6 pb-7 border border-[#D4DFD8] shadow-2xl max-h-[88dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[#D4DFD8] gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#E6F4EC] text-[#14532D] flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="course-modal-title" className="text-lg font-semibold text-[#102118] truncate">
                {isAdmin ? 'Kelola Mata Kuliah' : isPj ? 'Mata Kuliah & Link GDrive' : 'Daftar Mata Kuliah'}
              </h2>
              <p className="text-xs text-[#3F5047]">
                Total {courses.length} mata kuliah terdaftar
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="btn-press inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg text-[#3F5047] hover:bg-[#EBF5EF] hover:text-[#102118] shrink-0"
            aria-label="Tutup modal mata kuliah"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* PJ Access Hint */}
        {isPj && !isAdmin && (
          <div className="mt-4 rounded-xl bg-[#FEF3C7]/80 border border-[#D97706]/35 px-3.5 py-2.5 text-xs text-[#92400E] flex items-start gap-2">
            <UserCheck className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Akun PJ: Anda dapat menambah, mengubah, dan menghapus link Google Drive khusus pada mata kuliah{' '}
              <strong className="font-semibold">{pjCourseName || 'yang ditugaskan'}</strong>.
            </span>
          </div>
        )}

        {/* Admin Quick Add Form */}
        {isAdmin && (
          <form onSubmit={handleAddCourse} className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-9">
              <label htmlFor="new-course-name" className="sr-only">
                Nama mata kuliah baru
              </label>
              <input
                id="new-course-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama mata kuliah (wajib)"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-[#73867B] text-sm text-[#102118] placeholder-[#4E5E55] focus:border-[#165B3A]"
              />
            </div>
            <button
              type="submit"
              disabled={creating}
              className="btn-press sm:col-span-3 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-[#165B3A] hover:bg-[#124B30] disabled:opacity-60 text-white text-sm font-semibold"
            >
              {creating ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="w-4 h-4" aria-hidden="true" />
              )}
              <span>Tambah</span>
            </button>
          </form>
        )}

        {/* Delete Confirmation Banner */}
        {confirmDeleteCourse && (
          <div
            role="alert"
            className="animate-content-enter mt-4 p-4 rounded-xl bg-[#FEE2E2] border border-[#FECACA] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="text-xs text-[#991B1B]">
              <p className="font-semibold">
                Hapus mata kuliah &ldquo;{confirmDeleteCourse.name}&rdquo;?
              </p>
              <p className="mt-0.5">
                Menghapus mata kuliah ini juga akan menghapus seluruh tugas, link Google Drive, dan lampiran fotonya.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDeleteCourse(null)}
                className="btn-press min-h-[44px] px-3.5 py-1.5 rounded-lg bg-white border border-[#73867B] text-xs font-semibold text-[#102118] hover:bg-[#EBF5EF]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingId === confirmDeleteCourse.id}
                onClick={() => handleDelete(confirmDeleteCourse.id)}
                className="btn-press inline-flex items-center gap-1 min-h-[44px] px-3.5 py-1.5 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold"
              >
                {deletingId === confirmDeleteCourse.id && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                )}
                <span>Ya, Hapus</span>
              </button>
            </div>
          </div>
        )}

        {/* Course List */}
        <div className="mt-4 overflow-y-auto flex-1 space-y-2.5 pr-1">
          {orderedCourses.length === 0 ? (
            <div className="py-10 text-center space-y-1">
              <p className="text-sm font-medium text-[#102118]">
                Belum ada mata kuliah yang ditambahkan.
              </p>
              <p className="text-xs text-[#4E5E55]">
                {isAdmin
                  ? 'Gunakan kolom di atas untuk menambahkan mata kuliah pertama.'
                  : 'Admin dapat menambahkan daftar mata kuliah setelah login.'}
              </p>
            </div>
          ) : (
            orderedCourses.map((course) => {
              const isEditing = editingId === course.id;
              const isExpanded = Number(expandedCourseId) === Number(course.id);
              const gdriveLinks = Array.isArray(course.gdrive_links) ? course.gdrive_links : [];
              const isPjOwnCourse = isPj && Number(course.id) === Number(pjCourseId);
              const canManageLinks = isAdmin || isPjOwnCourse;

              return (
                <div
                  key={course.id}
                  className={`rounded-xl border transition-colors ${
                    isExpanded
                      ? 'border-[#165B3A] bg-[#F7FBF8]'
                      : 'border-[#D4DFD8] bg-[#FAFCFB]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3.5">
                    {isEditing ? (
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <div className="sm:col-span-9">
                          <label htmlFor={`edit-course-${course.id}`} className="sr-only">
                            Ubah nama mata kuliah {course.name}
                          </label>
                          <input
                            id={`edit-course-${course.id}`}
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full min-h-[44px] px-3 py-1.5 rounded-lg border border-[#73867B] bg-white text-sm text-[#102118] focus:border-[#165B3A]"
                          />
                        </div>
                        <div className="sm:col-span-3 flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={savingId === course.id}
                            onClick={() => handleSaveEdit(course.id)}
                            className="btn-press inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg bg-[#165B3A] text-white hover:bg-[#124B30]"
                            title="Simpan"
                            aria-label={`Simpan perubahan ${course.name}`}
                          >
                            {savingId === course.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            ) : (
                              <Check className="w-4 h-4" aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="btn-press inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg bg-white border border-[#73867B] text-[#3F5047] hover:text-[#102118]"
                            title="Batal"
                            aria-label="Batal mengubah mata kuliah"
                          >
                            <X className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="min-w-0 flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-[#102118] break-words">
                            {course.name}
                          </span>
                          {isPjOwnCourse && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#FEF3C7] text-[#92400E] text-[11px] font-semibold">
                              MK Anda
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium tabular-nums ${
                              gdriveLinks.length > 0
                                ? 'bg-[#E6F4EC] text-[#14532D]'
                                : 'bg-[#EEF3F0] text-[#4E5E55]'
                            }`}
                          >
                            <FolderOpen className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>
                              {gdriveLinks.length > 0
                                ? `${gdriveLinks.length} Link GDrive`
                                : 'Belum ada link'}
                            </span>
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                          <button
                            type="button"
                            onClick={() => toggleCourseLinks(course.id)}
                            aria-expanded={isExpanded}
                            aria-controls={`course-gdrive-panel-${course.id}`}
                            className={`btn-press inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                              isExpanded
                                ? 'bg-[#165B3A] border-[#165B3A] text-white'
                                : 'bg-white border-[#D4DFD8] text-[#14532D] hover:bg-[#E6F4EC] hover:border-[#165B3A]/40'
                            }`}
                          >
                            <Link2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{canManageLinks ? 'Link GDrive' : 'Lihat Link'}</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            )}
                          </button>

                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => startEdit(course)}
                                className="btn-press inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] rounded-lg text-[#3F5047] hover:text-[#14532D] hover:bg-[#E6F4EC]"
                                aria-label={`Edit ${course.name}`}
                              >
                                <Pencil className="w-4 h-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCourse(course)}
                                className="btn-press inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] rounded-lg text-[#3F5047] hover:text-[#991B1B] hover:bg-[#FEE2E2]"
                                aria-label={`Hapus ${course.name}`}
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  {/* Expandable Google Drive Links Panel */}
                  {isExpanded && (
                    <div
                      id={`course-gdrive-panel-${course.id}`}
                      className="border-t border-[#D4DFD8] px-3.5 pb-3.5 pt-3 space-y-3 bg-white rounded-b-xl"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <p className="text-xs font-semibold text-[#102118]">
                          Daftar Link Google Drive ({gdriveLinks.length})
                        </p>
                        {!canManageLinks && (
                          <span className="text-[11px] text-[#4E5E55]">Hanya baca</span>
                        )}
                      </div>

                      {gdriveLinks.length === 0 ? (
                        <p className="text-xs text-[#4E5E55] bg-[#F4F9F6] border border-dashed border-[#D4DFD8] rounded-lg px-3 py-2.5">
                          Belum ada link Google Drive yang ditambahkan untuk mata kuliah ini.
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {gdriveLinks.map((link) => {
                            const isEditingThisLink = editingLinkId === link.id;
                            return (
                              <li
                                key={link.id}
                                className="rounded-lg border border-[#D4DFD8] bg-[#F9FCFA] p-2.5"
                              >
                                {isEditingThisLink ? (
                                  <div className="space-y-2">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      <div>
                                        <label
                                          htmlFor={`edit-link-title-${link.id}`}
                                          className="block text-[11px] font-semibold text-[#102118] mb-1"
                                        >
                                          Judul Link
                                        </label>
                                        <input
                                          id={`edit-link-title-${link.id}`}
                                          type="text"
                                          maxLength={150}
                                          value={editLinkTitle}
                                          onChange={(e) => setEditLinkTitle(e.target.value)}
                                          className="w-full min-h-[44px] px-3 py-1.5 rounded-lg border border-[#73867B] bg-white text-xs text-[#102118] focus:border-[#165B3A]"
                                        />
                                      </div>
                                      <div>
                                        <label
                                          htmlFor={`edit-link-url-${link.id}`}
                                          className="block text-[11px] font-semibold text-[#102118] mb-1"
                                        >
                                          Link Google Drive
                                        </label>
                                        <input
                                          id={`edit-link-url-${link.id}`}
                                          type="url"
                                          maxLength={2048}
                                          value={editLinkUrl}
                                          onChange={(e) => setEditLinkUrl(e.target.value)}
                                          className="w-full min-h-[44px] px-3 py-1.5 rounded-lg border border-[#73867B] bg-white text-xs text-[#102118] focus:border-[#165B3A]"
                                        />
                                      </div>
                                    </div>
                                    <div className="flex items-center justify-end gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setEditingLinkId(null)}
                                        disabled={savingLinkId === link.id}
                                        className="btn-press min-h-[40px] px-3 py-1.5 rounded-lg border border-[#73867B] bg-white text-xs font-semibold text-[#102118] hover:bg-[#EBF5EF]"
                                      >
                                        Batal
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleSaveEditLink(course.id, link.id)}
                                        disabled={savingLinkId === link.id}
                                        className="btn-press inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#165B3A] hover:bg-[#124B30] text-white text-xs font-semibold"
                                      >
                                        {savingLinkId === link.id ? (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                        ) : (
                                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                        )}
                                        <span>Simpan</span>
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0 flex-1 space-y-0.5">
                                      <p className="text-xs font-semibold text-[#102118] break-words">
                                        {link.title}
                                      </p>
                                      <a
                                        href={link.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-xs text-[#14532D] underline hover:text-[#0E3B26] break-all font-medium"
                                      >
                                        <span>{link.url}</span>
                                        <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                                      </a>
                                    </div>

                                    {canManageLinks && (
                                      <div className="flex items-center gap-1 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => startEditLink(link)}
                                          disabled={deletingLinkId === link.id}
                                          className="btn-press inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] rounded-lg text-[#3F5047] hover:text-[#14532D] hover:bg-[#E6F4EC]"
                                          aria-label={`Edit link ${link.title}`}
                                        >
                                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteLink(course.id, link.id)}
                                          disabled={deletingLinkId === link.id}
                                          className="btn-press inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] rounded-lg text-[#3F5047] hover:text-[#991B1B] hover:bg-[#FEE2E2]"
                                          aria-label={`Hapus link ${link.title}`}
                                        >
                                          {deletingLinkId === link.id ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                          ) : (
                                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                          )}
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}

                      {/* Add Google Drive Link Form (Admin / Superadmin / PJ of own course) */}
                      {canManageLinks && (
                        <form
                          onSubmit={(e) => handleAddGdriveLink(e, course.id)}
                          className="rounded-lg bg-[#F4F9F6] border border-[#D4DFD8] p-3 space-y-2.5"
                        >
                          <p className="text-xs font-semibold text-[#14532D]">
                            Tambah Link Google Drive Baru
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <label
                                htmlFor={`new-link-title-${course.id}`}
                                className="block text-[11px] font-semibold text-[#102118] mb-1"
                              >
                                Judul Link <span className="text-[#991B1B]">*</span>
                              </label>
                              <input
                                id={`new-link-title-${course.id}`}
                                type="text"
                                required
                                maxLength={150}
                                value={newLinkTitle}
                                onChange={(e) => setNewLinkTitle(e.target.value)}
                                placeholder="Contoh: Folder Pengumpulan Tugas"
                                className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-[#73867B] bg-white text-xs text-[#102118] placeholder-[#4E5E55] focus:border-[#165B3A]"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor={`new-link-url-${course.id}`}
                                className="block text-[11px] font-semibold text-[#102118] mb-1"
                              >
                                Link Google Drive <span className="text-[#991B1B]">*</span>
                              </label>
                              <input
                                id={`new-link-url-${course.id}`}
                                type="url"
                                required
                                maxLength={2048}
                                value={newLinkUrl}
                                onChange={(e) => setNewLinkUrl(e.target.value)}
                                placeholder="https://drive.google.com/drive/folders/..."
                                className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-[#73867B] bg-white text-xs text-[#102118] placeholder-[#4E5E55] focus:border-[#165B3A]"
                              />
                            </div>
                          </div>
                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={addingLinkCourseId === course.id}
                              className="btn-press inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-[#165B3A] hover:bg-[#124B30] disabled:opacity-60 text-white text-xs font-semibold"
                            >
                              {addingLinkCourseId === course.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              <span>Tambah Link</span>
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
