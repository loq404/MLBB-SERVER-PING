import { Layers, RefreshCw, Star } from 'lucide-react';
import { getPingTier } from '../data/mlbbServers';
import type { PingResult, ServerNode } from '../types/ping';
import { PingSparkline, SignalBars } from './SignalBars';

interface ServerCardProps {
  server: ServerNode;
  result: PingResult;
  isFavorite: boolean;
  isPinnedToHud: boolean;
  isBest: boolean;
  onTestSingle: (serverId: string) => void;
  onToggleFavorite: (serverId: string) => void;
  onPinToHud: (serverId: string) => void;
}

export function ServerCard({
  server,
  result,
  isFavorite,
  isPinnedToHud,
  isBest,
  onTestSingle,
  onToggleFavorite,
  onPinToHud,
}: ServerCardProps) {
  const tier = getPingTier(result.status, result.pingMs);
  const isTesting = result.status === 'testing';

  return (
    <article
      className={`group flex flex-col justify-between rounded-xl p-4 sm:p-5 bg-[#11161F] border transition-colors duration-150 ${
        isPinnedToHud
          ? 'border-[#F5A623]/45'
          : isBest
          ? 'border-[#22C55E]/40'
          : 'border-white/[0.08] hover:border-white/[0.18]'
      }`}
    >
      {/* Top row: Country code, title, favorite button */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-[#171E2B] border border-white/[0.08] flex items-center justify-center shrink-0">
            <span className="font-mono-tabular text-xs font-bold tracking-wider text-[#F1F5F9]">
              {server.countryCode}
            </span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-[15px] font-semibold text-[#F1F5F9] truncate">
                {server.name}
              </h3>
              {isBest && (
                <span className="text-[11px] font-semibold text-[#4ADE80] shrink-0 whitespace-nowrap">
                  Tercepat
                </span>
              )}
            </div>
            <p className="text-xs text-[#94A3B8] truncate mt-0.5">
              {server.code} · {server.city} · {server.serverType}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onToggleFavorite(server.id)}
          aria-label={isFavorite ? `Hapus ${server.name} dari favorit` : `Simpan ${server.name} ke favorit`}
          className={`min-w-[40px] min-h-[40px] -m-1.5 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A623] ${
            isFavorite
              ? 'text-[#F5A623] hover:bg-[#F5A623]/10'
              : 'text-[#64748B] hover:text-[#E2E8F0] hover:bg-white/[0.06]'
          }`}
        >
          <Star className={`w-4 h-4 ${isFavorite ? 'fill-[#F5A623]' : ''}`} />
        </button>
      </div>

      {/* Main Ping Metric Row */}
      <div className="mt-4 flex items-end justify-between gap-3">
        <div className="flex items-baseline gap-1.5">
          <span
            className="font-display text-4xl font-bold leading-none font-mono-tabular"
            style={{
              color:
                result.status === 'online'
                  ? tier.colorHex
                  : result.status === 'testing'
                  ? '#FBBF24'
                  : '#CBD5E1',
            }}
          >
            {result.status === 'online' && result.pingMs !== null
              ? result.pingMs
              : result.status === 'timeout'
              ? 'RTO'
              : result.status === 'testing'
              ? '...'
              : '--'}
          </span>
          {result.status === 'online' && (
            <span className="text-xs font-medium text-[#94A3B8]">ms</span>
          )}
        </div>

        <div className="flex flex-col items-end gap-1">
          <SignalBars activeBars={tier.barCount} colorHex={tier.colorHex} />
          <span className={`text-xs font-semibold ${tier.textClass}`}>
            {tier.label}
          </span>
        </div>
      </div>

      {/* Mini sparkline trend */}
      <div className="mt-3">
        <PingSparkline values={result.history} colorHex={tier.colorHex} height={26} />
      </div>

      {/* Technical metrics: clean unboxed tabular strip */}
      <div className="mt-3 pt-3 border-t border-white/[0.06] grid grid-cols-3 gap-2 text-xs">
        <div>
          <span className="block text-[#64748B]">Min/Max</span>
          <span className="font-mono-tabular font-semibold text-[#E2E8F0]">
            {result.minMs !== null && result.maxMs !== null
              ? `${result.minMs}/${result.maxMs}`
              : '--'}
          </span>
        </div>
        <div>
          <span className="block text-[#64748B]">Jitter</span>
          <span className="font-mono-tabular font-semibold text-[#E2E8F0]">
            {result.jitterMs !== null ? `${result.jitterMs} ms` : '--'}
          </span>
        </div>
        <div className="text-right">
          <span className="block text-[#64748B]">Loss</span>
          <span
            className={`font-mono-tabular font-semibold ${
              result.status === 'idle'
                ? 'text-[#E2E8F0]'
                : result.lossPct === 0
                ? 'text-[#4ADE80]'
                : result.lossPct < 50
                ? 'text-[#FBBF24]'
                : 'text-[#F87171]'
            }`}
          >
            {result.status === 'idle' ? '--' : `${result.lossPct}%`}
          </span>
        </div>
      </div>

      {/* Footer actions */}
      <div className="mt-4 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onTestSingle(server.id)}
          disabled={isTesting}
          className="flex-1 min-h-[40px] px-3 py-2 rounded-lg bg-[#171E2B] hover:bg-[#1E2738] border border-white/[0.08] hover:border-white/[0.16] text-xs font-semibold text-[#F1F5F9] flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A623]"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin text-[#F5A623]' : ''}`} />
          {isTesting ? 'Mengukur' : 'Tes Server'}
        </button>
        <button
          type="button"
          onClick={() => onPinToHud(server.id)}
          aria-label={`Tampilkan ${server.name} di overlay melayang`}
          title="Pantau di Floating HUD"
          className={`min-h-[40px] px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A623] ${
            isPinnedToHud
              ? 'bg-[#F5A623]/15 border-[#F5A623]/45 text-[#FBBF24]'
              : 'bg-transparent border-white/[0.08] text-[#94A3B8] hover:text-[#F1F5F9] hover:border-white/[0.18]'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          {isPinnedToHud ? 'Di HUD' : 'Pantau'}
        </button>
      </div>
    </article>
  );
}
