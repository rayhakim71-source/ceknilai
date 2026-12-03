// ATURAN BAKU: lihat designSystem. UI harus selalu minimalis, bersih, dan tanpa teks petunjuk.
import React, { useCallback, useEffect, useState } from 'react';
import { ImageSelector } from '../../components/shared/ImageSelector';
import { useToast } from '../../components/shared/ToastProvider';
import { fetchStaffSettings, saveStaffSettings } from '../../services/api';
import type { LogoSource, PublicSettings, StaffSettings } from '../../types/portal';

interface PengaturanPageProps {
  primaryColor: string;
  onSettingsUpdated: (next: PublicSettings) => void;
}

const DRAFT_KEY = 'cns_draft_pengaturan';

export function PengaturanPage({ primaryColor, onSettingsUpdated }: PengaturanPageProps) {
  const { showToast } = useToast();
  const [saved, setSaved] = useState<StaffSettings | null>(null);
  const [namaSekolah, setNamaSekolah] = useState('');
  const [warnaUtama, setWarnaUtama] = useState('#1E3A8A');
  const [logoSumber, setLogoSumber] = useState<LogoSource>('');
  const [logoNilai, setLogoNilai] = useState('');
  const [logoNamaFile, setLogoNamaFile] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await fetchStaffSettings();
      setSaved(data);

      let draft: Partial<StaffSettings> | null = null;
      try {
        const rawDraft = localStorage.getItem(DRAFT_KEY);
        if (rawDraft) draft = JSON.parse(rawDraft) as Partial<StaffSettings>;
      } catch {
        draft = null;
      }

      setNamaSekolah(draft?.namaSekolah ?? data.namaSekolah);
      setWarnaUtama(draft?.warnaUtama ?? data.warnaUtama);
      setLogoSumber(draft?.logoSumber ?? data.logoSumber);
      setLogoNilai(draft?.logoNilai ?? data.logoNilai);
      setLogoNamaFile(draft?.logoNamaFile ?? data.logoNamaFile);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const hasChanges = Boolean(
    saved &&
      (namaSekolah !== saved.namaSekolah ||
        warnaUtama !== saved.warnaUtama ||
        logoSumber !== saved.logoSumber ||
        logoNilai !== saved.logoNilai ||
        logoNamaFile !== saved.logoNamaFile)
  );

  useEffect(() => {
    if (!saved) return;
    if (hasChanges) {
      try {
        localStorage.setItem(
          DRAFT_KEY,
          JSON.stringify({ namaSekolah, warnaUtama, logoSumber, logoNilai, logoNamaFile })
        );
      } catch {
        // ignore storage errors
      }
    } else {
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        // ignore
      }
    }
  }, [saved, hasChanges, namaSekolah, warnaUtama, logoSumber, logoNilai, logoNamaFile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!saved) return;
    setFormError('');

    if (!namaSekolah.trim()) {
      setFormError('Nama sekolah wajib diisi');
      return;
    }
    if (!/^#[0-9A-Fa-f]{6}$/.test(warnaUtama.trim())) {
      setFormError('Warna utama tidak valid');
      return;
    }

    const patch: Partial<StaffSettings> = {};
    if (namaSekolah.trim() !== saved.namaSekolah) patch.namaSekolah = namaSekolah.trim();
    if (warnaUtama.trim() !== saved.warnaUtama) patch.warnaUtama = warnaUtama.trim();
    if (logoSumber !== saved.logoSumber) patch.logoSumber = logoSumber;
    if (logoNilai !== saved.logoNilai) patch.logoNilai = logoNilai;
    if (logoNamaFile !== saved.logoNamaFile) patch.logoNamaFile = logoNamaFile;

    setSaving(true);
    try {
      const updated = await saveStaffSettings(patch);
      setSaved(updated);
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        // ignore
      }
      onSettingsUpdated(updated);
      showToast('Berhasil disimpan');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-xl space-y-5">
        <div className="h-8 w-40 bg-slate-200 rounded-[8px] animate-pulse" />
        <div className="h-72 bg-white rounded-[10px] border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-[10px] border border-slate-200 p-8 text-center space-y-4">
        <p className="text-base font-medium text-[#0F172A]">Gagal memuat</p>
        <button
          type="button"
          onClick={() => void load()}
          className="min-h-[44px] px-5 rounded-[10px] border border-slate-300 text-sm font-medium text-[#0F172A]"
        >
          Coba Lagi
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-bold font-[Poppins]" style={{ color: primaryColor }}>
        Pengaturan
      </h1>

      <form
        onSubmit={handleSave}
        className="bg-white rounded-[10px] border border-slate-200 p-5 lg:p-6 space-y-5"
      >
        <div>
          <label htmlFor="set-school-name" className="block text-sm font-medium text-[#0F172A] mb-1.5">
            Nama Sekolah *
          </label>
          <input
            id="set-school-name"
            type="text"
            value={namaSekolah}
            onChange={(e) => {
              setNamaSekolah(e.target.value);
              if (formError) setFormError('');
            }}
            placeholder="SMPN 1 Bengkalis"
            className="w-full min-h-[48px] px-3.5 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
          />
        </div>

        <div>
          <label htmlFor="set-primary-color" className="block text-sm font-medium text-[#0F172A] mb-1.5">
            Warna Utama *
          </label>
          <div className="flex items-center gap-3">
            <input
              id="set-primary-color"
              type="color"
              value={/^#[0-9A-Fa-f]{6}$/.test(warnaUtama) ? warnaUtama : '#1E3A8A'}
              onChange={(e) => setWarnaUtama(e.target.value.toUpperCase())}
              className="w-12 h-12 rounded-[10px] border border-slate-300 cursor-pointer bg-white p-1"
            />
            <input
              type="text"
              value={warnaUtama}
              onChange={(e) => setWarnaUtama(e.target.value)}
              aria-label="Kode warna"
              className="w-36 min-h-[48px] px-3.5 text-base font-mono rounded-[10px] border border-slate-300 bg-white text-[#0F172A]"
            />
          </div>
        </div>

        <div>
          <span className="block text-sm font-medium text-[#0F172A] mb-1.5">Logo Sekolah</span>
          <ImageSelector
            source={logoSumber}
            value={logoNilai}
            fileName={logoNamaFile}
            onChange={(next) => {
              setLogoSumber(next.logoSumber);
              setLogoNilai(next.logoNilai);
              setLogoNamaFile(next.logoNamaFile);
            }}
          />
        </div>

        {formError && <p className="text-sm font-medium text-red-600">{formError}</p>}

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
