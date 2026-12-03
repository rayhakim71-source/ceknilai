// ATURAN BAKU: lihat designSystem. UI harus selalu minimalis, bersih, dan tanpa teks petunjuk.
import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { loginWithPassword } from '../../services/api';
import type { UserRole } from '../../types/portal';
import { ModalDialog } from './ModalDialog';

interface LoginModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (role: UserRole) => void;
}

export function LoginModal({ open, onClose, onSuccess }: LoginModalProps) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError('Kata sandi wajib diisi');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const res = await loginWithPassword(password);
      setPassword('');
      setShowPassword(false);
      onSuccess(res.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kata sandi salah');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title="Masuk"
      onClose={() => {
        setPassword('');
        setError('');
        onClose();
      }}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="login-password" className="block text-sm font-medium text-[#0F172A] mb-1.5">
            Kata Sandi *
          </label>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError('');
              }}
              autoFocus
              className="w-full min-h-[48px] pl-3.5 pr-12 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
              className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-[#0F172A]"
            >
              {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>
          {error && <p className="mt-1.5 text-sm text-red-600 font-medium">{error}</p>}
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="w-full md:w-auto min-h-[48px] px-6 rounded-[10px] bg-[#F59E0B] text-[#0F172A] font-semibold text-base hover:bg-[#D97706] hover:text-white transition-colors disabled:opacity-60"
          >
            Masuk
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
