import React from 'react';
import { Clock, LogIn, LogOut, Menu, ShieldCheck, User } from 'lucide-react';

export default function TopBar({
  isAdmin,
  adminUsername,
  onOpenLogin,
  onLogout,
  onOpenMobileMenu,
}) {
  return (
    <header className="sticky top-0 z-20 bg-[#F6F6F2] border-b border-[#DCDCD4]">
      <div className="px-4 md:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3">
        {/* Left: Mobile Menu Button & Compact Brand */}
        <div className="flex items-center gap-2.5 lg:hidden">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="btn-press inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-lg bg-white border border-[#868E88] text-xs font-semibold text-[#141816] hover:bg-[#EDEDEA] shrink-0"
            aria-label="Buka menu navigasi"
          >
            <Menu className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Menu</span>
          </button>
          <span className="text-sm font-bold tracking-tight text-[#141816]">TugasKu</span>
        </div>

        {/* Right: WIB Badge + Role / Auth */}
        <div className="ml-auto flex items-center gap-2 shrink-0">
          <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-[#DCDCD4] text-xs font-medium text-[#4A524D]">
            <Clock className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" />
            <span>WIB (UTC+7)</span>
          </div>

          {isAdmin ? (
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#E6F4EC] border border-[#14532D]/20 text-xs font-semibold text-[#14532D]">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Admin: {adminUsername}</span>
                <span className="sm:hidden">Admin</span>
              </div>
              <button
                type="button"
                onClick={onLogout}
                aria-label="Logout Admin"
                className="btn-press inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-lg bg-white border border-[#868E88] text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2] hover:border-[#B91C1C]"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-[#DCDCD4] text-xs font-medium text-[#4A524D]">
                <User className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" />
                <span>Mode Mahasiswa</span>
              </span>
              <button
                type="button"
                onClick={onOpenLogin}
                className="btn-press inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-[#165B3A] text-white text-xs font-semibold hover:bg-[#124B30]"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Login Admin</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
