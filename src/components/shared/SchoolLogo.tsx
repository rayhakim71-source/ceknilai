// ATURAN BAKU: lihat designSystem. UI harus selalu minimalis, bersih, dan tanpa teks petunjuk.
import React, { useEffect, useState } from 'react';
import { fetchDriveImage } from '../../services/api';
import type { LogoSource } from '../../types/portal';

interface SchoolLogoProps {
  source: LogoSource;
  value: string;
  alt: string;
  sizeClass?: string;
}

export function SchoolLogo({ source, value, alt, sizeClass = 'w-9 h-9' }: SchoolLogoProps) {
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);

    if (!source || !value) {
      setResolvedSrc(null);
      setLoading(false);
      return;
    }

    if (source === 'tautan') {
      const clean = value.trim();
      if (/^https?:\/\//i.test(clean) || clean.startsWith('data:image/')) {
        setResolvedSrc(clean);
      } else {
        setResolvedSrc(null);
        setFailed(true);
      }
      setLoading(false);
      return;
    }

    if (source === 'drive') {
      setLoading(true);
      fetchDriveImage(value)
        .then((uri) => {
          if (!active) return;
          if (uri) {
            setResolvedSrc(uri);
          } else {
            setResolvedSrc(null);
            setFailed(true);
          }
        })
        .catch(() => {
          if (!active) return;
          setResolvedSrc(null);
          setFailed(true);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [source, value]);

  if (loading) {
    return <div className={`${sizeClass} rounded-[10px] bg-slate-200 animate-pulse shrink-0`} aria-hidden="true" />;
  }

  if (!resolvedSrc || failed) {
    return (
      <div
        className={`${sizeClass} rounded-[10px] bg-slate-100 border border-slate-200 shrink-0`}
        aria-hidden="true"
      />
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} rounded-[10px] object-cover border border-slate-200 bg-white shrink-0`}
    />
  );
}
