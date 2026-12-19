import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Clock,
  ExternalLink,
  Layers,
  Search,
  Server,
  Star,
  WifiOff,
} from 'lucide-react';
import { FloatingOverlay } from './components/FloatingOverlay';
import { HistorySection } from './components/HistorySection';
import { PingTestButton } from './components/PingTestButton';
import { PipGuideSection } from './components/PipGuideSection';
import { ServerCard } from './components/ServerCard';
import { getPingTier, MLBB_SERVERS, REGION_TABS } from './data/mlbbServers';
import { useSystemPiP } from './hooks/useSystemPiP';
import type {
  NavTab,
  PingHistoryEntry,
  PingResult,
  RegionId,
  SortMode,
} from './types/ping';
import { createInitialResult, measureServerPing } from './utils/pingEngine';

const FAVORITES_KEY = 'mlbb_ping_favorites_v1';
const HISTORY_KEY = 'mlbb_ping_history_v1';
const PINNED_KEY = 'mlbb_ping_pinned_v1';

function loadFavorites(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return MLBB_SERVERS.filter((s) => s.isDefaultFavorite).map((s) => s.id);
}

function loadHistory(): PingHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

function loadPinnedServer(): string {
  try {
    const saved = localStorage.getItem(PINNED_KEY);
    if (saved && MLBB_SERVERS.some((s) => s.id === saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'id-jakarta';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('servers');
  const [selectedRegion, setSelectedRegion] = useState<RegionId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('fastest');

  const [results, setResults] = useState<Record<string, PingResult>>(() => {
    const map: Record<string, PingResult> = {};
    MLBB_SERVERS.forEach((s) => {
      map[s.id] = createInitialResult(s.id);
    });
    return map;
  });

  const [favorites, setFavorites] = useState<string[]>(loadFavorites);
  const [history, setHistory] = useState<PingHistoryEntry[]>(loadHistory);
  const [pinnedServerId, setPinnedServerId] = useState<string>(loadPinnedServer);

  const [isScanning, setIsScanning] = useState(false);
  const [progressDone, setProgressDone] = useState(0);
  const [progressTotal, setProgressTotal] = useState(MLBB_SERVERS.length);
  const [autoMonitor, setAutoMonitor] = useState(false);

  const [hudVisible, setHudVisible] = useState(false);
  const [hudMinimized, setHudMinimized] = useState(false);

  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const scanAbortRef = useRef<AbortController | null>(null);
  const resultsRef = useRef(results);
  useEffect(() => {
    resultsRef.current = results;
  }, [results]);

  // Persist user preferences locally
  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
    } catch {
      // ignore
    }
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch {
      // ignore
    }
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem(PINNED_KEY, pinnedServerId);
    } catch {
      // ignore
    }
  }, [pinnedServerId]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const stopScan = useCallback(() => {
    if (scanAbortRef.current) {
      scanAbortRef.current.abort();
      scanAbortRef.current = null;
    }
    setIsScanning(false);
    setResults((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((id) => {
        if (next[id].status === 'testing') {
          next[id] = {
            ...next[id],
            status: next[id].pingMs !== null ? 'online' : 'idle',
          };
        }
      });
      return next;
    });
  }, []);

  const appendHistory = useCallback(
    (mode: PingHistoryEntry['mode'], updatedList: PingResult[]) => {
      const online = updatedList.filter((r) => r.status === 'online' && r.pingMs !== null);
      online.sort((a, b) => (a.pingMs ?? 9999) - (b.pingMs ?? 9999));

      const best = online[0];
      const bestServer = best
        ? MLBB_SERVERS.find((s) => s.id === best.serverId)
        : MLBB_SERVERS.find((s) => s.id === updatedList[0]?.serverId);

      const avg =
        online.length > 0
          ? Math.round(online.reduce((sum, r) => sum + (r.pingMs ?? 0), 0) / online.length)
          : null;

      const entry: PingHistoryEntry = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
        mode,
        bestServerCode: bestServer?.code ?? '--',
        bestServerName: bestServer?.name ?? 'Tidak diketahui',
        bestPingMs: best?.pingMs ?? null,
        avgPingMs: avg,
        onlineCount: online.length,
        totalCount: updatedList.length,
      };

      setHistory((prev) => [entry, ...prev].slice(0, 25));
    },
    []
  );

  const runBatchScan = useCallback(
    async (serversToScan: typeof MLBB_SERVERS, mode: PingHistoryEntry['mode']) => {
      if (serversToScan.length === 0) return;

      if (scanAbortRef.current) {
        scanAbortRef.current.abort();
      }
      const controller = new AbortController();
      scanAbortRef.current = controller;

      setIsScanning(true);
      setProgressDone(0);
      setProgressTotal(serversToScan.length);

      // Mark queued servers as testing cleanly
      setResults((prev) => {
        const next = { ...prev };
        serversToScan.forEach((s) => {
          next[s.id] = { ...next[s.id], status: 'testing' };
        });
        return next;
      });

      const batchResults: PingResult[] = [];
      let completed = 0;
      const concurrency = 4;
      let cursor = 0;

      const worker = async () => {
        while (cursor < serversToScan.length && !controller.signal.aborted) {
          const currentIndex = cursor++;
          const srv = serversToScan[currentIndex];
          const prevHist = resultsRef.current[srv.id]?.history ?? [];

          const res = await measureServerPing(srv, prevHist, {
            samples: mode === 'auto' ? 1 : 3,
            timeoutMs: mode === 'auto' ? 2200 : 2800,
            warmup: mode !== 'auto',
            signal: controller.signal,
          });

          if (controller.signal.aborted) break;

          batchResults.push(res);
          completed++;
          setProgressDone(completed);
          setResults((prev) => ({
            ...prev,
            [srv.id]: res,
          }));
        }
      };

      const workers = Array.from({ length: Math.min(concurrency, serversToScan.length) }, () =>
        worker()
      );
      await Promise.all(workers);

      if (!controller.signal.aborted && batchResults.length > 0 && mode !== 'auto') {
        appendHistory(mode, batchResults);
      }

      if (scanAbortRef.current === controller) {
        scanAbortRef.current = null;
        setIsScanning(false);
      }
    },
    [appendHistory]
  );

  const handleTestSingle = useCallback(
    async (serverId: string) => {
      const srv = MLBB_SERVERS.find((s) => s.id === serverId);
      if (!srv) return;

      setResults((prev) => ({
        ...prev,
        [serverId]: { ...prev[serverId], status: 'testing' },
      }));

      const prevHist = resultsRef.current[serverId]?.history ?? [];
      const res = await measureServerPing(srv, prevHist, {
        samples: 3,
        timeoutMs: 2800,
        warmup: true,
      });

      setResults((prev) => ({
        ...prev,
        [serverId]: res,
      }));
      appendHistory('single', [res]);
    },
    [appendHistory]
  );

  const handleStartMainScan = useCallback(() => {
    const list =
      activeTab === 'favorites'
        ? MLBB_SERVERS.filter((s) => favorites.includes(s.id))
        : selectedRegion === 'all'
        ? MLBB_SERVERS
        : MLBB_SERVERS.filter((s) => s.region === selectedRegion);

    const mode: PingHistoryEntry['mode'] =
      selectedRegion === 'all' && activeTab !== 'favorites' ? 'all' : 'region';
    void runBatchScan(list.length > 0 ? list : MLBB_SERVERS, mode);
  }, [activeTab, favorites, selectedRegion, runBatchScan]);

  // Continuous live monitor loop for pinned & favorite servers (every 6s)
  useEffect(() => {
    if (!autoMonitor) return;
    const targets = MLBB_SERVERS.filter(
      (s) => s.id === pinnedServerId || favorites.includes(s.id)
    ).slice(0, 6);

    const runAuto = () => {
      if (!scanAbortRef.current) {
        void runBatchScan(targets, 'auto');
      }
    };

    runAuto();
    const timer = window.setInterval(runAuto, 6000);
    return () => window.clearInterval(timer);
  }, [autoMonitor, pinnedServerId, favorites, runBatchScan]);

  // Derived stats
  const summaryStats = useMemo(() => {
    const all = Object.values(results);
    const online = all.filter((r) => r.status === 'online' && r.pingMs !== null);
    const tested = all.filter((r) => r.status === 'online' || r.status === 'timeout');
    online.sort((a, b) => (a.pingMs ?? 9999) - (b.pingMs ?? 9999));

    const bestResult = online[0] ?? null;
    const bestServer = bestResult
      ? MLBB_SERVERS.find((s) => s.id === bestResult.serverId) ?? null
      : null;

    const avgPingMs =
      online.length > 0
        ? Math.round(online.reduce((acc, r) => acc + (r.pingMs ?? 0), 0) / online.length)
        : null;

    return {
      bestServer,
      bestPingMs: bestResult?.pingMs ?? null,
      avgPingMs,
      onlineCount: online.length,
      testedCount: tested.length,
      totalCount: MLBB_SERVERS.length,
    };
  }, [results]);

  const topServers = useMemo(() => {
    const pairs = MLBB_SERVERS.map((server) => ({
      server,
      result: results[server.id] ?? createInitialResult(server.id),
    }));
    pairs.sort((a, b) => {
      const aOnline = a.result.status === 'online' && a.result.pingMs !== null;
      const bOnline = b.result.status === 'online' && b.result.pingMs !== null;
      if (aOnline && bOnline) return (a.result.pingMs ?? 9999) - (b.result.pingMs ?? 9999);
      if (aOnline) return -1;
      if (bOnline) return 1;
      const aFav = favorites.includes(a.server.id);
      const bFav = favorites.includes(b.server.id);
      if (aFav !== bFav) return aFav ? -1 : 1;
      return 0;
    });
    return pairs;
  }, [results, favorites]);

  const pinnedServer = useMemo(
    () => MLBB_SERVERS.find((s) => s.id === pinnedServerId) ?? MLBB_SERVERS[0],
    [pinnedServerId]
  );
  const pinnedResult = results[pinnedServer.id] ?? createInitialResult(pinnedServer.id);

  // OS-level Picture-in-Picture hook
  const { pipMode, pipError, setPipError, startSystemPiP, stopPiP } = useSystemPiP({
    pinnedServer,
    pinnedResult,
    topServers,
    isScanning,
    onQuickRetest: () => {
      const quickTargets = topServers.slice(0, 4).map((t) => t.server);
      void runBatchScan(quickTargets, 'region');
    },
  });

  // Filtered & sorted server list for grid
  const visibleServers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = MLBB_SERVERS.filter((s) => {
      if (activeTab === 'favorites' && !favorites.includes(s.id)) return false;
      if (selectedRegion !== 'all' && s.region !== selectedRegion) return false;
      if (q) {
        const hay = `${s.name} ${s.code} ${s.city} ${s.country} ${s.regionLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      const ra = results[a.id];
      const rb = results[b.id];
      if (sortMode === 'name') return a.name.localeCompare(b.name);
      if (sortMode === 'region') {
        const cmp = a.regionLabel.localeCompare(b.regionLabel);
        return cmp !== 0 ? cmp : a.name.localeCompare(b.name);
      }
      if (sortMode === 'stability') {
        const ja = ra?.status === 'online' ? ra.jitterMs ?? 999 : 9999;
        const jb = rb?.status === 'online' ? rb.jitterMs ?? 999 : 9999;
        return ja - jb;
      }
      // fastest (default)
      const pa = ra?.status === 'online' && ra.pingMs !== null ? ra.pingMs : 9999;
      const pb = rb?.status === 'online' && rb.pingMs !== null ? rb.pingMs : 9999;
      if (pa !== pb) return pa - pb;
      return favorites.includes(b.id) ? 1 : favorites.includes(a.id) ? -1 : 0;
    });

    return list;
  }, [activeTab, favorites, selectedRegion, searchQuery, sortMode, results]);

  const handleToggleFavorite = (serverId: string) => {
    setFavorites((prev) =>
      prev.includes(serverId) ? prev.filter((id) => id !== serverId) : [...prev, serverId]
    );
  };

  const handlePinToHud = (serverId: string) => {
    setPinnedServerId(serverId);
    setHudVisible(true);
    setHudMinimized(false);
  };

  const bestTier = getPingTier(
    summaryStats.bestPingMs !== null ? 'online' : 'idle',
    summaryStats.bestPingMs
  );

  const navItems: Array<{ id: NavTab; label: string; icon: typeof Server }> = [
    { id: 'servers', label: 'Semua Server', icon: Server },
    { id: 'favorites', label: 'Favorit', icon: Star },
    { id: 'history', label: 'Riwayat', icon: Clock },
    { id: 'pip', label: 'Mode Melayang', icon: Layers },
  ];

  return (
    <div className="min-h-screen bg-[#0A0D12] text-[#F1F5F9] pb-20 md:pb-12">
      {/* Top Bar Contract: 3 zones — Wordmark | 4 nav links | 1 primary CTA */}
      <header className="sticky top-0 z-30 h-16 bg-[#0A0D12]/90 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('servers')}
            className="font-display text-2xl font-bold tracking-wider text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A623] rounded"
          >
            MLBB SERVER PING
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    isActive
                      ? 'text-[#F8FAFC] border-[#F5A623]'
                      : 'text-[#94A3B8] border-transparent hover:text-[#F1F5F9]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                setHudVisible(true);
                setHudMinimized(false);
              }}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[#F5A623] hover:bg-[#FBBF24] text-[#0A0D12] text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A623] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A0D12]"
            >
              <Layers className="w-3.5 h-3.5" />
              {hudVisible ? 'HUD Aktif' : 'Melayang'}
            </button>
          </div>
        </div>
      </header>

      {/* Offline Banner */}
      {!isOnline && (
        <div className="bg-[#EF4444]/15 border-b border-[#EF4444]/35 px-4 py-2 text-center text-xs font-semibold text-[#FCA5A5] flex items-center justify-center gap-2">
          <WifiOff className="w-3.5 h-3.5" />
          Koneksi internet terputus. Tes ping membutuhkan jaringan aktif.
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 space-y-8">
        {/* Hero Arena Section */}
        <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#11161F]">
          <img
            src="/src/assets/images/hero_gaming_backdrop_1797716550330.jpg"
            alt="Arena jaringan server MLBB"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#0A0D12]/95 via-[#0A0D12]/80 to-[#0A0D12]/65 pointer-events-none"
            aria-hidden="true"
          />

          <div className="relative z-10 p-6 sm:p-10 flex flex-col lg:flex-row items-center justify-between gap-8 lg:gap-12">
            {/* Left Copy & Quick Floating Actions */}
            <div className="flex-1 text-center lg:text-left max-w-xl">
              <p className="text-xs font-semibold text-[#F5A623]">
                {MLBB_SERVERS.length} Server Global · SEA · Asia · Eropa · Amerika
              </p>
              <h1
                className="font-display text-4xl sm:text-5xl lg:text-[56px] font-bold tracking-tight text-[#F8FAFC] leading-[1.02] mt-2"
                style={{ textWrap: 'balance' }}
              >
                Cek Ping Tercepat Sebelum Ranked
              </h1>
              <p className="text-sm sm:text-[15px] text-[#CBD5E1] mt-3 leading-relaxed">
                Uji latensi, jitter, dan packet loss di semua cluster Mobile Legends secara
                real-time. Geser dan minimize Floating HUD agar tetap terlihat di atas aplikasi lain.
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center lg:justify-start gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setHudVisible(true);
                    setHudMinimized(false);
                  }}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#171E2B]/90 hover:bg-[#1E2738] border border-white/[0.14] text-sm font-semibold text-[#F8FAFC] flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Layers className="w-4 h-4 text-[#F5A623]" />
                  Mode Melayang
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (pipMode !== 'none') {
                      void stopPiP();
                    } else {
                      void startSystemPiP();
                    }
                  }}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#171E2B]/90 hover:bg-[#1E2738] border border-white/[0.14] text-sm font-semibold text-[#F8FAFC] flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ExternalLink className="w-4 h-4 text-[#F5A623]" />
                  {pipMode !== 'none' ? 'Tutup PiP' : 'PiP Lintas App'}
                </button>
                <button
                  type="button"
                  onClick={() => setAutoMonitor((v) => !v)}
                  className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                    autoMonitor
                      ? 'bg-[#22C55E]/15 border-[#22C55E]/40 text-[#4ADE80]'
                      : 'bg-[#171E2B]/90 border-white/[0.14] text-[#CBD5E1] hover:text-[#F8FAFC]'
                  }`}
                >
                  <Activity className="w-4 h-4" />
                  {autoMonitor ? 'Auto Monitor ON' : 'Auto 6 Detik'}
                </button>
              </div>
            </div>

            {/* Right Dominant Anchor: Cool Ping Test Button */}
            <PingTestButton
              isScanning={isScanning}
              progressDone={progressDone}
              progressTotal={progressTotal}
              bestPingMs={summaryStats.bestPingMs}
              onStart={handleStartMainScan}
              onStop={stopScan}
            />
          </div>

          {pipError && activeTab !== 'pip' && (
            <div className="relative z-10 px-6 pb-5 sm:px-10">
              <div className="flex items-center justify-between gap-3 text-xs text-[#FDE68A] bg-[#F5A623]/12 border border-[#F5A623]/30 rounded-lg px-3.5 py-2.5">
                <span>{pipError}</span>
                <button
                  type="button"
                  onClick={() => {
                    setPipError(null);
                    setHudVisible(true);
                    setHudMinimized(false);
                  }}
                  className="font-bold underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Buka HUD
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Full-Width 4-Column Summary Strip */}
        <section
          aria-label="Ringkasan hasil ping"
          className="grid grid-cols-2 lg:grid-cols-4 rounded-xl bg-[#11161F] border border-white/[0.08] divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08]"
        >
          <div className="p-4 sm:p-5 border-r lg:border-r-0 border-white/[0.08]">
            <span className="text-xs text-[#94A3B8]">Server Tercepat</span>
            <p className="font-display text-2xl sm:text-3xl font-bold text-[#F8FAFC] mt-1 truncate">
              {summaryStats.bestServer ? summaryStats.bestServer.name : 'Belum Dites'}
            </p>
            <p className={`text-xs font-mono-tabular mt-0.5 ${bestTier.textClass}`}>
              {summaryStats.bestPingMs !== null
                ? `${summaryStats.bestPingMs} ms · ${bestTier.label}`
                : 'Tekan TES PING'}
            </p>
          </div>

          <div className="p-4 sm:p-5">
            <span className="text-xs text-[#94A3B8]">Rata-Rata Ping</span>
            <p className="font-display text-2xl sm:text-3xl font-bold font-mono-tabular text-[#F8FAFC] mt-1">
              {summaryStats.avgPingMs !== null ? `${summaryStats.avgPingMs} ms` : '--'}
            </p>
            <p className="text-xs text-[#64748B] mt-0.5">
              Dari {summaryStats.onlineCount} server aktif
            </p>
          </div>

          <div className="p-4 sm:p-5 border-r lg:border-r-0 border-white/[0.08]">
            <span className="text-xs text-[#94A3B8]">Server Merespons</span>
            <p className="font-display text-2xl sm:text-3xl font-bold font-mono-tabular text-[#F8FAFC] mt-1">
              {summaryStats.onlineCount}/{summaryStats.totalCount}
            </p>
            <p className="text-xs text-[#64748B] mt-0.5">
              {summaryStats.testedCount} sudah diukur
            </p>
          </div>

          <div className="p-4 sm:p-5">
            <span className="text-xs text-[#94A3B8]">Server di HUD</span>
            <p className="font-display text-2xl sm:text-3xl font-bold text-[#F8FAFC] mt-1 truncate">
              {pinnedServer.name}
            </p>
            <p className="text-xs font-mono-tabular text-[#F5A623] mt-0.5">
              {pinnedResult.status === 'online' && pinnedResult.pingMs !== null
                ? `${pinnedResult.pingMs} ms · ${pinnedServer.code}`
                : `${pinnedServer.code} · ${hudVisible ? 'Aktif' : 'Siap'}`}
            </p>
          </div>
        </section>

        {/* Tab Views */}
        {(activeTab === 'servers' || activeTab === 'favorites') && (
          <section className="space-y-5">
            {/* Toolbar: Region Tabs + Search + Sort */}
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
                {REGION_TABS.map((tab) => {
                  const isActive = selectedRegion === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSelectedRegion(tab.id)}
                      className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#F5A623] text-[#0A0D12]'
                          : 'bg-[#11161F] text-[#94A3B8] hover:text-[#F1F5F9] border border-white/[0.08]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari server, negara, atau kode (mis. ID, SG, Tokyo)..."
                    className="w-full min-h-[42px] pl-10 pr-4 rounded-xl bg-[#11161F] border border-white/[0.08] focus:border-[#F5A623]/55 text-sm text-[#F1F5F9] placeholder:text-[#64748B] outline-none transition-colors"
                  />
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <label htmlFor="sort-servers" className="text-xs text-[#94A3B8] whitespace-nowrap">
                    Urutkan:
                  </label>
                  <select
                    id="sort-servers"
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                    className="min-h-[42px] px-3 rounded-xl bg-[#11161F] border border-white/[0.08] focus:border-[#F5A623]/55 text-xs font-semibold text-[#F1F5F9] outline-none cursor-pointer"
                  >
                    <option value="fastest">Ping Tercepat</option>
                    <option value="stability">Jitter Terendah</option>
                    <option value="region">Region</option>
                    <option value="name">Nama A-Z</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Server Blocks Grid */}
            {visibleServers.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#11161F] p-10 text-center">
                <p className="text-base font-semibold text-[#F8FAFC]">
                  {activeTab === 'favorites'
                    ? 'Belum ada server favorit di filter ini'
                    : 'Server tidak ditemukan'}
                </p>
                <p className="text-sm text-[#94A3B8] mt-1">
                  Coba ubah kata kunci pencarian atau pilih filter Semua Region.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedRegion('all');
                    setActiveTab('servers');
                  }}
                  className="mt-4 min-h-[40px] px-4 py-2 rounded-lg bg-[#171E2B] border border-white/[0.12] text-xs font-semibold text-[#F1F5F9] cursor-pointer"
                >
                  Tampilkan Semua Server
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {visibleServers.map((server) => (
                  <ServerCard
                    key={server.id}
                    server={server}
                    result={results[server.id] ?? createInitialResult(server.id)}
                    isFavorite={favorites.includes(server.id)}
                    isPinnedToHud={pinnedServerId === server.id}
                    isBest={
                      summaryStats.bestServer?.id === server.id &&
                      summaryStats.bestPingMs !== null
                    }
                    onTestSingle={(id) => void handleTestSingle(id)}
                    onToggleFavorite={handleToggleFavorite}
                    onPinToHud={handlePinToHud}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === 'history' && (
          <HistorySection
            entries={history}
            onClear={() => setHistory([])}
            onRunScan={handleStartMainScan}
          />
        )}

        {activeTab === 'pip' && (
          <PipGuideSection
            hudVisible={hudVisible}
            pipMode={pipMode}
            pipError={pipError}
            onOpenHud={() => {
              setHudVisible(true);
              setHudMinimized(false);
            }}
            onMinimizeHud={() => {
              setHudVisible(true);
              setHudMinimized(true);
            }}
            onStartSystemPiP={() => void startSystemPiP()}
            onStopSystemPiP={() => void stopPiP()}
          />
        )}
      </main>

      <footer className="max-w-7xl mx-auto px-4 sm:px-6 mt-12 pt-6 border-t border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#64748B]">
        <span>MLBB SERVER PING · Utilitas Tes Latensi Server Global</span>
        <span>Hasil diukur langsung dari koneksi perangkat Anda</span>
      </footer>

      {/* Mobile Bottom Thumb-Zone Navigation Bar (compact h-14) */}
      <nav
        aria-label="Navigasi bawah"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-[#0A0D12]/95 backdrop-blur-md border-t border-white/[0.08] grid grid-cols-4"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                isActive ? 'text-[#F5A623]' : 'text-[#94A3B8]'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" />
              <span className="truncate max-w-[76px]">
                {item.id === 'servers'
                  ? 'Server'
                  : item.id === 'pip'
                  ? 'Melayang'
                  : item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Draggable & Minimizable Floating Overlay HUD */}
      <FloatingOverlay
        visible={hudVisible}
        minimized={hudMinimized}
        pinnedServer={pinnedServer}
        pinnedResult={pinnedResult}
        topServers={topServers}
        isScanning={isScanning}
        autoMonitor={autoMonitor}
        pipMode={pipMode}
        onToggleMinimize={() => setHudMinimized((m) => !m)}
        onClose={() => setHudVisible(false)}
        onRetest={() => {
          const quickTargets = topServers.slice(0, 4).map((t) => t.server);
          void runBatchScan(quickTargets, 'region');
        }}
        onToggleAuto={() => setAutoMonitor((v) => !v)}
        onLaunchSystemPiP={() => {
          if (pipMode !== 'none') {
            void stopPiP();
          } else {
            void startSystemPiP();
          }
        }}
        onSelectPinned={(id) => setPinnedServerId(id)}
      />
    </div>
  );
}
