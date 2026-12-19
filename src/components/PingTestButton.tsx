import { Radar, Square } from 'lucide-react';

interface PingTestButtonProps {
  isScanning: boolean;
  progressDone: number;
  progressTotal: number;
  bestPingMs: number | null;
  onStart: () => void;
  onStop: () => void;
}

export function PingTestButton({
  isScanning,
  progressDone,
  progressTotal,
  bestPingMs,
  onStart,
  onStop,
}: PingTestButtonProps) {
  const handleClick = () => {
    if (isScanning) {
      onStop();
    } else {
      onStart();
    }
  };

  return (
    <div className="flex flex-col items-center justify-center shrink-0">
      <div className="relative flex items-center justify-center w-52 h-52 sm:w-56 sm:h-56">
        {/* Outer static tactical scale ring */}
        <svg
          viewBox="0 0 220 220"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <circle
            cx="110"
            cy="110"
            r="104"
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="1"
            strokeDasharray="4 6"
          />
          <circle
            cx="110"
            cy="110"
            r="92"
            fill="none"
            stroke={isScanning ? 'rgba(245,166,35,0.35)' : 'rgba(245,166,35,0.18)'}
            strokeWidth="1.5"
          />
        </svg>

        {/* Active radar sweep arc when scanning */}
        {isScanning && (
          <>
            <span
              className="absolute inset-5 rounded-full border border-[#F5A623]/45 animate-ping-wave pointer-events-none"
              aria-hidden="true"
            />
            <div
              className="absolute inset-[14px] rounded-full animate-radar-sweep pointer-events-none"
              style={{
                background:
                  'conic-gradient(from 0deg, rgba(245,166,35,0.42) 0deg, rgba(245,166,35,0.08) 55deg, transparent 90deg, transparent 360deg)',
                WebkitMask:
                  'radial-gradient(farthest-side, transparent calc(100% - 10px), #000 calc(100% - 9px))',
                mask:
                  'radial-gradient(farthest-side, transparent calc(100% - 10px), #000 calc(100% - 9px))',
              }}
              aria-hidden="true"
            />
          </>
        )}

        {/* Primary tactile trigger button */}
        <button
          type="button"
          onClick={handleClick}
          aria-label={isScanning ? 'Hentikan tes ping' : 'Mulai tes semua server'}
          className={`group relative z-10 w-36 h-36 sm:w-40 sm:h-40 rounded-full flex flex-col items-center justify-center gap-1.5 border transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A623] focus-visible:ring-offset-4 focus-visible:ring-offset-[#0A0D12] active:scale-[0.96] ${
            isScanning
              ? 'bg-[#171E2B] border-[#F5A623] shadow-[0_0_40px_rgba(245,166,35,0.22)]'
              : 'bg-gradient-to-b from-[#FBBF24] via-[#F5A623] to-[#D97706] border-[#FDE68A]/50 text-[#0A0D12] shadow-[0_12px_36px_rgba(245,166,35,0.28)] hover:shadow-[0_16px_44px_rgba(245,166,35,0.42)] hover:scale-[1.03]'
          }`}
        >
          {isScanning ? (
            <>
              <Square className="w-5 h-5 text-[#FBBF24] fill-[#FBBF24]/25" strokeWidth={2.2} />
              <span className="font-display text-2xl font-bold tracking-wider text-white leading-none">
                STOP TES
              </span>
              <span className="font-mono-tabular text-xs font-semibold text-[#FBBF24] mt-0.5">
                {progressDone}/{progressTotal} server
              </span>
            </>
          ) : (
            <>
              <Radar
                className="w-7 h-7 text-[#0A0D12] transition-transform duration-200 group-hover:rotate-12"
                strokeWidth={2.2}
              />
              <span className="font-display text-[28px] font-bold tracking-wide text-[#0A0D12] leading-none">
                TES PING
              </span>
              <span className="text-[11px] font-bold text-[#0A0D12]/80 tracking-wide">
                {bestPingMs !== null ? `Terbaik ${bestPingMs} ms` : 'Semua Server'}
              </span>
            </>
          )}
        </button>
      </div>

      {/* Quiet status caption below button */}
      <p className="mt-2 text-xs text-[#94A3B8] text-center">
        {isScanning
          ? 'Sedang mengukur latensi, jitter & packet loss...'
          : 'Ketuk tombol untuk scan semua cluster MLBB'}
      </p>
    </div>
  );
}
