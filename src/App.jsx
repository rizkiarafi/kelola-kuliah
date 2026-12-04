import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  UserCheck,
  X,
} from 'lucide-react';
import useDialogA11y from './hooks/useDialogA11y';
import { api, clearStoredAuth, getStoredAuth, saveStoredAuth } from './utils/api';
import Sidebar from './components/Sidebar';
import TopBar from './components/TopBar';
import KpiCards from './components/KpiCards';
import TaskCard from './components/TaskCard';
import MediaGallery from './components/MediaGallery';
import GdriveLinksPage from './components/GdriveLinksPage';
import SchedulePage from './components/SchedulePage';
import PjAccountsPage from './components/PjAccountsPage';
import LightboxModal from './components/LightboxModal';
import LoginModal from './components/LoginModal';
import CourseModal from './components/CourseModal';
import TaskModal from './components/TaskModal';
import TaskDetailModal from './components/TaskDetailModal';
import Toast from './components/Toast';

export default function App() {
  const [courses, setCourses] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');

  const [activeTab, setActiveTab] = useState('active');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedWeek, setSelectedWeek] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [auth, setAuth] = useState(() => getStoredAuth());
  const [loginModalOpen, setLoginModalOpen] = useState(
    () => typeof window !== 'undefined' && window.location.pathname === '/login'
  );
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [courseModalFocusId, setCourseModalFocusId] = useState(null);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [confirmDeleteTask, setConfirmDeleteTask] = useState(null);
  const [deletingTask, setDeletingTask] = useState(false);

  const [lightboxState, setLightboxState] = useState({ images: [], index: 0, title: '' });
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [pjAccounts, setPjAccounts] = useState([]);
  const [pjLoading, setPjLoading] = useState(false);
  const [pjError, setPjError] = useState('');
  const [scheduleData, setScheduleData] = useState(null);
  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [scheduleError, setScheduleError] = useState('');
  const [scheduleSyncing, setScheduleSyncing] = useState(false);
  const [toasts, setToasts] = useState([]);

  const isSuperadmin = auth?.role === 'superadmin';
  const isAdmin = auth?.role === 'admin' || isSuperadmin;
  const isPj = auth?.role === 'pj';
  const canManageTasks = isAdmin || isPj;
  const pjCourseId = isPj ? auth?.courseId ?? null : null;
  const pjCourseName = isPj ? auth?.courseName ?? null : null;

  const deleteDialogRef = useRef(null);
  const activeTabRef = useRef(null);
  const expiredTabRef = useRef(null);
  const searchInputRef = useRef(null);

  useDialogA11y({
    isOpen: Boolean(confirmDeleteTask),
    onClose: () => setConfirmDeleteTask(null),
    disabled: deletingTask,
    containerRef: deleteDialogRef,
  });

  const openCoursesModal = useCallback((focusCourseId = null) => {
    setCourseModalFocusId(focusCourseId ?? null);
    setCourseModalOpen(true);
  }, []);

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
      if (!silent) {
        setLoading(true);
        setFetchError('');
      }
      try {
        const [courseList, taskList] = await Promise.all([api.getCourses(), api.getTasks()]);
        setCourses(Array.isArray(courseList) ? courseList : []);
        setTasks(Array.isArray(taskList) ? taskList : []);
        setFetchError('');
      } catch (err) {
        const msg = err.message || 'Gagal memuat data tugas dari server.';
        if (!silent) {
          setFetchError(msg);
          notify(msg, 'error');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [notify]
  );

  const fetchPjAccounts = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setPjLoading(true);
      setPjError('');
    }
    try {
      const list = await api.getPjAccounts();
      setPjAccounts(Array.isArray(list) ? list : []);
      setPjError('');
    } catch (err) {
      const msg = err.message || 'Gagal memuat daftar akun PJ.';
      if (!silent) {
        setPjError(msg);
      }
    } finally {
      if (!silent) setPjLoading(false);
    }
  }, []);

  const fetchSchedule = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setScheduleLoading(true);
      setScheduleError('');
    }
    try {
      const data = await api.getSchedule('1IA06');
      setScheduleData(data || null);
      setScheduleError('');
    } catch (err) {
      const msg = err.message || 'Gagal memuat jadwal perkuliahan dari server.';
      if (!silent) {
        setScheduleError(msg);
      }
    } finally {
      if (!silent) setScheduleLoading(false);
    }
  }, []);

  const handleSyncSchedule = useCallback(
    async ({ force = true } = {}) => {
      setScheduleSyncing(true);
      try {
        const res = await api.syncSchedule({ force, classCode: '1IA06' });
        if (res?.schedule) {
          setScheduleData(res.schedule);
          setScheduleError('');
        } else {
          await fetchSchedule({ silent: true });
        }
        if (res?.skipped) {
          notify(res.reason || 'Jadwal masih dalam masa cache mingguan.', 'success');
        } else {
          notify(`Jadwal berhasil diperbarui (${res?.saved_count ?? 0} sesi).`, 'success');
        }
      } catch (err) {
        notify(err.message || 'Gagal menyinkronkan jadwal dari BAAK.', 'error');
        await fetchSchedule({ silent: true });
      } finally {
        setScheduleSyncing(false);
      }
    },
    [fetchSchedule, notify]
  );

  // Verify existing token on startup and sync authoritative role metadata
  useEffect(() => {
    const token = auth?.token;
    if (!token) return;
    api
      .verifyAuth()
      .then((res) => {
        const verifiedAuth = {
          token,
          username: res.username || auth.username || 'admin',
          role: res.role || 'admin',
          pjId: res.pj_id ?? null,
          courseId: res.course_id ?? null,
          courseName: res.course_name ?? null,
          fullName: res.full_name ?? null,
        };
        saveStoredAuth(verifiedAuth);
        setAuth(verifiedAuth);
      })
      .catch(() => {
        clearStoredAuth();
        setAuth(null);
        setPjAccounts([]);
        setActiveTab((prev) => (prev === 'pj' ? 'active' : prev));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth?.token]);

  // Load PJ accounts when signed in as Admin; protect Admin-only page state
  useEffect(() => {
    if (isAdmin) {
      fetchPjAccounts();
    } else {
      setPjAccounts([]);
      setPjError('');
      setActiveTab((prev) => (prev === 'pj' ? 'active' : prev));
    }
  }, [isAdmin, fetchPjAccounts]);

  // Initial fetch
  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  // Sync schedule data on mount and whenever superadmin auth changes
  useEffect(() => {
    fetchSchedule({ silent: scheduleData !== null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth?.token, auth?.role, fetchSchedule]);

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

  // Global keyboard shortcut (Ctrl/Cmd+F or '/') to focus the dashboard task search input
  useEffect(() => {
    if (
      activeTab === 'media' ||
      activeTab === 'pj' ||
      activeTab === 'schedule' ||
      activeTab === 'gdrive'
    ) {
      return undefined;
    }
    function handleSearchShortcut(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', handleSearchShortcut);
    return () => window.removeEventListener('keydown', handleSearchShortcut);
  }, [activeTab]);

  function handleLoginSuccess(authPayload, legacyUsername) {
    const authData =
      authPayload && typeof authPayload === 'object'
        ? authPayload
        : {
            token: authPayload,
            username: legacyUsername || 'admin',
            role: 'admin',
            pjId: null,
            courseId: null,
            courseName: null,
            fullName: 'Admin',
          };
    saveStoredAuth(authData);
    setAuth(authData);
    setLoginModalOpen(false);
    if (window.location.pathname === '/login') {
      window.history.replaceState({}, '', '/');
    }
    if (authData.role === 'pj') {
      notify(`Selamat datang, ${authData.username} (PJ ${authData.courseName || 'Mata Kuliah'})`);
    } else if (authData.role === 'superadmin') {
      notify(`Selamat datang, ${authData.username} (Superadmin)`);
    } else {
      notify(`Selamat datang, ${authData.username}`);
    }
  }

  function handleLogout() {
    clearStoredAuth();
    setAuth(null);
    setPjAccounts([]);
    setActiveTab((prev) => (prev === 'pj' ? 'active' : prev));
    notify('Berhasil logout');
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

  function handleTabKeyDown(e) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const nextTab = activeTab === 'active' ? 'expired' : 'active';
      setActiveTab(nextTab);
      if (nextTab === 'active') {
        activeTabRef.current?.focus();
      } else {
        expiredTabRef.current?.focus();
      }
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveTab('active');
      activeTabRef.current?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveTab('expired');
      expiredTabRef.current?.focus();
    }
  }

  // Split tasks in real time based on nowMs (auto-transitions to Expired without refresh)
  const { activeTasks, expiredTasks, urgentCount } = useMemo(() => {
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
    };
  }, [tasks, nowMs]);

  const mediaCount = useMemo(
    () => tasks.reduce((sum, t) => sum + (Array.isArray(t.image_urls) ? t.image_urls.length : 0), 0),
    [tasks]
  );

  const gdriveLinksCount = useMemo(
    () =>
      courses.reduce(
        (sum, c) => sum + (Array.isArray(c.gdrive_links) ? c.gdrive_links.length : 0),
        0
      ),
    [courses]
  );

  const nearestTask = activeTasks[0] || null;
  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) || null,
    [tasks, selectedTaskId]
  );

  const filteredTasks = useMemo(() => {
    const base = activeTab === 'expired' ? expiredTasks : activeTasks;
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
          task.submit_via_gdrive && task.gdrive_link ? `${task.gdrive_link.title} ${task.gdrive_link.url}` : ''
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
    <div className="min-h-screen app-canvas text-[#102118] flex">
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>

      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        activeCount={activeTasks.length}
        expiredCount={expiredTasks.length}
        scheduleCount={Array.isArray(scheduleData?.items) ? scheduleData.items.length : 0}
        mediaCount={mediaCount}
        gdriveLinksCount={gdriveLinksCount}
        coursesCount={courses.length}
        pjAccountsCount={pjAccounts.length}
        isAdmin={isAdmin}
        isSuperadmin={isSuperadmin}
        isPj={isPj}
        onOpenCoursesModal={() => openCoursesModal(isPj && !isAdmin ? pjCourseId : null)}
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
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
      />

      <div
        className={`flex-1 ${
          sidebarCollapsed ? 'lg:pl-[76px]' : 'lg:pl-[248px]'
        } flex flex-col min-w-0 w-full transition-[padding] duration-200`}
      >
        <TopBar
          isAdmin={isAdmin}
          isSuperadmin={isSuperadmin}
          isPj={isPj}
          username={auth?.username || 'admin'}
          pjCourseName={pjCourseName || ''}
          onOpenLogin={() => setLoginModalOpen(true)}
          onLogout={handleLogout}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main id="main-content" tabIndex={-1} className="flex-1 p-4 md:p-6 lg:p-8 w-full space-y-6">
          {activeTab === 'pj' && isAdmin ? (
            <PjAccountsPage
              courses={courses}
              pjAccounts={pjAccounts}
              loading={pjLoading}
              fetchError={pjError}
              onRetry={() => fetchPjAccounts()}
              onAccountsChanged={() => fetchPjAccounts({ silent: true })}
              onOpenCoursesModal={() => openCoursesModal(null)}
              onNotify={notify}
            />
          ) : activeTab === 'schedule' ? (
            <SchedulePage
              schedule={scheduleData}
              loading={scheduleLoading}
              fetchError={scheduleError}
              syncing={scheduleSyncing}
              nowMs={nowMs}
              isSuperadmin={isSuperadmin}
              onRetry={() => fetchSchedule()}
              onSyncSchedule={handleSyncSchedule}
            />
          ) : activeTab === 'gdrive' ? (
            <GdriveLinksPage
              courses={courses}
              loading={loading}
              fetchError={fetchError}
              isAdmin={isAdmin}
              isPj={isPj}
              pjCourseId={pjCourseId}
              onRetry={() => fetchAllData()}
              onManageCourseLinks={(focusCourseId) => openCoursesModal(focusCourseId)}
              onNotify={notify}
            />
          ) : activeTab === 'media' ? (
            <MediaGallery
              tasks={tasks}
              courses={courses}
              loading={loading}
              fetchError={fetchError}
              nowMs={nowMs}
              isAdmin={isAdmin}
              canAddTask={canManageTasks}
              onRetry={() => fetchAllData()}
              onOpenTaskModal={() => {
                setEditingTask(null);
                setTaskModalOpen(true);
              }}
              onBackToDashboard={() => setActiveTab('active')}
              onOpenLightbox={(images, index, title = '') => setLightboxState({ images, index, title })}
            />
          ) : (
            <>
              {/* Page Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="page-title-fluid font-bold tracking-tight text-[#102118]">
                    Dashboard
                  </h1>
                  <p className="text-sm text-[#3F5047] mt-1">
                    Pantau jadwal dan deadline tugas kuliah secara real-time dalam zona waktu WIB (Asia/Jakarta).
                  </p>
                </div>

                {canManageTasks && (
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTask(null);
                        setTaskModalOpen(true);
                      }}
                      className="btn-press inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-[#165B3A] hover:bg-[#124B30] text-white text-sm font-semibold"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>Tambah Tugas</span>
                    </button>
                    {isAdmin ? (
                      <button
                        type="button"
                        onClick={() => openCoursesModal(null)}
                        className="btn-press inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-white border border-[#73867B] hover:border-[#102118] text-[#102118] text-sm font-semibold"
                      >
                        <BookOpen className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
                        <span>Kelola Mata Kuliah</span>
                      </button>
                    ) : (
                      isPj && (
                        <button
                          type="button"
                          onClick={() => openCoursesModal(pjCourseId)}
                          className="btn-press inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-white border border-[#73867B] hover:border-[#102118] text-[#102118] text-sm font-semibold"
                        >
                          <Link2 className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
                          <span>Kelola Link GDrive</span>
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>

              {isPj && (
                <div className="rounded-xl bg-[#FEF3C7]/80 border border-[#D97706]/30 px-4 py-3 text-xs font-medium text-[#92400E] flex items-center gap-2">
                  <UserCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    Akun PJ: <strong className="font-semibold">{pjCourseName || 'Mata Kuliah'}</strong> - Anda dapat menambahkan dan mengelola tugas serta link Google Drive khusus mata kuliah ini.
                  </span>
                </div>
              )}

              {/* Asymmetric Deadline Focus Strip */}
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
                onOpenCoursesModal={() => openCoursesModal(isPj && !isAdmin ? pjCourseId : null)}
              />

              {/* Filter, ARIA Tab Bar & Search Bar */}
              <section aria-label="Filter, tab, dan pencarian tugas" className="space-y-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  {/* Segmented Tabs with full ARIA tablist semantics */}
                  <div
                    role="tablist"
                    aria-label="Filter status tugas"
                    className="inline-flex items-center bg-white p-1 rounded-xl border border-[#D4DFD8] self-start gap-1"
                  >
                    <button
                      ref={activeTabRef}
                      id="tab-active"
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'active'}
                      aria-controls="task-list-panel"
                      tabIndex={activeTab === 'active' ? 0 : -1}
                      onClick={() => setActiveTab('active')}
                      onKeyDown={handleTabKeyDown}
                      className={`btn-press inline-flex items-center gap-2 min-h-[40px] px-3.5 py-1.5 rounded-lg text-sm font-semibold ${
                        activeTab === 'active'
                          ? 'bg-[#165B3A] text-white'
                          : 'text-[#3F5047] hover:text-[#102118] hover:bg-[#EBF5EF]'
                      }`}
                    >
                      <span>Tugas Aktif</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-mono tabular-nums ${
                          activeTab === 'active'
                            ? 'bg-white/20 text-white'
                            : 'bg-[#EEF3F0] text-[#102118]'
                        }`}
                      >
                        {activeTasks.length}
                      </span>
                    </button>

                    <button
                      ref={expiredTabRef}
                      id="tab-expired"
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'expired'}
                      aria-controls="task-list-panel"
                      tabIndex={activeTab === 'expired' ? 0 : -1}
                      onClick={() => setActiveTab('expired')}
                      onKeyDown={handleTabKeyDown}
                      className={`btn-press inline-flex items-center gap-2 min-h-[40px] px-3.5 py-1.5 rounded-lg text-sm font-semibold ${
                        activeTab === 'expired'
                          ? 'bg-[#102118] text-white'
                          : 'text-[#3F5047] hover:text-[#102118] hover:bg-[#EBF5EF]'
                      }`}
                    >
                      <span>Expired</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-mono tabular-nums ${
                          activeTab === 'expired'
                            ? 'bg-white/20 text-white'
                            : 'bg-[#EEF3F0] text-[#102118]'
                        }`}
                      >
                        {expiredTasks.length}
                      </span>
                    </button>
                  </div>

                  {/* Filter Dropdowns */}
                  <div className="w-full sm:w-auto flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2.5">
                    <div className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[#3F5047] mr-0.5">
                      <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Filter:</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:items-center sm:gap-2.5">
                      <div className="relative min-w-0">
                        <label htmlFor="filter-course" className="sr-only">
                          Filter berdasarkan mata kuliah
                        </label>
                        <select
                          id="filter-course"
                          value={selectedCourseId}
                          onChange={(e) => setSelectedCourseId(e.target.value)}
                          className="w-full min-w-0 truncate appearance-none min-h-[44px] py-2.5 pl-3 pr-8 sm:pl-3.5 sm:pr-9 rounded-lg bg-white border border-[#73867B] text-xs font-medium text-[#102118] leading-tight focus:border-[#165B3A]"
                        >
                          <option value="">Semua Mata Kuliah</option>
                          {courses.map((c) => (
                            <option key={c.id} value={String(c.id)}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        <ChevronDown
                          className="w-4 h-4 text-[#3F5047] absolute right-2.5 sm:right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                      </div>

                      <div className="relative min-w-0">
                        <label htmlFor="filter-week" className="sr-only">
                          Filter berdasarkan minggu perkuliahan
                        </label>
                        <select
                          id="filter-week"
                          value={selectedWeek}
                          onChange={(e) => setSelectedWeek(e.target.value)}
                          className="w-full min-w-0 truncate appearance-none min-h-[44px] py-2.5 pl-3 pr-8 sm:pl-3.5 sm:pr-9 rounded-lg bg-white border border-[#73867B] text-xs font-medium text-[#102118] leading-tight focus:border-[#165B3A]"
                        >
                          <option value="">Semua Minggu</option>
                          {Array.from({ length: 16 }, (_, i) => i + 1).map((w) => (
                            <option key={w} value={String(w)}>
                              Minggu {w}
                            </option>
                          ))}
                        </select>
                        <ChevronDown
                          className="w-4 h-4 text-[#3F5047] absolute right-2.5 sm:right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                      </div>
                    </div>

                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="self-start sm:self-auto btn-press inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg bg-white border border-[#73867B] hover:border-[#165B3A] text-xs font-semibold text-[#14532D] transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reset Filter</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Search Bar below sorting/filter controls */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <div className="relative flex-1 min-w-0">
                    <label htmlFor="task-search-input" className="sr-only">
                      Cari tugas kuliah
                    </label>
                    <Search
                      className="w-4 h-4 text-[#4E5E55] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="task-search-input"
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari judul tugas, deskripsi, atau mata kuliah..."
                      className="w-full h-11 min-h-[44px] pl-10 pr-12 rounded-lg bg-white border border-[#73867B] text-sm text-[#102118] placeholder-[#4E5E55] focus:border-[#165B3A] transition-colors"
                    />
                    {searchQuery ? (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg text-[#3F5047] hover:text-[#102118] hover:bg-[#EBF5EF]"
                        aria-label="Hapus pencarian"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    ) : (
                      <span
                        aria-hidden="true"
                        className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-[#EEF3F0] border border-[#D4DFD8] text-xs font-mono text-[#3F5047] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      >
                        /
                      </span>
                    )}
                  </div>

                  {hasActiveFilters && !loading && !fetchError && (
                    <p className="text-xs font-medium text-[#3F5047] shrink-0 tabular-nums">
                      Menampilkan {filteredTasks.length} tugas
                    </p>
                  )}
                </div>
              </section>

              {/* Task Tab Panel: Loading / Error / Empty / Grid */}
              <div
                id="task-list-panel"
                role="tabpanel"
                aria-labelledby={activeTab === 'active' ? 'tab-active' : 'tab-expired'}
              >
                {loading ? (
                  <div className="space-y-4">
                    <div
                      role="status"
                      aria-live="polite"
                      className="inline-flex items-center gap-2 text-sm font-medium text-[#3F5047]"
                    >
                      <Loader2 className="w-4 h-4 animate-spin text-[#165B3A]" aria-hidden="true" />
                      <span>Memuat jadwal tugas dan mata kuliah...</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4 md:gap-5">
                      {[1, 2, 3, 4].map((skeleton) => (
                        <div
                          key={skeleton}
                          className="h-44 rounded-2xl border border-[#D4DFD8] bg-white p-5 space-y-3"
                        >
                          <div className="flex gap-2">
                            <div className="h-6 w-36 rounded-md bg-[#E2ECE6]" />
                            <div className="h-6 w-20 rounded-md bg-[#E2ECE6]" />
                          </div>
                          <div className="h-5 w-3/4 rounded-md bg-[#E2ECE6]" />
                          <div className="h-4 w-full rounded-md bg-[#E2ECE6]" />
                          <div className="h-4 w-2/3 rounded-md bg-[#E2ECE6]" />
                        </div>
                      ))}
                    </div>
                  </div>
                ) : fetchError ? (
                  <div
                    role="alert"
                    className="animate-content-enter bg-[#FEF2F2] rounded-2xl border border-[#FECACA] p-8 text-center flex flex-col items-center justify-center"
                  >
                    <div className="w-12 h-12 rounded-xl bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center mb-3">
                      <AlertTriangle className="w-6 h-6" aria-hidden="true" />
                    </div>
                    <h2 className="text-base font-semibold text-[#991B1B]">
                      Gagal memuat daftar tugas
                    </h2>
                    <p className="text-sm text-[#7F1D1D] mt-1 max-w-md">{fetchError}</p>
                    <button
                      type="button"
                      onClick={() => fetchAllData()}
                      className="btn-press mt-4 inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-semibold"
                    >
                      <RefreshCw className="w-4 h-4" aria-hidden="true" />
                      <span>Coba Muat Ulang</span>
                    </button>
                  </div>
                ) : filteredTasks.length === 0 ? (
                  <div className="animate-content-enter bg-white rounded-2xl border border-[#D4DFD8] p-8 sm:p-10 text-center flex flex-col items-center justify-center">
                    <div className="w-12 h-12 rounded-xl bg-[#E6F4EC] text-[#14532D] flex items-center justify-center mb-3">
                      <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
                    </div>
                    {hasActiveFilters ? (
                      <>
                        <h2 className="text-base font-semibold text-[#102118]">
                          Tidak ada tugas yang cocok dengan filter
                        </h2>
                        <p className="text-sm text-[#3F5047] mt-1">
                          Ubah pilihan mata kuliah, minggu perkuliahan, atau kata kunci pencarian untuk melihat daftar tugas lain.
                        </p>
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="btn-press mt-4 inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-[#165B3A] text-white text-sm font-semibold hover:bg-[#124B30]"
                        >
                          <RotateCcw className="w-4 h-4" aria-hidden="true" />
                          <span>Reset Filter</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <h2 className="text-base font-semibold text-[#102118]">
                          {activeTab === 'active'
                            ? 'Belum ada tugas aktif saat ini.'
                            : 'Belum ada tugas yang melewati tenggat waktu.'}
                        </h2>
                        <p className="text-sm text-[#3F5047] mt-1 max-w-md">
                          {activeTab === 'active'
                            ? 'Semua tugas yang terjadwal sudah selesai, atau cek tab Expired untuk melihat arsip tugas sebelumnya.'
                            : 'Tugas yang melewati deadline WIB akan berpindah ke daftar ini secara otomatis.'}
                        </p>
                        {activeTab === 'active' && canManageTasks && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTask(null);
                              setTaskModalOpen(true);
                            }}
                            className="btn-press mt-4 inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-[#165B3A] text-white text-sm font-semibold hover:bg-[#124B30]"
                          >
                            <Plus className="w-4 h-4" aria-hidden="true" />
                            <span>Tambah Tugas</span>
                          </button>
                        )}
                        {activeTab === 'active' && !canManageTasks && expiredTasks.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('expired')}
                            className="btn-press mt-4 inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-white border border-[#73867B] text-[#102118] text-sm font-semibold hover:bg-[#EBF5EF]"
                          >
                            <span>Lihat Arsip Expired ({expiredTasks.length})</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4 md:gap-5">
                    {filteredTasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        nowMs={nowMs}
                        isAdmin={isAdmin}
                        canManage={isAdmin || (isPj && Number(task.course_id) === Number(pjCourseId))}
                        onEdit={(item) => {
                          setEditingTask(item);
                          setTaskModalOpen(true);
                        }}
                        onRequestDelete={(item) => setConfirmDeleteTask(item)}
                        onSelectTask={(item) => setSelectedTaskId(item.id)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </main>

        <footer className="px-4 md:px-6 lg:px-8 py-4 border-t border-[#D4DFD8] text-xs text-[#3F5047] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="font-semibold text-[#102118]">TugasKu 1IA06</span>
          <span>Seluruh tenggat waktu menggunakan zona waktu WIB (Asia/Jakarta).</span>
        </footer>
      </div>

      {/* Delete Task Confirmation Modal */}
      {confirmDeleteTask && (
        <div
          className="animate-overlay-fade fixed inset-0 z-50 bg-[#0B1F15]/60 flex items-center justify-center p-4"
          onClick={() => setConfirmDeleteTask(null)}
        >
          <div
            ref={deleteDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-task-modal-title"
            tabIndex={-1}
            className="animate-modal-pop w-full max-w-md bg-white rounded-2xl p-6 border border-[#D4DFD8] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="delete-task-modal-title" className="text-lg font-semibold text-[#102118]">
              Hapus Tugas?
            </h2>
            <p className="text-sm text-[#3F5047] mt-1.5">
              Tugas <span className="font-semibold text-[#102118]">&ldquo;{confirmDeleteTask.title}&rdquo;</span> beserta lampiran gambarnya akan dihapus permanen.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteTask(null)}
                disabled={deletingTask}
                className="btn-press min-h-[44px] px-4 py-2 rounded-lg border border-[#73867B] text-sm font-medium text-[#102118] hover:bg-[#EBF5EF]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingTask}
                onClick={handleConfirmDeleteTask}
                className="btn-press inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-60 text-white text-sm font-semibold"
              >
                {deletingTask && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>Ya, Hapus</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Task Detail Modal */}
      <TaskDetailModal
        task={selectedTask}
        nowMs={nowMs}
        canManage={
          selectedTask
            ? isAdmin || (isPj && Number(selectedTask.course_id) === Number(pjCourseId))
            : false
        }
        isLightboxOpen={lightboxState.images.length > 0}
        onClose={() => setSelectedTaskId(null)}
        onEdit={(item) => {
          setEditingTask(item);
          setTaskModalOpen(true);
        }}
        onRequestDelete={(item) => setConfirmDeleteTask(item)}
        onOpenLightbox={(images, index, title = '') =>
          setLightboxState({ images, index, title })
        }
      />

      {/* Lightbox */}
      <LightboxModal
        images={lightboxState.images}
        currentIndex={lightboxState.index}
        title={lightboxState.title}
        onChangeIndex={(index) => setLightboxState((prev) => ({ ...prev, index }))}
        onClose={() => setLightboxState({ images: [], index: 0, title: '' })}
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
        onClose={() => {
          setCourseModalOpen(false);
          setCourseModalFocusId(null);
        }}
        courses={courses}
        isAdmin={isAdmin}
        isPj={isPj}
        pjCourseId={pjCourseId}
        pjCourseName={pjCourseName || ''}
        initialExpandedCourseId={courseModalFocusId}
        onCoursesChanged={() => {
          fetchAllData({ silent: true });
          if (isAdmin) fetchPjAccounts({ silent: true });
        }}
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
        lockedCourseId={pjCourseId}
        canManageCourses={isAdmin}
        onOpenCoursesModal={() => openCoursesModal(null)}
        onOpenCourseGdriveModal={(focusId) => openCoursesModal(focusId)}
        onSaved={() => fetchAllData({ silent: true })}
        onNotify={notify}
      />

      <Toast toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
