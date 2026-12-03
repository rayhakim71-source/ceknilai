// ATURAN BAKU: lihat designSystem. UI harus selalu minimalis, bersih, dan tanpa teks petunjuk.
import React, { useRef, useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { DESIGN_SYSTEM } from '../../constants/designSystem';
import { deleteSchoolLogoFile, uploadSchoolLogo } from '../../services/api';
import type { LogoSource } from '../../types/portal';
import { SchoolLogo } from './SchoolLogo';

interface ImageSelectorProps {
  source: LogoSource;
  value: string;
  fileName: string;
  onChange: (next: { logoSumber: LogoSource; logoNilai: string; logoNamaFile: string }) => void;
}

async function compressImageToBase64(file: File): Promise<{ mimeType: string; base64Data: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca gambar'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Gagal memuat gambar'));
      img.onload = () => {
        const maxDim = 512;
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Gagal mengolah gambar'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const outputMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const dataUrl = canvas.toDataURL(outputMime, 0.85);
        const base64Data = dataUrl.split(',')[1] || '';
        resolve({ mimeType: outputMime, base64Data });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function ImageSelector({ source, value, fileName, onChange }: ImageSelectorProps) {
  const [tab, setTab] = useState<'unggah' | 'tautan'>(source === 'tautan' ? 'tautan' : 'unggah');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError('');
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setError('Gunakan gambar JPG atau PNG');
      return;
    }
    if (file.size > DESIGN_SYSTEM.uploadLimits.maxBytes) {
      setError('Ukuran maksimal 2 MB');
      return;
    }

    setUploading(true);
    try {
      const compressed = await compressImageToBase64(file);
      const uploaded = await uploadSchoolLogo({
        fileName: file.name,
        mimeType: compressed.mimeType,
        base64Data: compressed.base64Data,
      });
      onChange(uploaded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah');
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = async () => {
    setError('');
    if (source === 'drive' && value) {
      await deleteSchoolLogoFile(value).catch(() => {});
    }
    onChange({ logoSumber: '', logoNilai: '', logoNamaFile: '' });
  };

  return (
    <div className="space-y-3">
      <div className="inline-flex rounded-[10px] border border-slate-200 bg-slate-50 p-1">
        <button
          type="button"
          onClick={() => {
            setTab('unggah');
            setError('');
          }}
          className={`min-h-[40px] px-4 rounded-[8px] text-sm font-medium transition-colors whitespace-nowrap ${
            tab === 'unggah' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600 hover:text-[#0F172A]'
          }`}
        >
          Unggah
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('tautan');
            setError('');
          }}
          className={`min-h-[40px] px-4 rounded-[8px] text-sm font-medium transition-colors whitespace-nowrap ${
            tab === 'tautan' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600 hover:text-[#0F172A]'
          }`}
        >
          Tautan
        </button>
      </div>

      {tab === 'unggah' ? (
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-4 rounded-[10px] border border-slate-300 bg-white text-sm font-medium text-[#0F172A] hover:bg-slate-50 inline-flex items-center gap-2 disabled:opacity-60"
          >
            {uploading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Pilih Gambar</span>
          </button>
        </div>
      ) : (
        <div>
          <input
            type="url"
            value={source === 'tautan' ? value : ''}
            onChange={(e) => {
              setError('');
              onChange({
                logoSumber: e.target.value ? 'tautan' : '',
                logoNilai: e.target.value,
                logoNamaFile: '',
              });
            }}
            placeholder="https://..."
            className="w-full min-h-[48px] px-3.5 text-base rounded-[10px] border border-slate-300 bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
          />
        </div>
      )}

      {error && <p className="text-sm text-red-600 font-medium">{error}</p>}

      <div className="flex items-center gap-3 pt-1">
        <SchoolLogo source={source} value={value} alt="Logo" sizeClass="w-16 h-16" />
        {(value || fileName) && (
          <div className="flex items-center gap-2 min-w-0">
            {fileName && <span className="text-sm text-slate-600 truncate max-w-[160px]">{fileName}</span>}
            <button
              type="button"
              onClick={handleRemove}
              aria-label="Hapus Gambar"
              className="min-h-[44px] px-3 rounded-[10px] border border-red-200 text-red-600 hover:bg-red-50 inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" />
              <span>Hapus Gambar</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
