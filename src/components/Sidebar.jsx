import React from 'react';
import {
  BookOpen,
  CheckSquare,
  Clock,
  History,
  LayoutDashboard,
  LogIn,
  LogOut,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import { formatWibClock, formatWibFullDate, getCountdownInfo } from '../utils/wibTime';

export default function Sidebar({
  activeTab,
  onSelectTab,
  activeCount,
  expiredCount,
  coursesCount,
  isAdmin,
  onOpenCoursesModal,
  onOpenTaskModal,
  onOpenLogin,
  onLogout,
  nowMs,
  nearestTask,
  mobileOpen,
  onCloseMobile,
}) {
  const nearestCountdown = nearestTask ? getCountdownInfo(nearestTask.deadline, nowMs) : null;

  const content = (
    <div className="flex flex-col h-full bg-[#FAFAFA] border-r border-[#EAECF0] w-[240px] select-none">
      {/* Brand Logo */}
      <div className="px-5 pt-6 pb-5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#165B3A] text-white flex items-center justify-center shadow-sm">
            <CheckSquare className="w-5 h-5" />
          </div>
          <div>
            <div className="text-base font-bold tracking-tight text-[#111827] leading-none">
              TugasKu
            </div>
            <div className="text-[11px] font-medium text-[#6B7280] mt-1">
              KelolaKuliah
            </div>
          </div>
        </div>
        {mobileOpen && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-full text-[#6B7280] hover:bg-[#EAECF0]"
            aria-label="Tutup menu"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Navigation Sections */}
      <div className="flex-1 overflow-y-auto px-3 space-y-6">
        <div>
          <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
            MENU
          </p>
          <nav className="space-y-1">
            <button
              type="button"
              onClick={() => {
                onSelectTab('active');
                onCloseMobile();
              }}
              className={`relative w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium hover:translate-x-1 transition-all duration-200 ${
                activeTab === 'active'
                  ? 'bg-[#E8F5EE] text-[#165B3A] font-semibold'
                  : 'text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]'
              }`}
            >
              {activeTab === 'active' && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-[#165B3A] rounded-r-full" />
              )}
              <span className="flex items-center gap-2.5">
                <LayoutDashboard className="w-4 h-4" />
                <span>Tugas Aktif</span>
              </span>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                  activeTab === 'active'
                    ? 'bg-[#0E3B26] text-white'
                    : 'bg-[#EAECF0] text-[#4B5563]'
                }`}
              >
                {activeCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectTab('expired');
                onCloseMobile();
              }}
              className={`relative w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium hover:translate-x-1 transition-all duration-200 ${
                activeTab === 'expired'
                  ? 'bg-[#E8F5EE] text-[#165B3A] font-semibold'
                  : 'text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]'
              }`}
            >
              {activeTab === 'expired' && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-[#165B3A] rounded-r-full" />
              )}
              <span className="flex items-center gap-2.5">
                <History className="w-4 h-4" />
                <span>Expired</span>
              </span>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                  activeTab === 'expired'
                    ? 'bg-[#0E3B26] text-white'
                    : 'bg-[#EAECF0] text-[#4B5563]'
                }`}
              >
                {expiredCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenCoursesModal();
                onCloseMobile();
              }}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] hover:translate-x-1 transition-all duration-200"
            >
              <span className="flex items-center gap-2.5">
                <BookOpen className="w-4 h-4" />
                <span>Mata Kuliah</span>
              </span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#EAECF0] text-[#4B5563]">
                {coursesCount}
              </span>
            </button>
          </nav>
        </div>

        <div>
          <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
            AKSES
          </p>
          <div className="space-y-1">
            {isAdmin ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onOpenTaskModal();
                    onCloseMobile();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium text-[#165B3A] bg-[#E8F5EE]/70 hover:bg-[#E8F5EE] transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Tugas</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenCoursesModal();
                    onCloseMobile();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Kelola Mata Kuliah</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onLogout();
                    onCloseMobile();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium text-[#B91C1C] hover:bg-[#FEE2E2]/60 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Logout Admin</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onOpenLogin();
                  onCloseMobile();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] transition-colors"
              >
                <LogIn className="w-4 h-4" />
                <span>Login Admin</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Dark WIB Clock & Nearest Deadline Widget */}
      <div className="p-3.5">
        <div className="dark-wib-widget rounded-[20px] p-4 text-white border border-white/10">
          <div className="flex items-center justify-between text-[11px] font-medium text-emerald-200/80 mb-1.5">
            <span className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#52B788]" />
              <span>Waktu WIB</span>
            </span>
            <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] text-emerald-100">
              Asia/Jakarta
            </span>
          </div>

          <div className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-white">
            {formatWibClock(nowMs)}
          </div>
          <div className="text-[11px] text-emerald-100/75 mt-0.5">
            {formatWibFullDate(nowMs)}
          </div>

          <div className="mt-3 pt-3 border-t border-white/10">
            <div className="text-[10px] uppercase tracking-wider text-emerald-200/70 font-semibold">
              Deadline Terdekat
            </div>
            {nearestTask && nearestCountdown ? (
              <div className="mt-1">
                <p className="text-xs font-medium text-white line-clamp-1">
                  {nearestTask.title}
                </p>
                <p
                  className={`text-[11px] font-mono mt-0.5 tabular-nums ${
                    nearestCountdown.isUrgent ? 'text-amber-300' : 'text-[#52B788]'
                  }`}
                >
                  {nearestCountdown.label}
                </p>
              </div>
            ) : (
              <p className="text-xs text-emerald-100/70 mt-1">
                Tidak ada tugas aktif
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 z-30 w-[240px]">
        {content}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="animate-overlay-fade fixed inset-0 bg-black/50 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <div className="animate-drawer-slide relative z-10 h-full shadow-2xl">{content}</div>
        </div>
      )}
    </>
  );
}
