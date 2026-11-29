import React, { useRef, useState } from 'react';
import { BookOpen, Check, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import useDialogA11y from '../hooks/useDialogA11y';
import { api } from '../utils/api';

export default function CourseModal({
  isOpen,
  onClose,
  courses,
  isAdmin,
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

  const isBusy = creating || Boolean(savingId) || Boolean(deletingId);
  useDialogA11y({ isOpen, onClose, disabled: isBusy, containerRef: dialogRef });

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
      onNotify('Mata kuliah dan tugas terkait dihapus');
      await onCoursesChanged();
    } catch (err) {
      onNotify(err.message || 'Gagal menghapus mata kuliah', 'error');
    } finally {
      setDeletingId(null);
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
        className="animate-modal-pop w-full max-w-2xl bg-white rounded-2xl p-6 pb-8 border border-[#DCDCD4] shadow-2xl max-h-[88dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[#DCDCD4]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#E6F4EC] text-[#14532D] flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="course-modal-title" className="text-lg font-semibold text-[#141816]">
                {isAdmin ? 'Kelola Mata Kuliah' : 'Daftar Mata Kuliah'}
              </h2>
              <p className="text-xs text-[#4A524D]">
                Total {courses.length} mata kuliah terdaftar
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="btn-press inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg text-[#4A524D] hover:bg-[#EDEDEA] hover:text-[#141816]"
            aria-label="Tutup modal mata kuliah"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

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
                className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-[#868E88] text-sm text-[#141816] placeholder-[#59635D] focus:border-[#165B3A]"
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
                Menghapus mata kuliah ini juga akan menghapus seluruh tugas dan lampiran fotonya.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDeleteCourse(null)}
                className="btn-press min-h-[40px] px-3.5 py-1.5 rounded-lg bg-white border border-[#868E88] text-xs font-semibold text-[#141816] hover:bg-[#EDEDEA]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingId === confirmDeleteCourse.id}
                onClick={() => handleDelete(confirmDeleteCourse.id)}
                className="btn-press inline-flex items-center gap-1 min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold"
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
        <div className="mt-4 overflow-y-auto flex-1 space-y-2 pr-1">
          {courses.length === 0 ? (
            <div className="py-10 text-center space-y-1">
              <p className="text-sm font-medium text-[#141816]">
                Belum ada mata kuliah yang ditambahkan.
              </p>
              <p className="text-xs text-[#59635D]">
                {isAdmin
                  ? 'Gunakan kolom di atas untuk menambahkan mata kuliah pertama.'
                  : 'Admin dapat menambahkan daftar mata kuliah setelah login.'}
              </p>
            </div>
          ) : (
            courses.map((course) => {
              const isEditing = editingId === course.id;
              return (
                <div
                  key={course.id}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-[#DCDCD4] bg-[#FAFAF7]"
                >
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
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#868E88] bg-white text-sm text-[#141816] focus:border-[#165B3A]"
                        />
                      </div>
                      <div className="sm:col-span-3 flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={savingId === course.id}
                          onClick={() => handleSaveEdit(course.id)}
                          className="btn-press inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg bg-[#165B3A] text-white hover:bg-[#124B30]"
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
                          className="btn-press inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg bg-white border border-[#868E88] text-[#4A524D] hover:text-[#141816]"
                          title="Batal"
                          aria-label="Batal mengubah mata kuliah"
                        >
                          <X className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-sm font-medium text-[#141816] truncate">
                          {course.name}
                        </span>
                      </div>

                      {isAdmin && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEdit(course)}
                            className="btn-press inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] rounded-lg text-[#4A524D] hover:text-[#14532D] hover:bg-[#E6F4EC]"
                            aria-label={`Edit ${course.name}`}
                          >
                            <Pencil className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCourse(course)}
                            className="btn-press inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] rounded-lg text-[#4A524D] hover:text-[#991B1B] hover:bg-[#FEE2E2]"
                            aria-label={`Hapus ${course.name}`}
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </>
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
