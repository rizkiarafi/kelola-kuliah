import React, { useRef, useState } from 'react';
import { CheckSquare, Eye, EyeOff, Loader2, Lock, X } from 'lucide-react';
import useDialogA11y from '../hooks/useDialogA11y';
import { api } from '../utils/api';

export default function LoginModal({ isOpen, onClose, onLoginSuccess }) {
  const dialogRef = useRef(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useDialogA11y({ isOpen, onClose, disabled: loading, containerRef: dialogRef });

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await api.login(username.trim(), password);
      onLoginSuccess({
        token: data.access_token,
        username: data.username,
        role: data.role || 'admin',
        pjId: data.pj_id ?? null,
        courseId: data.course_id ?? null,
        courseName: data.course_name ?? null,
        fullName: data.full_name ?? null,
      });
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
      className="animate-overlay-fade fixed inset-0 z-50 bg-[#0B1F15]/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-modal-title"
        tabIndex={-1}
        className="animate-modal-pop w-full max-w-md bg-white rounded-2xl p-6 sm:p-7 border border-[#DCDCD4] shadow-2xl relative max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          disabled={loading}
          className="btn-press absolute top-4 right-4 inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg text-[#4A524D] hover:bg-[#EDEDEA] hover:text-[#141816]"
          aria-label="Tutup modal login"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        <div className="flex flex-col items-center text-center mb-6 pt-1">
          <div className="w-11 h-11 rounded-xl bg-[#165B3A] text-white flex items-center justify-center mb-3">
            <CheckSquare className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 id="login-modal-title" className="text-xl font-bold text-[#141816]">
            Login Admin / PJ
          </h2>
          <p className="text-sm text-[#4A524D] mt-1">
            Masuk sebagai Superadmin, Admin, atau Penanggung Jawab (PJ) mata kuliah.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 px-4 py-3 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-xs font-medium text-[#991B1B]"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-username" className="block text-xs font-semibold text-[#141816] mb-1.5">
              Username
            </label>
            <input
              id="login-username"
              type="text"
              autoComplete="username"
              required
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Masukkan username"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-[#868E88] text-sm text-[#141816] placeholder-[#59635D] focus:border-[#165B3A]"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold text-[#141816] mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                className="w-full min-h-[44px] pl-3.5 pr-12 py-2.5 rounded-lg border border-[#868E88] text-sm text-[#141816] placeholder-[#59635D] focus:border-[#165B3A]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg text-[#4A524D] hover:text-[#141816] hover:bg-[#EDEDEA]"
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

          <button
            type="submit"
            disabled={loading}
            className="btn-press w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full py-2.5 px-5 bg-[#165B3A] hover:bg-[#124B30] disabled:opacity-60 text-white text-sm font-semibold"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Memverifikasi...</span>
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span>Masuk</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
