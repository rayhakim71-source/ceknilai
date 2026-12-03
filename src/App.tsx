// ATURAN BAKU: lihat designSystem. UI harus selalu minimalis, bersih, dan tanpa teks petunjuk.
import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from './components/shared/AppShell';
import { LoginModal } from './components/shared/LoginModal';
import { ToastProvider, useToast } from './components/shared/ToastProvider';
import { DESIGN_SYSTEM } from './constants/designSystem';
import { CekNilaiPage } from './pages/CekNilaiPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { DasborPage } from './pages/admin/DasborPage';
import { ImporPage } from './pages/admin/ImporPage';
import { KataSandiPage } from './pages/admin/KataSandiPage';
import { NilaiPage } from './pages/admin/NilaiPage';
import { RekapPage } from './pages/admin/RekapPage';
import { SiswaPage } from './pages/admin/SiswaPage';
import { UjianPage } from './pages/admin/UjianPage';
import { AkunPage } from './pages/superadmin/AkunPage';
import { FirebasePage } from './pages/superadmin/FirebasePage';
import { LogPage } from './pages/superadmin/LogPage';
import { PengaturanPage } from './pages/superadmin/PengaturanPage';
import { SinkronisasiPage } from './pages/superadmin/SinkronisasiPage';
import {
  checkSession,
  fetchPublicSettings,
  getCachedPublicSettings,
  logoutSession,
} from './services/api';
import type { PublicSettings, UserRole } from './types/portal';

const DEFAULT_PUBLIC_SETTINGS: PublicSettings = {
  namaSekolah: 'SMPN 1 Bengkalis',
  logoSumber: '',
  logoNilai: '',
  logoNamaFile: '',
  warnaUtama: DESIGN_SYSTEM.colors.primary,
  appsScriptUrl: 'https://script.google.com/macros/s/AKfycbzVVTyweBkgV0LoagqbDoYQUeIwR-KxB8Kh8tUR43yQFtEkrPzGTbHG9EiTKItV1ds9qg/exec',
};

const ADMIN_PATHS = new Set([
  '/admin/dasbor',
  '/admin/siswa',
  '/admin/ujian',
  '/admin/nilai',
  '/admin/impor',
  '/admin/rekap',
  '/admin/kata-sandi',
]);

const SUPERADMIN_PATHS = new Set([
  '/admin/pengaturan',
  '/admin/akun',
  '/admin/log',
  '/admin/sinkronisasi',
  '/admin/firebase',
]);

function normalizePath(pathname: string): string {
  if (pathname === '/cek-nilai') return '/';
  return pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
}

function PortalApp() {
  const { showToast } = useToast();

  const [currentPath, setCurrentPath] = useState<string>(() =>
    normalizePath(window.location.pathname)
  );
  const [settings, setSettings] = useState<PublicSettings>(
    () => getCachedPublicSettings() || DEFAULT_PUBLIC_SETTINGS
  );
  const [role, setRole] = useState<UserRole | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [pendingPath, setPendingPath] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() => navigator.onLine);

  const navigate = useCallback((targetPath: string) => {
    const normalized = normalizePath(targetPath);
    if (window.location.pathname !== normalized) {
      window.history.pushState(null, '', normalized);
    }
    setCurrentPath(normalized);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const handlePop = () => {
      setCurrentPath(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchPublicSettings()
      .then((res) => {
        if (active) setSettings(res);
      })
      .catch(() => {});

    checkSession()
      .then((res) => {
        if (active) {
          setRole(res.authenticated ? res.role : null);
        }
      })
      .catch(() => {
        if (active) setRole(null);
      })
      .finally(() => {
        if (active) setAuthChecked(true);
      });

    return () => {
      active = false;
    };
  }, []);

  // Client-side 30-minute inactivity session check
  useEffect(() => {
    if (!role) return;
    let lastActivity = Date.now();

    const bumpActivity = () => {
      lastActivity = Date.now();
    };
    const events = ['click', 'keydown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, bumpActivity, { passive: true }));

    const interval = window.setInterval(() => {
      if (Date.now() - lastActivity > DESIGN_SYSTEM.sessionTimeoutMs) {
        void logoutSession().catch(() => {});
        setRole(null);
        if (currentPath.startsWith('/admin/')) {
          navigate('/');
        }
      }
    }, 30000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, bumpActivity));
      window.clearInterval(interval);
    };
  }, [role, currentPath, navigate]);

  const isAdminRoute = ADMIN_PATHS.has(currentPath) || SUPERADMIN_PATHS.has(currentPath);

  useEffect(() => {
    if (!authChecked) return;
    if (isAdminRoute && !role) {
      setPendingPath(currentPath);
      setLoginOpen(true);
    } else if (SUPERADMIN_PATHS.has(currentPath) && role === 'admin') {
      navigate('/admin/dasbor');
    }
  }, [authChecked, isAdminRoute, role, currentPath, navigate]);

  const handleLoginSuccess = (loggedRole: UserRole) => {
    setRole(loggedRole);
    setLoginOpen(false);
    showToast('Berhasil masuk');
    if (pendingPath) {
      const target =
        SUPERADMIN_PATHS.has(pendingPath) && loggedRole !== 'superadmin'
          ? '/admin/dasbor'
          : pendingPath;
      setPendingPath(null);
      navigate(target);
    } else {
      navigate('/admin/dasbor');
    }
  };

  const handleLogout = async () => {
    await logoutSession().catch(() => {});
    setRole(null);
    showToast('Berhasil keluar');
    if (isAdminRoute) {
      navigate('/');
    }
  };

  const primaryColor = settings.warnaUtama || DESIGN_SYSTEM.colors.primary;

  const renderContent = () => {
    if (currentPath === '/') {
      return <CekNilaiPage primaryColor={primaryColor} appsScriptUrl={settings.appsScriptUrl} />;
    }

    if (isAdminRoute) {
      if (!authChecked) {
        return <div className="h-48 bg-white rounded-[10px] border border-slate-200 animate-pulse" />;
      }
      if (!role) {
        return (
          <div className="max-w-md mx-auto py-12 text-center space-y-4">
            <p className="text-base font-medium text-slate-600">Silakan masuk terlebih dahulu</p>
            <button
              type="button"
              onClick={() => setLoginOpen(true)}
              className="min-h-[48px] px-6 rounded-[10px] bg-[#F59E0B] text-[#0F172A] font-semibold text-base"
            >
              Masuk
            </button>
          </div>
        );
      }

      if (currentPath === '/admin/dasbor') return <DasborPage primaryColor={primaryColor} />;
      if (currentPath === '/admin/siswa') return <SiswaPage primaryColor={primaryColor} />;
      if (currentPath === '/admin/ujian') return <UjianPage primaryColor={primaryColor} />;
      if (currentPath === '/admin/nilai') return <NilaiPage primaryColor={primaryColor} />;
      if (currentPath === '/admin/impor') return <ImporPage primaryColor={primaryColor} />;
      if (currentPath === '/admin/rekap') {
        return <RekapPage primaryColor={primaryColor} schoolName={settings.namaSekolah} />;
      }
      if (currentPath === '/admin/kata-sandi') return <KataSandiPage primaryColor={primaryColor} />;

      if (role === 'superadmin') {
        if (currentPath === '/admin/pengaturan') {
          return (
            <PengaturanPage
              primaryColor={primaryColor}
              onSettingsUpdated={(next) => setSettings(next)}
            />
          );
        }
        if (currentPath === '/admin/akun') return <AkunPage primaryColor={primaryColor} />;
        if (currentPath === '/admin/log') return <LogPage primaryColor={primaryColor} />;
        if (currentPath === '/admin/sinkronisasi') {
          return <SinkronisasiPage primaryColor={primaryColor} />;
        }
        if (currentPath === '/admin/firebase') return <FirebasePage primaryColor={primaryColor} />;
      }

      return <NotFoundPage primaryColor={primaryColor} onGoHome={() => navigate('/')} />;
    }

    return <NotFoundPage primaryColor={primaryColor} onGoHome={() => navigate('/')} />;
  };

  return (
    <AppShell
      settings={settings}
      currentPath={currentPath}
      role={role}
      isOnline={isOnline}
      isAdminRoute={isAdminRoute}
      onNavigate={navigate}
      onOpenLogin={() => setLoginOpen(true)}
      onLogout={() => void handleLogout()}
    >
      {renderContent()}

      <LoginModal
        open={loginOpen}
        onClose={() => {
          setLoginOpen(false);
          if (isAdminRoute && !role) {
            setPendingPath(null);
            navigate('/');
          }
        }}
        onSuccess={handleLoginSuccess}
      />
    </AppShell>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <PortalApp />
    </ToastProvider>
  );
}
