import React, { useEffect, useRef } from 'react';
import { Clock, LogIn, LogOut, Menu, Search, ShieldCheck, User, X } from 'lucide-react';

export default function TopBar({
  searchQuery,
  onSearchChange,
  isAdmin,
  adminUsername,
  onOpenLogin,
  onLogout,
  onOpenMobileMenu,
}) {
  const inputRef = useRef(null);

  useEffect(() => {
    function handleKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        inputRef.current?.focus();
      } else if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <header className="sm:sticky sm:top-0 z-20 bg-[#F6F6F2] border-b border-[#DCDCD4]">
      <div className="px-4 md:px-6 lg:px-8 py-2.5 sm:py-0 sm:h-16 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3">
        {/* Left: Mobile Menu Button */}
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="order-1 sm:order-none btn-press lg:hidden inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-lg bg-white border border-[#868E88] text-xs font-semibold text-[#141816] hover:bg-[#EDEDEA] shrink-0"
          aria-label="Buka menu navigasi"
        >
          <Menu className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Menu</span>
        </button>

        {/* Center/Left: Search Bar (full-width row on mobile, inline on sm+) */}
        <div className="order-3 w-full sm:order-none sm:w-auto sm:flex-1 min-w-0 sm:max-w-xl">
          <div className="relative w-full">
            <label htmlFor="global-task-search" className="sr-only">
              Cari tugas kuliah
            </label>
            <Search
              className="w-4 h-4 text-[#59635D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="global-task-search"
              ref={inputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Cari judul, deskripsi, atau mata kuliah..."
              className="w-full h-11 pl-10 pr-12 rounded-lg bg-white border border-[#868E88] text-sm text-[#141816] placeholder-[#59635D] focus:border-[#165B3A] transition-colors"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg text-[#4A524D] hover:text-[#141816] hover:bg-[#EDEDEA]"
                aria-label="Hapus pencarian"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <span
                aria-hidden="true"
                className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-[#F0F0EB] border border-[#DCDCD4] text-xs font-mono text-[#4A524D] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
              >
                /
              </span>
            )}
          </div>
        </div>

        {/* Right: WIB Badge + Role / Auth */}
        <div className="order-2 sm:order-none ml-auto sm:ml-0 flex items-center gap-2 shrink-0">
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
