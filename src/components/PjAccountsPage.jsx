import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { api } from '../utils/api';

export default function PjAccountsPage({
  courses = [],
  pjAccounts = [],
  loading = false,
  fetchError = '',
  onRetry,
  onAccountsChanged,
  onOpenCoursesModal,
  onNotify,
}) {
  const [courseId, setCourseId] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [editingAccount, setEditingAccount] = useState(null);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const [createdCredentials, setCreatedCredentials] = useState(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterCourseId, setFilterCourseId] = useState('');

  useEffect(() => {
    if (!editingAccount && !courseId && courses.length > 0) {
      setCourseId(String(courses[0].id));
    }
  }, [courses, courseId, editingAccount]);

  const pjCountByCourse = useMemo(() => {
    const map = {};
    for (const acc of pjAccounts) {
      const key = String(acc.course_id);
      map[key] = (map[key] || 0) + 1;
    }
    return map;
  }, [pjAccounts]);

  const coveredCoursesCount = useMemo(() => {
    const covered = new Set(pjAccounts.map((acc) => String(acc.course_id)));
    return covered.size;
  }, [pjAccounts]);

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pjAccounts.filter((acc) => {
      if (filterCourseId && String(acc.course_id) !== filterCourseId) {
        return false;
      }
      if (q) {
        const hay = `${acc.username} ${acc.full_name || ''} ${acc.course_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [pjAccounts, searchQuery, filterCourseId]);

  function resetFormToCreate() {
    setEditingAccount(null);
    setCourseId(courses[0]?.id ? String(courses[0].id) : '');
    setFullName('');
    setUsername('');
    setPassword('');
    setShowPassword(false);
  }

  function startEdit(account) {
    setEditingAccount(account);
    setCourseId(String(account.course_id));
    setFullName(account.full_name || '');
    setUsername(account.username || '');
    setPassword('');
    setShowPassword(false);
    setConfirmDeleteAccount(null);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!courseId) {
      onNotify('Pilih mata kuliah terlebih dahulu', 'error');
      return;
    }
    const cleanUsername = username.trim().toLowerCase();
    if (!cleanUsername) {
      onNotify('Username PJ wajib diisi', 'error');
      return;
    }
    if (!editingAccount && password.length < 6) {
      onNotify('Password minimal 6 karakter', 'error');
      return;
    }
    if (editingAccount && password && password.length < 6) {
      onNotify('Password baru minimal 6 karakter', 'error');
      return;
    }

    setSubmitting(true);
    try {
      if (editingAccount) {
        const payload = {
          course_id: Number(courseId),
          username: cleanUsername,
          full_name: fullName.trim() || null,
          password: password || null,
        };
        await api.updatePjAccount(editingAccount.id, payload);
        onNotify('Akun PJ berhasil diperbarui');
        resetFormToCreate();
      } else {
        const created = await api.createPjAccount({
          course_id: Number(courseId),
          username: cleanUsername,
          full_name: fullName.trim() || null,
          password,
        });
        setCreatedCredentials({
          courseName: created.course_name,
          username: created.username,
          password,
          fullName: created.full_name,
        });
        setCopiedCreds(false);
        onNotify(`Akun PJ "${created.username}" berhasil dibuat`);
        setFullName('');
        setUsername('');
        setPassword('');
        setShowPassword(false);
      }
      await onAccountsChanged();
    } catch (err) {
      onNotify(err.message || 'Gagal menyimpan akun PJ', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(pjId) {
    setDeletingId(pjId);
    try {
      await api.deletePjAccount(pjId);
      setConfirmDeleteAccount(null);
      if (editingAccount?.id === pjId) {
        resetFormToCreate();
      }
      onNotify('Akun PJ berhasil dihapus');
      await onAccountsChanged();
    } catch (err) {
      onNotify(err.message || 'Gagal menghapus akun PJ', 'error');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleCopyCredentials() {
    if (!createdCredentials) return;
    const text = [
      `Akun PJ Mata Kuliah: ${createdCredentials.courseName}`,
      `Username: ${createdCredentials.username}`,
      `Password: ${createdCredentials.password}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCreds(true);
      onNotify('Info login PJ disalin ke clipboard');
    } catch {
      onNotify('Gagal menyalin otomatis, silakan salin manual', 'error');
    }
  }

  return (
    <div className="space-y-6 animate-content-enter">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-title-fluid font-bold tracking-tight text-[#102118]">
            Akun PJ Mata Kuliah
          </h1>
          <p className="text-sm text-[#3F5047] mt-1">
            Buat dan kelola akun Penanggung Jawab (PJ) per mata kuliah. Akun PJ hanya dapat menambah atau mengelola tugas untuk mata kuliahnya sendiri.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-[#D4DFD8] text-xs font-semibold text-[#102118]">
            <Users className="w-4 h-4 text-[#165B3A]" aria-hidden="true" />
            <span className="tabular-nums">{pjAccounts.length} Akun PJ</span>
          </div>
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-[#D4DFD8] text-xs font-semibold text-[#102118]">
            <BookOpen className="w-4 h-4 text-[#165B3A]" aria-hidden="true" />
            <span className="tabular-nums">
              {coveredCoursesCount} / {courses.length} MK Tercover
            </span>
          </div>
        </div>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Create / Edit PJ Form Card */}
        <section
          aria-labelledby="pj-form-heading"
          className="xl:col-span-5 bg-white rounded-2xl border border-[#D4DFD8] p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#E6EFEA]">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#E6F4EC] text-[#14532D] flex items-center justify-center shrink-0">
                <UserCog className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 id="pj-form-heading" className="text-base font-semibold text-[#102118]">
                  {editingAccount ? `Edit Akun: ${editingAccount.username}` : 'Buat Akun PJ Baru'}
                </h2>
                <p className="text-xs text-[#3F5047]">
                  {editingAccount
                    ? 'Perbarui mata kuliah, username, atau reset password akun PJ.'
                    : 'Tetapkan mata kuliah serta kredensial login untuk PJ.'}
                </p>
              </div>
            </div>

            {editingAccount && (
              <button
                type="button"
                onClick={resetFormToCreate}
                className="btn-press inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg text-[#3F5047] hover:bg-[#EBF5EF] hover:text-[#102118]"
                aria-label="Batalkan edit akun PJ"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Newly Created Credentials Callout */}
          {createdCredentials && !editingAccount && (
            <div
              role="status"
              className="animate-content-enter rounded-xl bg-[#E6F4EC] border border-[#165B3A]/25 p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#14532D]">
                  <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Kredensial PJ Siap Dibagikan</span>
                </div>
                <button
                  type="button"
                  onClick={() => setCreatedCredentials(null)}
                  className="inline-flex items-center justify-center min-h-[32px] min-w-[32px] rounded-md text-[#14532D] hover:bg-white/60"
                  aria-label="Tutup ringkasan kredensial"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="text-xs text-[#102118] space-y-1 font-mono bg-white/80 rounded-lg p-2.5 border border-[#D4DFD8]">
                <div>MK: {createdCredentials.courseName}</div>
                <div>Username: {createdCredentials.username}</div>
                <div>Password: {createdCredentials.password}</div>
              </div>
              <button
                type="button"
                onClick={handleCopyCredentials}
                className="btn-press inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg bg-[#165B3A] hover:bg-[#124B30] text-white text-xs font-semibold"
              >
                {copiedCreds ? (
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{copiedCreds ? 'Tersalin' : 'Salin Info Login'}</span>
              </button>
            </div>
          )}

          {courses.length === 0 ? (
            <div className="p-4 rounded-xl bg-[#FEF3C7] border border-[#D97706]/40 space-y-3">
              <div className="flex items-start gap-2 text-xs font-medium text-[#92400E]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Belum ada mata kuliah terdaftar. Tambahkan mata kuliah terlebih dahulu sebelum membuat akun PJ.
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenCoursesModal}
                className="btn-press inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-[#165B3A] hover:bg-[#124B30] text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Kelola Mata Kuliah</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="pj-course" className="block text-xs font-semibold text-[#102118] mb-1.5">
                  Mata Kuliah <span className="text-[#991B1B]">*</span>
                </label>
                <div className="relative">
                  <select
                    id="pj-course"
                    required
                    value={courseId}
                    onChange={(e) => setCourseId(e.target.value)}
                    className="w-full appearance-none min-h-[44px] pl-3.5 pr-9 py-2.5 rounded-lg border border-[#73867B] bg-white text-sm text-[#102118] focus:border-[#165B3A]"
                  >
                    <option value="" disabled>
                      Pilih Mata Kuliah
                    </option>
                    {courses.map((c) => {
                      const count = pjCountByCourse[String(c.id)] || 0;
                      return (
                        <option key={c.id} value={String(c.id)}>
                          {count > 0 ? `${c.name} (${count} PJ)` : c.name}
                        </option>
                      );
                    })}
                  </select>
                  <ChevronDown
                    className="w-4 h-4 text-[#3F5047] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="pj-fullname" className="block text-xs font-semibold text-[#102118] mb-1.5">
                  Nama PJ (Opsional)
                </label>
                <input
                  id="pj-fullname"
                  type="text"
                  maxLength={150}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Contoh: Rizki Arrafi"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-[#73867B] text-sm text-[#102118] placeholder-[#4E5E55] focus:border-[#165B3A]"
                />
              </div>

              <div>
                <label htmlFor="pj-username" className="block text-xs font-semibold text-[#102118] mb-1.5">
                  Username Login PJ <span className="text-[#991B1B]">*</span>
                </label>
                <input
                  id="pj-username"
                  type="text"
                  required
                  minLength={3}
                  maxLength={50}
                  autoComplete="off"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Contoh: pj.matdis"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-[#73867B] font-mono text-sm text-[#102118] placeholder-[#4E5E55] focus:border-[#165B3A]"
                />
                <p className="text-[11px] text-[#4E5E55] mt-1">
                  3-50 karakter: huruf, angka, titik, garis bawah, atau strip (otomatis huruf kecil).
                </p>
              </div>

              <div>
                <label htmlFor="pj-password" className="block text-xs font-semibold text-[#102118] mb-1.5">
                  {editingAccount ? 'Password Baru (Opsional)' : 'Password'}{' '}
                  {!editingAccount && <span className="text-[#991B1B]">*</span>}
                </label>
                <div className="relative">
                  <input
                    id="pj-password"
                    type={showPassword ? 'text' : 'password'}
                    required={!editingAccount}
                    minLength={editingAccount ? undefined : 6}
                    maxLength={128}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      editingAccount ? 'Kosongkan jika tidak ingin mengganti password' : 'Minimal 6 karakter'
                    }
                    className="w-full min-h-[44px] pl-3.5 pr-12 py-2.5 rounded-lg border border-[#73867B] text-sm text-[#102118] placeholder-[#4E5E55] focus:border-[#165B3A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg text-[#3F5047] hover:text-[#102118] hover:bg-[#EBF5EF]"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-[#F4F9F6] border border-[#D4DFD8] p-3 text-xs text-[#3F5047] flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#14532D] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Hak akses akun PJ dibatasi hanya untuk menambah, mengubah, dan menghapus tugas pada mata kuliah yang dipilih di atas.
                </span>
              </div>

              <div className="pt-1 flex items-center justify-end gap-2.5">
                {editingAccount && (
                  <button
                    type="button"
                    onClick={resetFormToCreate}
                    disabled={submitting}
                    className="btn-press min-h-[44px] px-4 py-2 rounded-lg border border-[#73867B] bg-white text-sm font-semibold text-[#102118] hover:bg-[#EBF5EF]"
                  >
                    Batal
                  </button>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-press flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-[#165B3A] hover:bg-[#124B30] disabled:opacity-60 text-white text-sm font-semibold"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Plus className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>{editingAccount ? 'Simpan Perubahan' : 'Buat Akun PJ'}</span>
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Right: Existing PJ Accounts List */}
        <section
          aria-labelledby="pj-list-heading"
          className="xl:col-span-7 bg-white rounded-2xl border border-[#D4DFD8] p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E6EFEA]">
            <div>
              <h2 id="pj-list-heading" className="text-base font-semibold text-[#102118]">
                Daftar Akun PJ Terdaftar
              </h2>
              <p className="text-xs text-[#3F5047] mt-0.5">
                Menampilkan {filteredAccounts.length} dari {pjAccounts.length} akun PJ.
              </p>
            </div>

            <div className="relative min-w-[200px]">
              <label htmlFor="pj-filter-course" className="sr-only">
                Filter akun PJ berdasarkan mata kuliah
              </label>
              <select
                id="pj-filter-course"
                value={filterCourseId}
                onChange={(e) => setFilterCourseId(e.target.value)}
                className="w-full appearance-none min-h-[44px] pl-3.5 pr-9 py-2 rounded-lg border border-[#73867B] bg-white text-xs font-medium text-[#102118] focus:border-[#165B3A]"
              >
                <option value="">Semua Mata Kuliah</option>
                {courses.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-4 h-4 text-[#3F5047] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="relative">
            <label htmlFor="pj-search-input" className="sr-only">
              Cari akun PJ berdasarkan username, nama, atau mata kuliah
            </label>
            <Search
              className="w-4 h-4 text-[#4E5E55] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="pj-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari username, nama PJ, atau mata kuliah..."
              className="w-full min-h-[44px] pl-10 pr-10 py-2 rounded-lg border border-[#73867B] bg-white text-sm text-[#102118] placeholder-[#4E5E55] focus:border-[#165B3A]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg text-[#3F5047] hover:text-[#102118] hover:bg-[#EBF5EF]"
                aria-label="Hapus pencarian akun PJ"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Delete Confirmation Banner */}
          {confirmDeleteAccount && (
            <div
              role="alert"
              className="animate-content-enter p-4 rounded-xl bg-[#FEE2E2] border border-[#FECACA] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="text-xs text-[#991B1B]">
                <p className="font-semibold">
                  Hapus akun PJ &ldquo;{confirmDeleteAccount.username}&rdquo;?
                </p>
                <p className="mt-0.5">
                  Token sesi akun PJ ini akan langsung dicabut dan tidak bisa login lagi untuk mata kuliah {confirmDeleteAccount.course_name}.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteAccount(null)}
                  disabled={deletingId === confirmDeleteAccount.id}
                  className="btn-press min-h-[40px] px-3.5 py-1.5 rounded-lg bg-white border border-[#73867B] text-xs font-semibold text-[#102118] hover:bg-[#EBF5EF]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deletingId === confirmDeleteAccount.id}
                  onClick={() => handleDelete(confirmDeleteAccount.id)}
                  className="btn-press inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold"
                >
                  {deletingId === confirmDeleteAccount.id && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  )}
                  <span>Ya, Hapus</span>
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="space-y-3 py-2">
              <div role="status" aria-live="polite" className="inline-flex items-center gap-2 text-xs font-medium text-[#3F5047]">
                <Loader2 className="w-4 h-4 animate-spin text-[#165B3A]" aria-hidden="true" />
                <span>Memuat daftar akun PJ...</span>
              </div>
              {[1, 2, 3].map((sk) => (
                <div key={sk} className="h-20 rounded-xl border border-[#D4DFD8] bg-[#F7FBF8] p-4 space-y-2">
                  <div className="h-4 w-40 rounded bg-[#E2ECE6]" />
                  <div className="h-3.5 w-64 rounded bg-[#E2ECE6]" />
                </div>
              ))}
            </div>
          ) : fetchError ? (
            <div
              role="alert"
              className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-6 text-center flex flex-col items-center justify-center"
            >
              <AlertTriangle className="w-6 h-6 text-[#991B1B] mb-2" aria-hidden="true" />
              <p className="text-sm font-semibold text-[#991B1B]">Gagal memuat daftar akun PJ</p>
              <p className="text-xs text-[#7F1D1D] mt-1">{fetchError}</p>
              <button
                type="button"
                onClick={onRetry}
                className="btn-press mt-3 inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Coba Muat Ulang</span>
              </button>
            </div>
          ) : filteredAccounts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D4DFD8] bg-[#F9FCFA] p-8 text-center space-y-1.5">
              <p className="text-sm font-semibold text-[#102118]">
                {pjAccounts.length === 0
                  ? 'Belum ada akun PJ mata kuliah'
                  : 'Tidak ada akun PJ yang sesuai pencarian'}
              </p>
              <p className="text-xs text-[#3F5047]">
                {pjAccounts.length === 0
                  ? 'Gunakan formulir di samping untuk membuat akun PJ pertama.'
                  : 'Ubah kata kunci atau filter mata kuliah untuk melihat akun lainnya.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredAccounts.map((acc) => {
                const isEditingThis = editingAccount?.id === acc.id;
                return (
                  <article
                    key={acc.id}
                    className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                      isEditingThis
                        ? 'border-[#165B3A] bg-[#F2F9F5]'
                        : 'border-[#D4DFD8] bg-[#FAFCFB] hover:border-[#73867B]'
                    }`}
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#E6F4EC] text-[#14532D] text-xs font-semibold">
                          {acc.course_name}
                        </span>
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#EEF3F0] text-[#102118] font-mono text-xs font-semibold">
                          @{acc.username}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-[#102118] truncate">
                        {acc.full_name || 'Penanggung Jawab Mata Kuliah'}
                      </p>
                      <p className="text-xs text-[#4E5E55]">
                        Hak akses: hanya dapat mengelola tugas pada {acc.course_name}.
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => startEdit(acc)}
                        className="btn-press inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg border border-transparent text-[#3F5047] hover:text-[#14532D] hover:bg-[#E6F4EC] hover:border-[#D4DFD8]"
                        title={`Edit akun PJ ${acc.username}`}
                        aria-label={`Edit akun PJ ${acc.username}`}
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAccount(acc)}
                        className="btn-press inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg border border-transparent text-[#3F5047] hover:text-[#991B1B] hover:bg-[#FEE2E2] hover:border-[#FECACA]"
                        title={`Hapus akun PJ ${acc.username}`}
                        aria-label={`Hapus akun PJ ${acc.username}`}
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
