// ATURAN BAKU: lihat designSystem. UI harus selalu minimalis, bersih, dan tanpa teks petunjuk.
import React, { useEffect, useState } from 'react';
import { ChevronDown, Menu } from 'lucide-react';
import type { PublicSettings, UserRole } from '../../types/portal';
import { SchoolLogo } from './SchoolLogo';

export interface NavItem {
  path: string;
  label: string;
}

export const ADMIN_NAV_ITEMS: NavItem[] = [
  { path: '/admin/dasbor', label: 'Dasbor' },
  { path: '/admin/siswa', label: 'Siswa' },
  { path: '/admin/ujian', label: 'Ujian' },
  { path: '/admin/nilai', label: 'Nilai' },
  { path: '/admin/impor', label: 'Impor' },
  { path: '/admin/rekap', label: 'Rekap' },
  { path: '/admin/kata-sandi', label: 'Kata Sandi' },
];

export const SUPERADMIN_NAV_ITEMS: NavItem[] = [
  { path: '/admin/pengaturan', label: 'Pengaturan' },
  { path: '/admin/akun', label: 'Akun' },
  { path: '/admin/log', label: 'Log' },
  { path: '/admin/sinkronisasi', label: 'Sinkronisasi' },
  { path: '/admin/firebase', label: 'Firebase' },
];

interface AppShellProps {
  settings: PublicSettings;
  currentPath: string;
  role: UserRole | null;
  isOnline: boolean;
  isAdminRoute: boolean;
  onNavigate: (path: string) => void;
  onOpenLogin: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export function AppShell({
  settings,
  currentPath,
  role,
  isOnline,
  isAdminRoute,
  onNavigate,
  onOpenLogin,
  onLogout,
  children,
}: AppShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [adminGroupOpen, setAdminGroupOpen] = useState(true);
  const [superGroupOpen, setSuperGroupOpen] = useState(true);

  useEffect(() => {
    setSidebarOpen(false);
  }, [currentPath]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [sidebarOpen]);

  const primaryColor = settings.warnaUtama || '#1E3A8A';

  const handleNavClick = (path: string) => {
    setSidebarOpen(false);
    onNavigate(path);
  };

  const isPathActive = (path: string) => {
    if (path === '/') return currentPath === '/' || currentPath === '/cek-nilai';
    return currentPath === path;
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Header: Pada HP hanya logo dan nama sekolah tanpa tombol menu atau hamburger */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 no-print">
        <div className="max-w-7xl mx-auto px-4 lg:px-6 h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => handleNavClick('/')}
            className="flex items-center gap-3 min-w-0 text-left focus:outline-none"
          >
            <SchoolLogo
              source={settings.logoSumber}
              value={settings.logoNilai}
              alt={settings.namaSekolah}
              sizeClass="w-9 h-9"
            />
            <span className="font-semibold text-base lg:text-lg text-[#0F172A] truncate font-[Poppins]">
              {settings.namaSekolah || 'SMPN 1 Bengkalis'}
            </span>
          </button>

          <div className="flex items-center gap-6 shrink-0">
            {!isOnline && (
              <span className="text-xs font-medium text-red-600">Offline</span>
            )}

            {/* Desktop Top Nav */}
            <nav className="hidden lg:flex items-center gap-6" aria-label="Menu utama">
              <button
                type="button"
                onClick={() => handleNavClick('/')}
                className={`min-h-[44px] text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isPathActive('/')
                    ? 'font-semibold underline underline-offset-8 decoration-2'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
                style={isPathActive('/') ? { color: primaryColor } : undefined}
              >
                Cek Nilai
              </button>

              {role ? (
                <button
                  type="button"
                  onClick={() => handleNavClick('/admin/dasbor')}
                  className={`min-h-[44px] text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isAdminRoute
                      ? 'font-semibold underline underline-offset-8 decoration-2'
                      : 'text-slate-600 hover:text-[#0F172A]'
                  }`}
                  style={isAdminRoute ? { color: primaryColor } : undefined}
                >
                  Dasbor
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="min-h-[44px] text-sm font-medium text-slate-600 hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0"
                >
                  Masuk
                </button>
              )}
            </nav>
          </div>
        </div>
      </header>

      {/* Tombol pembuka sidebar tersembunyi di HP (25x120px di tepi kiri tengah layar) */}
      <button
        type="button"
        onClick={() => setSidebarOpen(true)}
        aria-label="Buka menu"
        className="fixed left-0 top-1/2 -translate-y-1/2 z-40 w-[25px] h-[120px] rounded-r-[10px] flex items-center justify-center text-white shadow-md lg:hidden no-print transition-opacity hover:opacity-100"
        style={{
          backgroundColor: primaryColor,
          opacity: 0.9,
        }}
      >
        <Menu className="w-4 h-4" />
      </button>

      {/* Sidebar Tersembunyi Mobile */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-slate-900/50 backdrop-blur-[2px] no-print"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSidebarOpen(false);
          }}
        >
          <aside
            className="w-[280px] max-w-[calc(100vw-48px)] h-full bg-white shadow-2xl flex flex-col overflow-y-auto py-4 px-3"
            aria-label="Menu navigasi"
          >
            <div className="px-3 pb-3 mb-2 border-b border-slate-200 flex items-center gap-3">
              <SchoolLogo
                source={settings.logoSumber}
                value={settings.logoNilai}
                alt={settings.namaSekolah}
                sizeClass="w-8 h-8"
              />
              <span className="font-semibold text-base text-[#0F172A] truncate font-[Poppins]">
                {settings.namaSekolah || 'SMPN 1 Bengkalis'}
              </span>
            </div>

            <nav className="flex-1 flex flex-col gap-1">
              <button
                type="button"
                onClick={() => handleNavClick('/')}
                className={`w-full min-h-[48px] px-3 rounded-[10px] text-left text-base transition-colors ${
                  isPathActive('/')
                    ? 'font-semibold text-white'
                    : 'text-[#0F172A] hover:bg-slate-100'
                }`}
                style={isPathActive('/') ? { backgroundColor: primaryColor } : undefined}
              >
                Cek Nilai
              </button>

              {!role && (
                <button
                  type="button"
                  onClick={() => {
                    setSidebarOpen(false);
                    onOpenLogin();
                  }}
                  className="w-full min-h-[48px] px-3 rounded-[10px] text-left text-base text-[#0F172A] hover:bg-slate-100 transition-colors"
                >
                  Masuk
                </button>
              )}

              {role && (
                <>
                  {!isAdminRoute ? (
                    <button
                      type="button"
                      onClick={() => handleNavClick('/admin/dasbor')}
                      className="w-full min-h-[48px] px-3 rounded-[10px] text-left text-base text-[#0F172A] hover:bg-slate-100 transition-colors"
                    >
                      Dasbor
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setAdminGroupOpen((prev) => !prev)}
                        className="w-full min-h-[48px] px-3 rounded-[10px] flex items-center justify-between text-left text-base font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        <span>Admin</span>
                        <ChevronDown
                          className={`w-4 h-4 transition-transform ${adminGroupOpen ? 'rotate-180' : ''}`}
                        />
                      </button>

                      {adminGroupOpen && (
                        <div className="flex flex-col gap-1 pl-2">
                          {ADMIN_NAV_ITEMS.map((item) => {
                            const active = isPathActive(item.path);
                            return (
                              <button
                                key={item.path}
                                type="button"
                                onClick={() => handleNavClick(item.path)}
                                className={`w-full min-h-[48px] px-3 rounded-[10px] text-left text-base transition-colors ${
                                  active ? 'font-semibold text-white' : 'text-[#0F172A] hover:bg-slate-100'
                                }`}
                                style={active ? { backgroundColor: primaryColor } : undefined}
                              >
                                {item.label}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {role === 'superadmin' && (
                        <>
                          <button
                            type="button"
                            onClick={() => setSuperGroupOpen((prev) => !prev)}
                            className="w-full min-h-[48px] px-3 mt-1 rounded-[10px] flex items-center justify-between text-left text-base font-semibold text-slate-600 hover:bg-slate-50"
                          >
                            <span>Superadmin</span>
                            <ChevronDown
                              className={`w-4 h-4 transition-transform ${superGroupOpen ? 'rotate-180' : ''}`}
                            />
                          </button>

                          {superGroupOpen && (
                            <div className="flex flex-col gap-1 pl-2">
                              {SUPERADMIN_NAV_ITEMS.map((item) => {
                                const active = isPathActive(item.path);
                                return (
                                  <button
                                    key={item.path}
                                    type="button"
                                    onClick={() => handleNavClick(item.path)}
                                    className={`w-full min-h-[48px] px-3 rounded-[10px] text-left text-base transition-colors ${
                                      active ? 'font-semibold text-white' : 'text-[#0F172A] hover:bg-slate-100'
                                    }`}
                                    style={active ? { backgroundColor: primaryColor } : undefined}
                                  >
                                    {item.label}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </>
                      )}
                    </>
                  )}

                  <div className="mt-auto pt-3 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => {
                        setSidebarOpen(false);
                        onLogout();
                      }}
                      className="w-full min-h-[48px] px-3 rounded-[10px] text-left text-base font-medium text-red-600 hover:bg-red-50 transition-colors"
                    >
                      Keluar
                    </button>
                  </div>
                </>
              )}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Layout */}
      {isAdminRoute && role ? (
        <div className="flex-1 max-w-7xl w-full mx-auto flex">
          {/* Desktop Admin Sidebar */}
          <aside className="hidden lg:flex w-[240px] shrink-0 flex-col border-r border-slate-200 bg-white py-5 px-3 gap-1 no-print">
            {ADMIN_NAV_ITEMS.map((item) => {
              const active = isPathActive(item.path);
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => handleNavClick(item.path)}
                  className={`w-full min-h-[44px] px-3.5 rounded-[10px] text-left text-sm font-medium transition-colors ${
                    active ? 'text-white font-semibold' : 'text-[#0F172A] hover:bg-slate-100'
                  }`}
                  style={active ? { backgroundColor: primaryColor } : undefined}
                >
                  {item.label}
                </button>
              );
            })}

            {role === 'superadmin' && (
              <>
                <div className="my-2 border-t border-slate-200" />
                {SUPERADMIN_NAV_ITEMS.map((item) => {
                  const active = isPathActive(item.path);
                  return (
                    <button
                      key={item.path}
                      type="button"
                      onClick={() => handleNavClick(item.path)}
                      className={`w-full min-h-[44px] px-3.5 rounded-[10px] text-left text-sm font-medium transition-colors ${
                        active ? 'text-white font-semibold' : 'text-[#0F172A] hover:bg-slate-100'
                      }`}
                      style={active ? { backgroundColor: primaryColor } : undefined}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </>
            )}

            <div className="mt-auto pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={onLogout}
                className="w-full min-h-[44px] px-3.5 rounded-[10px] text-left text-sm font-medium text-red-600 hover:bg-red-50 transition-colors"
              >
                Keluar
              </button>
            </div>
          </aside>

          <main className="flex-1 min-w-0 p-4 lg:p-8 print-container">{children}</main>
        </div>
      ) : (
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 lg:px-6 py-6 lg:py-10 print-container">
          {children}
        </main>
      )}
    </div>
  );
}
