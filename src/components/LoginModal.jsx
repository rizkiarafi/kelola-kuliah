import React, { useState } from 'react';
import { CheckSquare, Eye, EyeOff, Loader2, Lock, X } from 'lucide-react';
import { api } from '../utils/api';

export default function LoginModal({ isOpen, onClose, onLoginSuccess }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await api.login(username.trim(), password);
      onLoginSuccess(data.access_token, data.username);
      setUsername('');
      setPassword('');
    } catch (err) {
      setError(err.message || 'Username atau password salah');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="animate-overlay-fade fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="animate-modal-pop w-full max-w-md bg-white rounded-3xl p-7 sm:p-8 border border-[#EAECF0] shadow-2xl relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-full text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] transition-colors"
          aria-label="Tutup modal login"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-[#165B3A] text-white flex items-center justify-center shadow-sm mb-3">
            <CheckSquare className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-[#111827]">Login Admin</h2>
          <p className="text-sm text-[#6B7280] mt-1">
            Masuk untuk mengelola mata kuliah dan tugas kuliah.
          </p>
        </div>

        {error && (
          <div className="mb-4 px-4 py-3 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-xs font-medium text-[#B91C1C]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1.5">
              Username
            </label>
            <input
              type="text"
              required
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Masukkan username admin"
              className="w-full px-4 py-2.5 rounded-xl border border-[#EAECF0] text-sm text-[#111827] focus:outline-none focus:border-[#165B3A] focus:ring-2 focus:ring-[#165B3A]/15"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password admin"
                className="w-full pl-4 pr-11 py-2.5 rounded-xl border border-[#EAECF0] text-sm text-[#111827] focus:outline-none focus:border-[#165B3A] focus:ring-2 focus:ring-[#165B3A]/15"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#6B7280] hover:text-[#111827]"
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-press w-full inline-flex items-center justify-center gap-2 rounded-full py-2.5 px-5 bg-[#165B3A] hover:bg-[#124B30] disabled:opacity-60 text-white text-sm font-semibold shadow-sm"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Memverifikasi...</span>
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                <span>Masuk sebagai Admin</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
