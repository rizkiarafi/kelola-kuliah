import React, { useState } from 'react';
import { BookOpen, Check, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { api } from '../utils/api';

export default function CourseModal({
  isOpen,
  onClose,
  courses,
  isAdmin,
  onCoursesChanged,
  onNotify,
}) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editCode, setEditCode] = useState('');
  const [savingId, setSavingId] = useState(null);

  const [confirmDeleteCourse, setConfirmDeleteCourse] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  if (!isOpen) return null;

  async function handleAddCourse(e) {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      await api.createCourse({ name: name.trim(), code: code.trim() || null });
      setName('');
      setCode('');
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
    setEditCode(course.code || '');
  }

  async function handleSaveEdit(courseId) {
    if (!editName.trim()) return;
    setSavingId(courseId);
    try {
      await api.updateCourse(courseId, {
        name: editName.trim(),
        code: editCode.trim() || null,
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
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-3xl p-6 border border-[#EAECF0] shadow-2xl max-h-[88vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[#EAECF0]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#E8F5EE] text-[#165B3A] flex items-center justify-center">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-[#111827]">
                {isAdmin ? 'Kelola Mata Kuliah' : 'Daftar Mata Kuliah'}
              </h2>
              <p className="text-xs text-[#6B7280]">
                Total {courses.length} mata kuliah terdaftar
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] transition-colors"
            aria-label="Tutup modal mata kuliah"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Admin Quick Add Form */}
        {isAdmin && (
          <form onSubmit={handleAddCourse} className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama Mata Kuliah (wajib)"
              className="sm:col-span-6 px-3.5 py-2.5 rounded-xl border border-[#EAECF0] text-sm focus:outline-none focus:border-[#165B3A] focus:ring-2 focus:ring-[#165B3A]/15"
            />
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Kode MK (opsional)"
              className="sm:col-span-3 px-3.5 py-2.5 rounded-xl border border-[#EAECF0] text-sm focus:outline-none focus:border-[#165B3A] focus:ring-2 focus:ring-[#165B3A]/15"
            />
            <button
              type="submit"
              disabled={creating}
              className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#165B3A] hover:bg-[#124B30] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              <span>Tambah</span>
            </button>
          </form>
        )}

        {/* Delete Confirmation Banner */}
        {confirmDeleteCourse && (
          <div className="mt-4 p-4 rounded-2xl bg-[#FEE2E2] border border-[#FECACA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
                className="px-3 py-1.5 rounded-full bg-white border border-[#EAECF0] text-xs font-medium text-[#374151]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingId === confirmDeleteCourse.id}
                onClick={() => handleDelete(confirmDeleteCourse.id)}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold"
              >
                {deletingId === confirmDeleteCourse.id && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>Ya, Hapus</span>
              </button>
            </div>
          </div>
        )}

        {/* Course List */}
        <div className="mt-4 overflow-y-auto flex-1 space-y-2 pr-1">
          {courses.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#6B7280]">
              Belum ada mata kuliah yang ditambahkan.
            </div>
          ) : (
            courses.map((course) => {
              const isEditing = editingId === course.id;
              return (
                <div
                  key={course.id}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-[#EAECF0] bg-[#FAFAFA]"
                >
                  {isEditing ? (
                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="sm:col-span-7 px-3 py-1.5 rounded-xl border border-[#D0D5DD] bg-white text-sm focus:outline-none focus:border-[#165B3A]"
                      />
                      <input
                        type="text"
                        value={editCode}
                        onChange={(e) => setEditCode(e.target.value)}
                        placeholder="Kode MK"
                        className="sm:col-span-3 px-3 py-1.5 rounded-xl border border-[#D0D5DD] bg-white text-sm focus:outline-none focus:border-[#165B3A]"
                      />
                      <div className="sm:col-span-2 flex items-center justify-end gap-1">
                        <button
                          type="button"
                          disabled={savingId === course.id}
                          onClick={() => handleSaveEdit(course.id)}
                          className="p-2 rounded-full bg-[#165B3A] text-white hover:bg-[#124B30]"
                          title="Simpan"
                        >
                          {savingId === course.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Check className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="p-2 rounded-full bg-white border border-[#EAECF0] text-[#6B7280]"
                          title="Batal"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2.5 min-w-0">
                        {course.code && (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#E8F5EE] text-[#165B3A] text-xs font-semibold shrink-0">
                            {course.code}
                          </span>
                        )}
                        <span className="text-sm font-medium text-[#111827] truncate">
                          {course.name}
                        </span>
                      </div>

                      {isAdmin && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEdit(course)}
                            className="p-1.5 rounded-full text-[#6B7280] hover:text-[#165B3A] hover:bg-[#E8F5EE] transition-colors"
                            aria-label={`Edit ${course.name}`}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCourse(course)}
                            className="p-1.5 rounded-full text-[#6B7280] hover:text-[#B91C1C] hover:bg-[#FEE2E2] transition-colors"
                            aria-label={`Hapus ${course.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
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
