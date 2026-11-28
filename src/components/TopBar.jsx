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
    <header className="sticky top-0 z-20 bg-[#F5F6F7]/90 backdrop-blur-md border-b border-[#EAECF0]">
      <div className="px-4 md:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        {/* Left: Hamburger + Search Pill */}
        <div className="flex items-center gap-3 flex-1 max-w-xl">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 rounded-full bg-white border border-[#EAECF0] text-[#111827] hover:bg-[#F3F4F6] transition-colors"
            aria-label="Buka menu navigasi"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Cari judul tugas, deskripsi, atau mata kuliah..."
              className="w-full h-10 pl-10 pr-16 rounded-full bg-white border border-[#EAECF0] text-sm text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:border-[#165B3A] focus:ring-2 focus:ring-[#165B3A]/15 transition-all"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#9CA3AF] hover:text-[#111827]"
                aria-label="Hapus pencarian"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-[#F3F4F6] text-[11px] font-mono text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                /
              </span>
            )}
          </div>
        </div>

        {/* Right: WIB Badge + Role / Auth */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#EAECF0] text-xs font-medium text-[#4B5563]">
            <Clock className="w-3.5 h-3.5 text-[#165B3A]" />
            <span>WIB (UTC+7)</span>
          </div>

          {isAdmin ? (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#E8F5EE] border border-[#C6E9D5] text-xs font-semibold text-[#165B3A]">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Admin: {adminUsername}</span>
                <span className="sm:hidden">Admin</span>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-[#EAECF0] text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]/50 hover:border-[#FECACA] transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#EAECF0] text-xs font-medium text-[#6B7280]">
                <User className="w-3.5 h-3.5 text-[#52B788]" />
                <span>Mode Mahasiswa</span>
              </span>
              <button
                type="button"
                onClick={onOpenLogin}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#165B3A] text-white text-xs font-semibold hover:bg-[#124B30] transition-colors shadow-sm"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Login Admin</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
