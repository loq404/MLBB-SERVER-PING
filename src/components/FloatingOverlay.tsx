import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ExternalLink,
  GripHorizontal,
  Maximize2,
  Minimize2,
  RefreshCw,
  X,
} from 'lucide-react';
import { getPingTier } from '../data/mlbbServers';
import type { PiPMode } from '../hooks/useSystemPiP';
import type { PingResult, ServerNode } from '../types/ping';
import { SignalBars } from './SignalBars';

interface FloatingOverlayProps {
  visible: boolean;
  minimized: boolean;
  pinnedServer: ServerNode;
  pinnedResult: PingResult;
  topServers: Array<{ server: ServerNode; result: PingResult }>;
  isScanning: boolean;
  autoMonitor: boolean;
  pipMode: PiPMode;
  onToggleMinimize: () => void;
  onClose: () => void;
  onRetest: () => void;
  onToggleAuto: () => void;
  onLaunchSystemPiP: () => void;
  onSelectPinned: (serverId: string) => void;
}

export function FloatingOverlay({
  visible,
  minimized,
  pinnedServer,
  pinnedResult,
  topServers,
  isScanning,
  autoMonitor,
  pipMode,
  onToggleMinimize,
  onClose,
  onRetest,
  onToggleAuto,
  onLaunchSystemPiP,
  onSelectPinned,
}: FloatingOverlayProps) {
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    const startX = typeof window !== 'undefined' ? Math.max(16, window.innerWidth - 316) : 24;
    const startY = typeof window !== 'undefined' ? Math.max(76, window.innerHeight - 360) : 120;
    return { x: startX, y: startY };
  });
  const [isDragging, setIsDragging] = useState(false);

  const dragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Clamp position inside viewport when window resizes or panel toggles minimize
  useEffect(() => {
    const clamp = () => {
      const el = containerRef.current;
      const w = el ? el.offsetWidth : minimized ? 156 : 292;
      const h = el ? el.offsetHeight : minimized ? 56 : 310;
      setPos((prev) => ({
        x: Math.min(Math.max(10, prev.x), Math.max(10, window.innerWidth - w - 10)),
        y: Math.min(Math.max(10, prev.y), Math.max(10, window.innerHeight - h - 10)),
      }));
    };
    clamp();
    window.addEventListener('resize', clamp);
    return () => window.removeEventListener('resize', clamp);
  }, [minimized, visible]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Allow buttons inside header to receive normal clicks
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    dragOffsetRef.current = {
      dx: e.clientX - pos.x,
      dy: e.clientY - pos.y,
    };
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const el = containerRef.current;
    const w = el ? el.offsetWidth : minimized ? 156 : 292;
    const h = el ? el.offsetHeight : minimized ? 56 : 310;
    const nextX = Math.min(
      Math.max(10, e.clientX - dragOffsetRef.current.dx),
      Math.max(10, window.innerWidth - w - 10)
    );
    const nextY = Math.min(
      Math.max(10, e.clientY - dragOffsetRef.current.dy),
      Math.max(10, window.innerHeight - h - 10)
    );
    setPos({ x: nextX, y: nextY });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  if (!visible) return null;

  const tier = getPingTier(pinnedResult.status, pinnedResult.pingMs);
  const pingDisplay =
    pinnedResult.status === 'online' && pinnedResult.pingMs !== null
      ? `${pinnedResult.pingMs}`
      : pinnedResult.status === 'timeout'
      ? 'RTO'
      : pinnedResult.status === 'testing'
      ? '...'
      : '--';

  // Minimized floating draggable bubble
  if (minimized) {
    return (
      <div
        ref={containerRef}
        style={{ transform: `translate3d(${pos.x}px, ${pos.y}px, 0)` }}
        className={`fixed top-0 left-0 z-50 select-none touch-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        role="region"
        aria-label="Overlay Ping Minimized"
      >
        <div className="flex items-center gap-2.5 pl-3 pr-1.5 py-1.5 rounded-full bg-[#0E131B]/95 backdrop-blur-md border border-[#F5A623]/45 shadow-[0_14px_34px_rgba(0,0,0,0.65)]">
          <SignalBars activeBars={tier.barCount} colorHex={tier.colorHex} size="sm" />
          <div className="flex items-baseline gap-1 pr-1">
            <span
              className="font-mono-tabular text-base font-bold leading-none"
              style={{ color: pinnedResult.status === 'online' ? tier.colorHex : '#F1F5F9' }}
            >
              {pingDisplay}
            </span>
            {pinnedResult.status === 'online' && (
              <span className="text-[10px] font-medium text-[#94A3B8]">ms</span>
            )}
          </div>
          <span className="text-[10px] font-mono-tabular text-[#94A3B8] border-l border-white/10 pl-2">
            {pinnedServer.countryCode}
          </span>
          <button
            type="button"
            onClick={onToggleMinimize}
            aria-label="Perbesar Floating HUD"
            title="Perbesar"
            className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-[#F5A623]/20 text-[#F1F5F9] flex items-center justify-center transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  // Expanded floating draggable HUD card
  return (
    <div
      ref={containerRef}
      style={{ transform: `translate3d(${pos.x}px, ${pos.y}px, 0)` }}
      className="fixed top-0 left-0 z-50 w-[292px] rounded-xl bg-[#0D121A]/95 backdrop-blur-xl border border-[#F5A623]/40 shadow-[0_20px_56px_rgba(0,0,0,0.75)] overflow-hidden"
      role="region"
      aria-label="Floating Ping HUD"
    >
      {/* Drag Handle Top Bar */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`flex items-center justify-between gap-2 px-3 py-2.5 bg-[#141B26] border-b border-white/[0.08] select-none touch-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal className="w-4 h-4 text-[#94A3B8] shrink-0" />
          <span className="font-display text-sm font-bold tracking-wider text-[#F5A623] truncate">
            FLOATING HUD
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onLaunchSystemPiP}
            aria-label="Melayang di atas aplikasi lain (PiP)"
            title="PiP di Atas Aplikasi Lain"
            className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
              pipMode !== 'none'
                ? 'bg-[#F5A623] text-[#0A0D12]'
                : 'text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-white/[0.08]'
            }`}
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleMinimize}
            aria-label="Minimize ke gelembung"
            title="Minimize"
            className="w-7 h-7 rounded-md text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-white/[0.08] flex items-center justify-center transition-colors cursor-pointer"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Floating HUD"
            title="Tutup"
            className="w-7 h-7 rounded-md text-[#94A3B8] hover:text-[#F87171] hover:bg-white/[0.08] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Pinned Server Readout */}
      <div className="p-3.5">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/[0.07]">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#F1F5F9] truncate">{pinnedServer.name}</p>
            <p className="text-[11px] text-[#94A3B8] font-mono-tabular mt-0.5">
              {pinnedServer.code} · {tier.label}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <SignalBars activeBars={tier.barCount} colorHex={tier.colorHex} size="sm" />
            <div className="text-right">
              <span
                className="font-display text-3xl font-bold leading-none font-mono-tabular"
                style={{ color: pinnedResult.status === 'online' ? tier.colorHex : '#CBD5E1' }}
              >
                {pingDisplay}
              </span>
              {pinnedResult.status === 'online' && (
                <span className="text-[10px] text-[#94A3B8] ml-0.5">ms</span>
              )}
            </div>
          </div>
        </div>

        {/* Quick Top 4 Server Rows */}
        <div className="mt-2.5 flex flex-col gap-1">
          {topServers.slice(0, 4).map(({ server, result }) => {
            const rt = getPingTier(result.status, result.pingMs);
            const active = server.id === pinnedServer.id;
            return (
              <button
                key={server.id}
                type="button"
                onClick={() => onSelectPinned(server.id)}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#F5A623]/12 text-[#FDE68A]'
                    : 'hover:bg-white/[0.05] text-[#CBD5E1]'
                }`}
              >
                <span className="truncate font-medium">
                  <span className="font-mono-tabular text-[#94A3B8] mr-1.5">{server.countryCode}</span>
                  {server.name}
                </span>
                <span
                  className="font-mono-tabular font-semibold shrink-0"
                  style={{ color: result.status === 'online' ? rt.colorHex : '#94A3B8' }}
                >
                  {result.status === 'online' && result.pingMs !== null
                    ? `${result.pingMs} ms`
                    : result.status === 'timeout'
                    ? 'RTO'
                    : '--'}
                </span>
              </button>
            );
          })}
        </div>

        {/* Controls */}
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={onRetest}
            disabled={isScanning}
            className="flex-1 min-h-[36px] px-3 py-1.5 rounded-lg bg-[#F5A623] hover:bg-[#FBBF24] text-[#0A0D12] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
            {isScanning ? 'Mengukur' : 'Tes Ulang'}
          </button>
          <button
            type="button"
            onClick={onToggleAuto}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              autoMonitor
                ? 'bg-[#22C55E]/15 border-[#22C55E]/40 text-[#4ADE80]'
                : 'bg-[#171E2B] border-white/[0.1] text-[#CBD5E1] hover:border-white/[0.22]'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            {autoMonitor ? 'Auto ON' : 'Auto 6d'}
          </button>
        </div>
      </div>
    </div>
  );
}
