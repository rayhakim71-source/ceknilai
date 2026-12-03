// ATURAN BAKU: lihat designSystem. UI harus selalu minimalis, bersih, dan tanpa teks petunjuk.
import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useToast } from '../../components/shared/ToastProvider';
import { updateRolePassword } from '../../services/api';
import type { UserRole } from '../../types/portal';

interface AkunPageProps {
  primaryColor: string;
}

export function AkunPage({ primaryColor }: AkunPageProps) {
  const { showToast } = useToast();
  const [targetRole, setTargetRole] = useState<UserRole>('admin');
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const needsOld = targetRole === 'superadmin';
  const hasChanges = Boolean(newPassword && confirmPassword && (!needsOld || oldPassword));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (needsOld && !oldPassword) {
      setError('Kata sandi lama wajib diisi');
      return;
    }
    if (!newPassword || newPassword.length < 8) {
      setError('Kata sandi minimal 8 karakter');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Ulangi kata sandi tidak cocok');
      return;
    }

    setSaving(true);
    try {
      await updateRolePassword({
        role: targetRole,
        oldPassword: needsOld ? oldPassword : undefined,
        newPassword,
      });
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Berhasil disimpan');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-lg space-y-6">
      <h1 className="text-2xl font-bold font-[Poppins]" style={{ color: primaryColor }}>
        Akun
      </h1>

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-[10px] border border-slate-200 p-5 lg:p-6 space-y-4"
      >
        <div>
          <label htmlFor="akun-role" className="block text-sm font-medium text-[#0F172A] mb-1.5">
            Peran *
          </label>
          <select
            id="akun-role"
            value={targetRole}
            onChange={(e) => {
              setTargetRole(e.target.value as UserRole);
              setOldPassword('');
              setError('');
            }}
            className="w-full min-h-[48px] px-3 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A]"
          >
            <option value="admin">Admin</option>
            <option value="superadmin">Superadmin</option>
          </select>
        </div>

        {needsOld && (
          <div>
            <label htmlFor="akun-old" className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Kata Sandi Lama *
            </label>
            <div className="relative">
              <input
                id="akun-old"
                type={showOld ? 'text' : 'password'}
                value={oldPassword}
                onChange={(e) => {
                  setOldPassword(e.target.value);
                  if (error) setError('');
                }}
                className="w-full min-h-[48px] pl-3.5 pr-12 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
              />
              <button
                type="button"
                onClick={() => setShowOld((p) => !p)}
                aria-label={showOld ? 'Sembunyikan' : 'Lihat'}
                className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500"
              >
                {showOld ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>
        )}

        <div>
          <label htmlFor="akun-new" className="block text-sm font-medium text-[#0F172A] mb-1.5">
            Kata Sandi Baru *
          </label>
          <div className="relative">
            <input
              id="akun-new"
              type={showNew ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                if (error) setError('');
              }}
              className="w-full min-h-[48px] pl-3.5 pr-12 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
            />
            <button
              type="button"
              onClick={() => setShowNew((p) => !p)}
              aria-label={showNew ? 'Sembunyikan' : 'Lihat'}
              className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500"
            >
              {showNew ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="akun-confirm" className="block text-sm font-medium text-[#0F172A] mb-1.5">
            Ulangi Kata Sandi Baru *
          </label>
          <div className="relative">
            <input
              id="akun-confirm"
              type={showConfirm ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (error) setError('');
              }}
              className="w-full min-h-[48px] pl-3.5 pr-12 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
            />
            <button
              type="button"
              onClick={() => setShowConfirm((p) => !p)}
              aria-label={showConfirm ? 'Sembunyikan' : 'Lihat'}
              className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500"
            >
              {showConfirm ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {error && <p className="text-sm font-medium text-red-600">{error}</p>}

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={!hasChanges || saving}
            className="w-full sm:w-auto min-h-[48px] px-6 rounded-[10px] bg-[#F59E0B] text-base font-semibold text-[#0F172A] hover:bg-[#D97706] hover:text-white transition-colors disabled:opacity-50"
          >
            Simpan
          </button>
        </div>
      </form>
    </div>
  );
}
