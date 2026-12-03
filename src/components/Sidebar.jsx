import React, { useRef } from 'react';
import {
  BookOpen,
  CalendarDays,
  CheckSquare,
  Clock,
  FolderOpen,
  History,
  Image as ImageIcon,
  LayoutDashboard,
  Link2,
  LogIn,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  ShieldCheck,
  UserCog,
  X,
} from 'lucide-react';
import useDialogA11y from '../hooks/useDialogA11y';
import { formatWibClock, formatWibFullDate, getCountdownInfo } from '../utils/wibTime';

export default function Sidebar({
  activeTab,
  onSelectTab,
  activeCount,
  expiredCount,
  scheduleCount = 0,
  mediaCount = 0,
  gdriveLinksCount = 0,
  coursesCount,
  pjAccountsCount = 0,
  isAdmin,
  isSuperadmin = false,
  isPj = false,
  onOpenCoursesModal,
  onOpenTaskModal,
  onOpenLogin,
  onLogout,
  nowMs,
  nearestTask,
  mobileOpen,
  onCloseMobile,
  collapsed = false,
  onToggleCollapse,
}) {
  const mobileDrawerRef = useRef(null);
  useDialogA11y({ isOpen: mobileOpen, onClose: onCloseMobile, containerRef: mobileDrawerRef });

  const nearestCountdown = nearestTask ? getCountdownInfo(nearestTask.deadline, nowMs) : null;
  const fullClock = formatWibClock(nowMs);
  const compactClock = fullClock.slice(0, 5);

  const renderNavContent = (isCollapsedDesktop) => (
    <div
      className={`flex flex-col h-full bg-[#F9FCFA] border-r border-[#D4DFD8] select-none transition-[width] duration-200 ${
        isCollapsedDesktop ? 'w-[76px]' : 'w-[248px]'
      }`}
    >
      {/* Brand Logo & Collapse Control */}
      <div
        className={`pt-5 pb-4 flex items-center ${
          isCollapsedDesktop ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#165B3A] text-white flex items-center justify-center shrink-0">
            <CheckSquare className="w-5 h-5" aria-hidden="true" />
          </div>
          {!isCollapsedDesktop && (
            <div className="min-w-0">
              <div className="text-base font-bold tracking-tight text-[#102118] leading-none truncate">
                TugasKu
              </div>
              <div className="text-xs font-medium text-[#4E5E55] mt-1 truncate">
                Kelas 1IA06
              </div>
            </div>
          )}
        </div>

        {mobileOpen && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg text-[#3F5047] hover:bg-[#EBF5EF] hover:text-[#102118]"
            aria-label="Tutup menu navigasi"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        )}

        {!mobileOpen && onToggleCollapse && !isCollapsedDesktop && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-expanded="true"
            aria-label="Ringkas sidebar"
            title="Ringkas sidebar"
            className="hidden lg:inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg text-[#3F5047] hover:bg-[#EBF5EF] hover:text-[#102118]"
          >
            <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {!mobileOpen && onToggleCollapse && isCollapsedDesktop && (
        <div className="hidden lg:flex justify-center pb-3">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-expanded="false"
            aria-label="Perluas sidebar"
            title="Perluas sidebar"
            className="inline-flex items-center justify-center min-h-[40px] min-w-[44px] rounded-lg text-[#3F5047] hover:bg-[#EBF5EF] hover:text-[#102118]"
          >
            <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Navigation Sections */}
      <nav aria-label="Navigasi utama" className="flex-1 overflow-y-auto px-2.5 space-y-5">
        <div>
          {!isCollapsedDesktop && (
            <p className="px-3 mb-2 text-xs font-semibold tracking-wide text-[#4E5E55]">Menu</p>
          )}
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => {
                onSelectTab('active');
                onCloseMobile();
              }}
              aria-current={activeTab === 'active' ? 'page' : undefined}
              aria-label={`Tugas Aktif (${activeCount})`}
              title={isCollapsedDesktop ? `Tugas Aktif (${activeCount})` : undefined}
              className={`relative w-full min-h-[44px] flex items-center ${
                isCollapsedDesktop ? 'justify-center px-2' : 'justify-between px-3'
              } py-2.5 rounded-xl text-sm transition-colors ${
                activeTab === 'active'
                  ? 'bg-[#E6F4EC] text-[#14532D] font-semibold'
                  : 'text-[#3F5047] font-medium hover:bg-[#EBF5EF] hover:text-[#102118]'
              }`}
            >
              {activeTab === 'active' && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-[#165B3A] rounded-r"
                />
              )}
              <span className="flex items-center gap-2.5">
                <LayoutDashboard className="w-4 h-4 shrink-0" aria-hidden="true" />
                {!isCollapsedDesktop && <span>Tugas Aktif</span>}
              </span>
              {!isCollapsedDesktop && (
                <span
                  className={`text-xs font-semibold px-2 py-0.5 rounded-full tabular-nums ${
                    activeTab === 'active'
                      ? 'bg-[#0E3B26] text-white'
                      : 'bg-[#E2ECE6] text-[#102118]'
                  }`}
                >
                  {activeCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectTab('expired');
                onCloseMobile();
              }}
              aria-current={activeTab === 'expired' ? 'page' : undefined}
              aria-label={`Expired (${expiredCount})`}
              title={isCollapsedDesktop ? `Expired (${expiredCount})` : undefined}
              className={`relative w-full min-h-[44px] flex items-center ${
                isCollapsedDesktop ? 'justify-center px-2' : 'justify-between px-3'
              } py-2.5 rounded-xl text-sm transition-colors ${
                activeTab === 'expired'
                  ? 'bg-[#E6F4EC] text-[#14532D] font-semibold'
                  : 'text-[#3F5047] font-medium hover:bg-[#EBF5EF] hover:text-[#102118]'
              }`}
            >
              {activeTab === 'expired' && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-[#165B3A] rounded-r"
                />
              )}
              <span className="flex items-center gap-2.5">
                <History className="w-4 h-4 shrink-0" aria-hidden="true" />
                {!isCollapsedDesktop && <span>Expired</span>}
              </span>
              {!isCollapsedDesktop && (
                <span
                  className={`text-xs font-semibold px-2 py-0.5 rounded-full tabular-nums ${
                    activeTab === 'expired'
                      ? 'bg-[#0E3B26] text-white'
                      : 'bg-[#E2ECE6] text-[#102118]'
                  }`}
                >
                  {expiredCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectTab('schedule');
                onCloseMobile();
              }}
              aria-current={activeTab === 'schedule' ? 'page' : undefined}
              aria-label={`Jadwal (${scheduleCount})`}
              title={isCollapsedDesktop ? `Jadwal (${scheduleCount})` : undefined}
              className={`relative w-full min-h-[44px] flex items-center ${
                isCollapsedDesktop ? 'justify-center px-2' : 'justify-between px-3'
              } py-2.5 rounded-xl text-sm transition-colors ${
                activeTab === 'schedule'
                  ? 'bg-[#E6F4EC] text-[#14532D] font-semibold'
                  : 'text-[#3F5047] font-medium hover:bg-[#EBF5EF] hover:text-[#102118]'
              }`}
            >
              {activeTab === 'schedule' && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-[#165B3A] rounded-r"
                />
              )}
              <span className="flex items-center gap-2.5">
                <CalendarDays className="w-4 h-4 shrink-0" aria-hidden="true" />
                {!isCollapsedDesktop && <span>Jadwal</span>}
              </span>
              {!isCollapsedDesktop && (
                <span
                  className={`text-xs font-semibold px-2 py-0.5 rounded-full tabular-nums ${
                    activeTab === 'schedule'
                      ? 'bg-[#0E3B26] text-white'
                      : 'bg-[#E2ECE6] text-[#102118]'
                  }`}
                >
                  {scheduleCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectTab('media');
                onCloseMobile();
              }}
              aria-current={activeTab === 'media' ? 'page' : undefined}
              aria-label={`Media (${mediaCount})`}
              title={isCollapsedDesktop ? `Media (${mediaCount})` : undefined}
              className={`relative w-full min-h-[44px] flex items-center ${
                isCollapsedDesktop ? 'justify-center px-2' : 'justify-between px-3'
              } py-2.5 rounded-xl text-sm transition-colors ${
                activeTab === 'media'
                  ? 'bg-[#E6F4EC] text-[#14532D] font-semibold'
                  : 'text-[#3F5047] font-medium hover:bg-[#EBF5EF] hover:text-[#102118]'
              }`}
            >
              {activeTab === 'media' && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-[#165B3A] rounded-r"
                />
              )}
              <span className="flex items-center gap-2.5">
                <ImageIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                {!isCollapsedDesktop && <span>Media</span>}
              </span>
              {!isCollapsedDesktop && (
                <span
                  className={`text-xs font-semibold px-2 py-0.5 rounded-full tabular-nums ${
                    activeTab === 'media'
                      ? 'bg-[#0E3B26] text-white'
                      : 'bg-[#E2ECE6] text-[#102118]'
                  }`}
                >
                  {mediaCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectTab('gdrive');
                onCloseMobile();
              }}
              aria-current={activeTab === 'gdrive' ? 'page' : undefined}
              aria-label={`Link Gdrive (${gdriveLinksCount})`}
              title={isCollapsedDesktop ? `Link Gdrive (${gdriveLinksCount})` : undefined}
              className={`relative w-full min-h-[44px] flex items-center ${
                isCollapsedDesktop ? 'justify-center px-2' : 'justify-between px-3'
              } py-2.5 rounded-xl text-sm transition-colors ${
                activeTab === 'gdrive'
                  ? 'bg-[#E6F4EC] text-[#14532D] font-semibold'
                  : 'text-[#3F5047] font-medium hover:bg-[#EBF5EF] hover:text-[#102118]'
              }`}
            >
              {activeTab === 'gdrive' && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-[#165B3A] rounded-r"
                />
              )}
              <span className="flex items-center gap-2.5">
                <FolderOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                {!isCollapsedDesktop && <span>Link Gdrive</span>}
              </span>
              {!isCollapsedDesktop && (
                <span
                  className={`text-xs font-semibold px-2 py-0.5 rounded-full tabular-nums ${
                    activeTab === 'gdrive'
                      ? 'bg-[#0E3B26] text-white'
                      : 'bg-[#E2ECE6] text-[#102118]'
                  }`}
                >
                  {gdriveLinksCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenCoursesModal();
                onCloseMobile();
              }}
              aria-label={`Mata Kuliah (${coursesCount})`}
              title={isCollapsedDesktop ? `Mata Kuliah (${coursesCount})` : undefined}
              className={`w-full min-h-[44px] flex items-center ${
                isCollapsedDesktop ? 'justify-center px-2' : 'justify-between px-3'
              } py-2.5 rounded-xl text-sm font-medium text-[#3F5047] hover:bg-[#EBF5EF] hover:text-[#102118] transition-colors`}
            >
              <span className="flex items-center gap-2.5">
                <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                {!isCollapsedDesktop && <span>Mata Kuliah</span>}
              </span>
              {!isCollapsedDesktop && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#E2ECE6] text-[#102118] tabular-nums">
                  {coursesCount}
                </span>
              )}
            </button>
          </div>
        </div>

        <div>
          {!isCollapsedDesktop && (
            <p className="px-3 mb-2 text-xs font-semibold tracking-wide text-[#4E5E55]">Akses</p>
          )}
          <div className="space-y-1">
            {isAdmin ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onOpenTaskModal();
                    onCloseMobile();
                  }}
                  aria-label="Tambah Tugas"
                  title={isCollapsedDesktop ? 'Tambah Tugas' : undefined}
                  className={`w-full min-h-[44px] flex items-center ${
                    isCollapsedDesktop ? 'justify-center px-2' : 'gap-2.5 px-3'
                  } py-2.5 rounded-xl text-sm font-semibold text-[#14532D] bg-[#E6F4EC] hover:bg-[#D4ECDF] transition-colors`}
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {!isCollapsedDesktop && <span>Tambah Tugas</span>}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenCoursesModal();
                    onCloseMobile();
                  }}
                  aria-label="Kelola Mata Kuliah"
                  title={isCollapsedDesktop ? 'Kelola Mata Kuliah' : undefined}
                  className={`w-full min-h-[44px] flex items-center ${
                    isCollapsedDesktop ? 'justify-center px-2' : 'gap-2.5 px-3'
                  } py-2.5 rounded-xl text-sm font-medium text-[#3F5047] hover:bg-[#EBF5EF] hover:text-[#102118] transition-colors`}
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {!isCollapsedDesktop && <span>Kelola Mata Kuliah</span>}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSelectTab('pj');
                    onCloseMobile();
                  }}
                  aria-current={activeTab === 'pj' ? 'page' : undefined}
                  aria-label={`Akun PJ (${pjAccountsCount})`}
                  title={isCollapsedDesktop ? `Akun PJ (${pjAccountsCount})` : undefined}
                  className={`relative w-full min-h-[44px] flex items-center ${
                    isCollapsedDesktop ? 'justify-center px-2' : 'justify-between px-3'
                  } py-2.5 rounded-xl text-sm transition-colors ${
                    activeTab === 'pj'
                      ? 'bg-[#E6F4EC] text-[#14532D] font-semibold'
                      : 'text-[#3F5047] font-medium hover:bg-[#EBF5EF] hover:text-[#102118]'
                  }`}
                >
                  {activeTab === 'pj' && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-[#165B3A] rounded-r"
                    />
                  )}
                  <span className="flex items-center gap-2.5">
                    <UserCog className="w-4 h-4 shrink-0" aria-hidden="true" />
                    {!isCollapsedDesktop && <span>Akun PJ</span>}
                  </span>
                  {!isCollapsedDesktop && (
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded-full tabular-nums ${
                        activeTab === 'pj'
                          ? 'bg-[#0E3B26] text-white'
                          : 'bg-[#E2ECE6] text-[#102118]'
                      }`}
                    >
                      {pjAccountsCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onLogout();
                    onCloseMobile();
                  }}
                  aria-label={isSuperadmin ? 'Logout Superadmin' : 'Logout Admin'}
                  title={
                    isCollapsedDesktop
                      ? isSuperadmin
                        ? 'Logout Superadmin'
                        : 'Logout Admin'
                      : undefined
                  }
                  className={`w-full min-h-[44px] flex items-center ${
                    isCollapsedDesktop ? 'justify-center px-2' : 'gap-2.5 px-3'
                  } py-2.5 rounded-xl text-sm font-medium text-[#991B1B] hover:bg-[#FEE2E2] transition-colors`}
                >
                  <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {!isCollapsedDesktop && (
                    <span>{isSuperadmin ? 'Logout Superadmin' : 'Logout Admin'}</span>
                  )}
                </button>
              </>
            ) : isPj ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onOpenTaskModal();
                    onCloseMobile();
                  }}
                  aria-label="Tambah Tugas"
                  title={isCollapsedDesktop ? 'Tambah Tugas' : undefined}
                  className={`w-full min-h-[44px] flex items-center ${
                    isCollapsedDesktop ? 'justify-center px-2' : 'gap-2.5 px-3'
                  } py-2.5 rounded-xl text-sm font-semibold text-[#14532D] bg-[#E6F4EC] hover:bg-[#D4ECDF] transition-colors`}
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {!isCollapsedDesktop && <span>Tambah Tugas</span>}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenCoursesModal();
                    onCloseMobile();
                  }}
                  aria-label="Kelola Link GDrive"
                  title={isCollapsedDesktop ? 'Kelola Link GDrive' : undefined}
                  className={`w-full min-h-[44px] flex items-center ${
                    isCollapsedDesktop ? 'justify-center px-2' : 'gap-2.5 px-3'
                  } py-2.5 rounded-xl text-sm font-medium text-[#3F5047] hover:bg-[#EBF5EF] hover:text-[#102118] transition-colors`}
                >
                  <Link2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {!isCollapsedDesktop && <span>Kelola Link GDrive</span>}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onLogout();
                    onCloseMobile();
                  }}
                  aria-label="Logout PJ"
                  title={isCollapsedDesktop ? 'Logout PJ' : undefined}
                  className={`w-full min-h-[44px] flex items-center ${
                    isCollapsedDesktop ? 'justify-center px-2' : 'gap-2.5 px-3'
                  } py-2.5 rounded-xl text-sm font-medium text-[#991B1B] hover:bg-[#FEE2E2] transition-colors`}
                >
                  <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {!isCollapsedDesktop && <span>Logout PJ</span>}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onOpenLogin();
                  onCloseMobile();
                }}
                aria-label="Login Admin atau PJ"
                title={isCollapsedDesktop ? 'Login Admin / PJ' : undefined}
                className={`w-full min-h-[44px] flex items-center ${
                  isCollapsedDesktop ? 'justify-center px-2' : 'gap-2.5 px-3'
                } py-2.5 rounded-xl text-sm font-medium text-[#3F5047] hover:bg-[#EBF5EF] hover:text-[#102118] transition-colors`}
              >
                <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                {!isCollapsedDesktop && <span>Login</span>}
              </button>
            )}
          </div>
        </div>
      </nav>

      {/* Solid Dark WIB Clock & Nearest Deadline Widget */}
      <div className={isCollapsedDesktop ? 'p-2.5' : 'p-3.5'}>
        {isCollapsedDesktop ? (
          <div
            className="dark-wib-widget rounded-xl py-3 px-1.5 text-center text-white"
            title={`${fullClock} WIB | ${formatWibFullDate(nowMs)}`}
          >
            <div className="flex items-center justify-center gap-1 text-[10px] font-semibold text-[#D1FAE5]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#52B788]" aria-hidden="true" />
              <span>WIB</span>
            </div>
            <div className="font-mono text-xs font-semibold tabular-nums text-white mt-1">
              {compactClock}
            </div>
          </div>
        ) : (
          <div className="dark-wib-widget rounded-2xl p-4 text-white">
            <div className="flex items-center justify-between text-xs font-medium text-[#D1FAE5] mb-1.5">
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#52B788]" aria-hidden="true" />
                <span>Waktu WIB</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/10 text-[11px] text-[#D1FAE5]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#52B788]" aria-hidden="true" />
                <span>Asia/Jakarta</span>
              </span>
            </div>

            <div className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-white">
              {fullClock}
            </div>
            <div className="text-xs text-[#D1FAE5] mt-0.5">{formatWibFullDate(nowMs)}</div>

            <div className="mt-3 pt-3 border-t border-white/15">
              <div className="text-[11px] font-semibold text-[#D1FAE5]">Deadline Terdekat</div>
              {nearestTask && nearestCountdown ? (
                <div className="mt-1">
                  <p className="text-xs font-medium text-white line-clamp-1">
                    {nearestTask.title}
                  </p>
                  <p
                    className={`text-xs font-mono mt-0.5 tabular-nums ${
                      nearestCountdown.isUrgent ? 'text-[#FDE68A]' : 'text-[#D1FAE5]'
                    }`}
                  >
                    {nearestCountdown.label}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[#D1FAE5] mt-1">Tidak ada tugas aktif</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside aria-label="Sidebar navigasi" className="hidden lg:block fixed inset-y-0 left-0 z-30">
        {renderNavContent(collapsed)}
      </aside>

      {/* Mobile Slide-Over Sheet */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi"
          className="lg:hidden fixed inset-0 z-50 flex"
        >
          <div
            className="animate-overlay-fade fixed inset-0 bg-[#0B1F15]/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div ref={mobileDrawerRef} tabIndex={-1} className="animate-drawer-slide relative z-10 h-full shadow-2xl">
            {renderNavContent(false)}
          </div>
        </div>
      )}
    </>
  );
}
