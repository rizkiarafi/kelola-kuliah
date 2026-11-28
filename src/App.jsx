import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Loader2, Plus, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { api, clearStoredAuth, getStoredAuth, saveStoredAuth } from './utils/api';
import Sidebar from './components/Sidebar';
import TopBar from './components/TopBar';
import KpiCards from './components/KpiCards';
import TaskCard from './components/TaskCard';
import LightboxModal from './components/LightboxModal';
import LoginModal from './components/LoginModal';
import CourseModal from './components/CourseModal';
import TaskModal from './components/TaskModal';
import Toast from './components/Toast';

export default function App() {
  const [courses, setCourses] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState('active');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedWeek, setSelectedWeek] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [auth, setAuth] = useState(() => getStoredAuth());
  const [loginModalOpen, setLoginModalOpen] = useState(
    () => typeof window !== 'undefined' && window.location.pathname === '/login'
  );
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [confirmDeleteTask, setConfirmDeleteTask] = useState(null);
  const [deletingTask, setDeletingTask] = useState(false);

  const [lightboxState, setLightboxState] = useState({ images: [], index: 0 });
  const [toasts, setToasts] = useState([]);

  const notify = useCallback((message, type = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const fetchAllData = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const [courseList, taskList] = await Promise.all([api.getCourses(), api.getTasks()]);
        setCourses(Array.isArray(courseList) ? courseList : []);
        setTasks(Array.isArray(taskList) ? taskList : []);
      } catch (err) {
        if (!silent) {
          notify(err.message || 'Gagal memuat data tugas', 'error');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [notify]
  );

  // Verify existing token on startup
  useEffect(() => {
    if (auth?.token) {
      api.verifyAuth().catch(() => {
        clearStoredAuth();
        setAuth(null);
      });
    }
  }, [auth?.token]);

  // Initial fetch
  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  // 1-second WIB clock & live countdown tick (paused while modals are open so inputs never re-render)
  useEffect(() => {
    if (taskModalOpen || courseModalOpen || loginModalOpen) return undefined;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [taskModalOpen, courseModalOpen, loginModalOpen]);

  // 30-second background sync for real-time auto-expiry consistency with server
  useEffect(() => {
    if (taskModalOpen || courseModalOpen || loginModalOpen) return undefined;
    const refreshTimer = setInterval(() => {
      fetchAllData({ silent: true });
    }, 30000);
    return () => clearInterval(refreshTimer);
  }, [fetchAllData, taskModalOpen, courseModalOpen, loginModalOpen]);

  function handleLoginSuccess(token, username) {
    saveStoredAuth(token, username);
    setAuth({ token, username });
    setLoginModalOpen(false);
    if (window.location.pathname === '/login') {
      window.history.replaceState({}, '', '/');
    }
    notify(`Selamat datang, ${username}`);
  }

  function handleLogout() {
    clearStoredAuth();
    setAuth(null);
    notify('Berhasil logout dari mode Admin');
  }

  async function handleConfirmDeleteTask() {
    if (!confirmDeleteTask) return;
    const deletedId = confirmDeleteTask.id;
    setDeletingTask(true);
    try {
      await api.deleteTask(deletedId);
      setTasks((prev) => prev.filter((t) => t.id !== deletedId));
      setConfirmDeleteTask(null);
      notify('Tugas berhasil dihapus dari database');
      await fetchAllData({ silent: true });
    } catch (err) {
      notify(err.message || 'Gagal menghapus tugas', 'error');
    } finally {
      setDeletingTask(false);
    }
  }

  const isAdmin = Boolean(auth?.token);

  // Split tasks in real time based on nowMs (auto-transitions to Expired without refresh)
  const { activeTasks, expiredTasks, urgentCount, nearestTask } = useMemo(() => {
    const active = [];
    const expired = [];
    let urgent = 0;

    for (const task of tasks) {
      const deadlineMs = new Date(task.deadline).getTime();
      const diffSec = Math.floor((deadlineMs - nowMs) / 1000);
      if (diffSec >= 0) {
        active.push(task);
        if (diffSec < 86400) urgent += 1;
      } else {
        expired.push(task);
      }
    }

    active.sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime());
    expired.sort((a, b) => new Date(b.deadline).getTime() - new Date(a.deadline).getTime());

    return {
      activeTasks: active,
      expiredTasks: expired,
      urgentCount: urgent,
      nearestTask: active[0] || null,
    };
  }, [tasks, nowMs]);

  const filteredTasks = useMemo(() => {
    const base = activeTab === 'active' ? activeTasks : expiredTasks;
    const q = searchQuery.trim().toLowerCase();

    return base.filter((task) => {
      if (selectedCourseId && String(task.course_id) !== selectedCourseId) {
        return false;
      }
      if (selectedWeek && String(task.week) !== selectedWeek) {
        return false;
      }
      if (q) {
        const hay = `${task.title} ${task.description || ''} ${task.course_name || ''} ${
          task.course_code || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeTab, activeTasks, expiredTasks, selectedCourseId, selectedWeek, searchQuery]);

  const hasActiveFilters = Boolean(selectedCourseId || selectedWeek || searchQuery.trim());

  function resetFilters() {
    setSelectedCourseId('');
    setSelectedWeek('');
    setSearchQuery('');
  }

  return (
    <div className="min-h-screen bg-[#F5F6F7] text-[#111827] flex">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        activeCount={activeTasks.length}
        expiredCount={expiredTasks.length}
        coursesCount={courses.length}
        isAdmin={isAdmin}
        onOpenCoursesModal={() => setCourseModalOpen(true)}
        onOpenTaskModal={() => {
          setEditingTask(null);
          setTaskModalOpen(true);
        }}
        onOpenLogin={() => setLoginModalOpen(true)}
        onLogout={handleLogout}
        nowMs={nowMs}
        nearestTask={nearestTask}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 lg:pl-[240px] flex flex-col min-w-0 w-full">
        <TopBar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          isAdmin={isAdmin}
          adminUsername={auth?.username || 'admin'}
          onOpenLogin={() => setLoginModalOpen(true)}
          onLogout={handleLogout}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 p-4 md:p-6 lg:p-8 w-full space-y-6">
          {/* Page Header */}
          <div className="animate-fade-in-up flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-[28px] font-bold tracking-tight text-[#111827] leading-tight">
                Dashboard Tugas 1IA06
              </h1>
              <p className="text-sm text-[#6B7280] mt-1">
                Pantau jadwal &amp; deadline tugas kuliah secara real-time dalam zona waktu WIB (Asia/Jakarta).
              </p>
            </div>

            {isAdmin && (
              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setEditingTask(null);
                    setTaskModalOpen(true);
                  }}
                  className="btn-press inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#165B3A] hover:bg-[#124B30] text-white text-sm font-semibold shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Tugas</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCourseModalOpen(true)}
                  className="btn-press inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white border border-[#EAECF0] hover:border-[#D0D5DD] text-[#111827] text-sm font-semibold"
                >
                  <BookOpen className="w-4 h-4 text-[#165B3A]" />
                  <span>Kelola Mata Kuliah</span>
                </button>
              </div>
            )}
          </div>

          {/* 4-Column Bento KPI Cards */}
          <KpiCards
            activeCount={activeTasks.length}
            urgentCount={urgentCount}
            coursesCount={courses.length}
            expiredCount={expiredTasks.length}
            activeTasks={activeTasks}
            expiredTasks={expiredTasks}
            courses={courses}
            nowMs={nowMs}
            onSelectTab={setActiveTab}
            onOpenCoursesModal={() => setCourseModalOpen(true)}
          />

          {/* Filter & Segmented Tab Bar */}
          <section className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Segmented Pill Tabs */}
            <div className="inline-flex items-center bg-white p-1 rounded-full border border-[#EAECF0] self-start">
              <button
                type="button"
                onClick={() => setActiveTab('active')}
                className={`btn-press inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-semibold ${
                  activeTab === 'active'
                    ? 'bg-[#165B3A] text-white shadow-sm'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                <span>Tugas Aktif</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs ${
                    activeTab === 'active'
                      ? 'bg-white/20 text-white'
                      : 'bg-[#F3F4F6] text-[#4B5563]'
                  }`}
                >
                  {activeTasks.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('expired')}
                className={`btn-press inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-semibold ${
                  activeTab === 'expired'
                    ? 'bg-[#111827] text-white shadow-sm'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                <span>Expired</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs ${
                    activeTab === 'expired'
                      ? 'bg-white/20 text-white'
                      : 'bg-[#F3F4F6] text-[#4B5563]'
                  }`}
                >
                  {expiredTasks.length}
                </span>
              </button>
            </div>

            {/* Filter Dropdowns */}
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B7280] mr-0.5">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Filter:</span>
              </div>

              <select
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                className="h-9 px-3.5 rounded-full bg-white border border-[#EAECF0] text-xs font-medium text-[#111827] focus:outline-none focus:border-[#165B3A]"
                aria-label="Filter berdasarkan mata kuliah"
              >
                <option value="">Semua Mata Kuliah</option>
                {courses.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value={selectedWeek}
                onChange={(e) => setSelectedWeek(e.target.value)}
                className="h-9 px-3.5 rounded-full bg-white border border-[#EAECF0] text-xs font-medium text-[#111827] focus:outline-none focus:border-[#165B3A]"
                aria-label="Filter berdasarkan minggu perkuliahan"
              >
                <option value="">Semua Minggu</option>
                {Array.from({ length: 16 }, (_, i) => i + 1).map((w) => (
                  <option key={w} value={String(w)}>
                    Minggu {w}
                  </option>
                ))}
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white border border-[#EAECF0] hover:border-[#165B3A] text-xs font-semibold text-[#165B3A] transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Filter</span>
                </button>
              )}
            </div>
          </section>

          {/* Task Grid / Loading / Empty State */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4 md:gap-5">
              {[1, 2, 3, 4].map((skeleton) => (
                <div
                  key={skeleton}
                  className="h-48 rounded-[20px] border border-[#EAECF0] bg-white p-5 space-y-3"
                >
                  <div className="flex gap-2">
                    <div className="h-6 w-36 rounded-full bg-gray-200/70 animate-pulse" />
                    <div className="h-6 w-20 rounded-full bg-gray-200/70 animate-pulse" />
                  </div>
                  <div className="h-5 w-3/4 rounded-lg bg-gray-200/70 animate-pulse" />
                  <div className="h-4 w-full rounded-lg bg-gray-200/70 animate-pulse" />
                  <div className="h-4 w-2/3 rounded-lg bg-gray-200/70 animate-pulse" />
                </div>
              ))}
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="animate-fade-in-up bg-white rounded-[22px] border border-[#EAECF0] p-10 text-center flex flex-col items-center justify-center">
              <div className="w-14 h-14 rounded-full bg-[#E8F5EE] text-[#165B3A] flex items-center justify-center mb-3">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              {hasActiveFilters ? (
                <>
                  <h3 className="text-base font-semibold text-[#111827]">
                    Tidak ada tugas yang cocok dengan filter
                  </h3>
                  <p className="text-sm text-[#6B7280] mt-1">
                    Coba ubah mata kuliah, minggu perkuliahan, atau kata kunci pencarian.
                  </p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#165B3A] text-white text-sm font-semibold hover:bg-[#124B30]"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Reset Filter</span>
                  </button>
                </>
              ) : (
                <>
                  <h3 className="text-base font-semibold text-[#111827]">
                    {activeTab === 'active'
                      ? 'Semua tugas sudah selesai atau belum ada tugas aktif!'
                      : 'Belum ada tugas yang melewati tenggat waktu.'}
                  </h3>
                  <p className="text-sm text-[#6B7280] mt-1">
                    {activeTab === 'active'
                      ? 'Nikmati waktumu atau cek tab Expired untuk melihat arsip tugas sebelumnya.'
                      : 'Tugas yang melewati deadline WIB akan muncul secara otomatis di sini.'}
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4 md:gap-5">
              {filteredTasks.map((task, idx) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  index={idx}
                  nowMs={nowMs}
                  isAdmin={isAdmin}
                  onEdit={(item) => {
                    setEditingTask(item);
                    setTaskModalOpen(true);
                  }}
                  onRequestDelete={(item) => setConfirmDeleteTask(item)}
                  onOpenLightbox={(images, index) => setLightboxState({ images, index })}
                />
              ))}
            </div>
          )}
        </main>
      </div>

      {/* Delete Task Confirmation Modal */}
      {confirmDeleteTask && (
        <div
          className="animate-overlay-fade fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setConfirmDeleteTask(null)}
        >
          <div
            className="animate-modal-pop w-full max-w-md bg-white rounded-3xl p-6 border border-[#EAECF0] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold text-[#111827]">Hapus Tugas?</h3>
            <p className="text-sm text-[#6B7280] mt-1.5">
              Tugas <span className="font-semibold text-[#111827]">&ldquo;{confirmDeleteTask.title}&rdquo;</span> beserta lampiran gambarnya akan dihapus permanen.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteTask(null)}
                className="btn-press px-4 py-2 rounded-full border border-[#EAECF0] text-sm font-medium text-[#374151] hover:bg-[#F9FAFB]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingTask}
                onClick={handleConfirmDeleteTask}
                className="btn-press inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-60 text-white text-sm font-semibold"
              >
                {deletingTask && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Ya, Hapus</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox */}
      <LightboxModal
        images={lightboxState.images}
        currentIndex={lightboxState.index}
        onChangeIndex={(index) => setLightboxState((prev) => ({ ...prev, index }))}
        onClose={() => setLightboxState({ images: [], index: 0 })}
      />

      {/* Admin Login Modal */}
      <LoginModal
        isOpen={loginModalOpen}
        onClose={() => {
          setLoginModalOpen(false);
          if (window.location.pathname === '/login') {
            window.history.replaceState({}, '', '/');
          }
        }}
        onLoginSuccess={handleLoginSuccess}
      />

      {/* Course Management Modal */}
      <CourseModal
        isOpen={courseModalOpen}
        onClose={() => setCourseModalOpen(false)}
        courses={courses}
        isAdmin={isAdmin}
        onCoursesChanged={() => fetchAllData({ silent: true })}
        onNotify={notify}
      />

      {/* Task Add/Edit Modal */}
      <TaskModal
        isOpen={taskModalOpen}
        onClose={() => {
          setTaskModalOpen(false);
          setEditingTask(null);
        }}
        initialTask={editingTask}
        courses={courses}
        onOpenCoursesModal={() => setCourseModalOpen(true)}
        onSaved={() => fetchAllData({ silent: true })}
        onNotify={notify}
      />

      <Toast toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
