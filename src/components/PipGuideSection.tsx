import { useState } from 'react';
import {
  Download,
  ExternalLink,
  Layers,
  Minimize2,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { PiPMode } from '../hooks/useSystemPiP';

interface PipGuideSectionProps {
  hudVisible: boolean;
  pipMode: PiPMode;
  pipError: string | null;
  onOpenHud: () => void;
  onMinimizeHud: () => void;
  onStartSystemPiP: () => void;
  onStopSystemPiP: () => void;
}

export function PipGuideSection({
  hudVisible,
  pipMode,
  pipError,
  onOpenHud,
  onMinimizeHud,
  onStartSystemPiP,
  onStopSystemPiP,
}: PipGuideSectionProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSModal, setShowIOSModal] = useState(false);

  return (
    <section className="space-y-6">
      {/* Visual header split with generated world map surface */}
      <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#11161F]">
        <img
          src="/src/assets/images/server_map_surface_1797716551294.jpg"
          alt="Peta jaringan global server MLBB"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#0A0D12]/95 via-[#0A0D12]/80 to-[#0A0D12]/60 pointer-events-none"
          aria-hidden="true"
        />

        <div className="relative z-10 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-xl">
            <p className="text-xs font-semibold text-[#F5A623]">Overlay & Jendela Melayang</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F8FAFC] mt-1 tracking-wide">
              Pantau Ping Melayang Saat Bermain
            </h2>
            <p className="text-sm text-[#CBD5E1] mt-2 leading-relaxed">
              Aktifkan Floating HUD yang bisa digeser dan di-minimize ke gelembung kecil, atau buka
              jendela Picture-in-Picture agar tetap melayang di atas aplikasi lain.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={pipMode !== 'none' ? onStopSystemPiP : onStartSystemPiP}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#F5A623] hover:bg-[#FBBF24] text-[#0A0D12] text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4" />
              {pipMode !== 'none' ? 'Tutup Jendela PiP' : 'Melayang di Atas App'}
            </button>

            <button
              type="button"
              onClick={hudVisible ? onMinimizeHud : onOpenHud}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#171E2B] hover:bg-[#1E2738] border border-white/[0.12] text-[#F1F5F9] text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              {hudVisible ? <Minimize2 className="w-4 h-4" /> : <Layers className="w-4 h-4" />}
              {hudVisible ? 'Minimize ke Bubble' : 'Buka Floating HUD'}
            </button>
          </div>
        </div>

        {pipError && (
          <div className="relative z-10 px-6 pb-5 sm:px-8">
            <p className="text-xs text-[#FDE68A] bg-[#F5A623]/12 border border-[#F5A623]/30 rounded-lg px-3.5 py-2.5">
              {pipError}
            </p>
          </div>
        )}
      </div>

      {/* Three concise mode explanations */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl p-5 bg-[#11161F] border border-white/[0.08] flex flex-col justify-between gap-4">
          <div>
            <div className="w-10 h-10 rounded-lg bg-[#171E2B] border border-white/[0.08] flex items-center justify-center text-[#F5A623] mb-4">
              <Layers className="w-5 h-5" />
            </div>
            <h3 className="text-base font-semibold text-[#F8FAFC]">
              1. Floating HUD (Geser & Minimize)
            </h3>
            <p className="text-sm text-[#94A3B8] mt-1.5 leading-relaxed">
              Muncul langsung di layar aplikasi, bebas digeser ke sudut layar, dan dapat diperkecil
              menjadi gelembung ping mini dengan tombol minimize.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenHud}
            className="w-full min-h-[40px] px-4 py-2 rounded-lg bg-[#171E2B] hover:bg-[#1E2738] border border-white/[0.08] text-xs font-semibold text-[#F1F5F9] cursor-pointer transition-colors"
          >
            Aktifkan Floating HUD
          </button>
        </div>

        <div className="rounded-xl p-5 bg-[#11161F] border border-white/[0.08] flex flex-col justify-between gap-4">
          <div>
            <div className="w-10 h-10 rounded-lg bg-[#171E2B] border border-white/[0.08] flex items-center justify-center text-[#F5A623] mb-4">
              <ExternalLink className="w-5 h-5" />
            </div>
            <h3 className="text-base font-semibold text-[#F8FAFC]">
              2. Picture-in-Picture (Lintas App)
            </h3>
            <p className="text-sm text-[#94A3B8] mt-1.5 leading-relaxed">
              Menggunakan Document PiP di Chrome/Edge desktop serta Video Canvas PiP untuk Android
              dan Safari agar angka ping tetap melayang saat membuka game.
            </p>
          </div>
          <button
            type="button"
            onClick={pipMode !== 'none' ? onStopSystemPiP : onStartSystemPiP}
            className="w-full min-h-[40px] px-4 py-2 rounded-lg bg-[#171E2B] hover:bg-[#1E2738] border border-white/[0.08] text-xs font-semibold text-[#F1F5F9] cursor-pointer transition-colors"
          >
            {pipMode !== 'none' ? 'Hentikan PiP' : 'Luncurkan PiP'}
          </button>
        </div>

        <div className="rounded-xl p-5 bg-[#11161F] border border-white/[0.08] flex flex-col justify-between gap-4">
          <div>
            <div className="w-10 h-10 rounded-lg bg-[#171E2B] border border-white/[0.08] flex items-center justify-center text-[#F5A623] mb-4">
              <Smartphone className="w-5 h-5" />
            </div>
            <h3 className="text-base font-semibold text-[#F8FAFC]">
              3. Install Seperti APK di HP
            </h3>
            <p className="text-sm text-[#94A3B8] mt-1.5 leading-relaxed">
              {isInstalled
                ? 'Aplikasi sudah terpasang di layar utama perangkat Anda dan siap dibuka kapan saja.'
                : 'Pasang MLBB SERVER PING ke layar utama HP Android atau iPhone agar berjalan layar penuh seperti aplikasi native.'}
            </p>
          </div>
          {isInstalled ? (
            <span className="w-full min-h-[40px] px-4 py-2 rounded-lg bg-[#22C55E]/12 border border-[#22C55E]/30 text-xs font-semibold text-[#4ADE80] flex items-center justify-center">
              Sudah Terpasang
            </span>
          ) : isInstallable ? (
            <button
              type="button"
              onClick={install}
              className="w-full min-h-[40px] px-4 py-2 rounded-lg bg-[#F5A623] hover:bg-[#FBBF24] text-xs font-bold text-[#0A0D12] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Install Sekarang
            </button>
          ) : isIOS ? (
            <button
              type="button"
              onClick={() => setShowIOSModal(true)}
              className="w-full min-h-[40px] px-4 py-2 rounded-lg bg-[#171E2B] hover:bg-[#1E2738] border border-white/[0.08] text-xs font-semibold text-[#F1F5F9] cursor-pointer transition-colors"
            >
              Cara Install di iPhone
            </button>
          ) : (
            <span className="w-full min-h-[40px] px-4 py-2 rounded-lg bg-[#171E2B] border border-white/[0.08] text-xs text-[#94A3B8] flex items-center justify-center text-center">
              Gunakan menu browser → Tambah ke Layar Utama
            </span>
          )}
        </div>
      </div>

      {/* Note about browser latency accuracy */}
      <div className="rounded-xl p-4 bg-[#11161F] border border-white/[0.08] text-xs text-[#94A3B8] leading-relaxed">
        Pengukuran menggunakan request HTTP real-time langsung dari perangkat Anda ke endpoint
        gateway cloud setiap region MLBB (mengukur RTT, jitter, dan packet loss secara langsung).
        Angka ping di dalam match dapat berbeda beberapa milidetik karena protokol UDP dan routing
        ISP seluler atau Wi-Fi.
      </div>

      {/* iOS Safari install instruction modal */}
      {showIOSModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#11161F] border border-white/[0.12] p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#F8FAFC]">Install di iPhone / iPad</h3>
              <button
                type="button"
                onClick={() => setShowIOSModal(false)}
                aria-label="Tutup"
                className="w-8 h-8 rounded-lg hover:bg-white/[0.08] flex items-center justify-center text-[#94A3B8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="mt-4 space-y-2.5 text-sm text-[#CBD5E1] list-decimal list-inside">
              <li>Buka aplikasi ini menggunakan browser Safari.</li>
              <li>Ketuk tombol Bagikan (Share) di bagian bawah layar.</li>
              <li>Pilih menu Tambah ke Layar Utama (Add to Home Screen).</li>
              <li>Ketuk Tambah agar ikon MLBB SERVER PING muncul.</li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSModal(false)}
              className="mt-5 w-full min-h-[42px] rounded-xl bg-[#F5A623] text-[#0A0D12] text-sm font-bold cursor-pointer"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
