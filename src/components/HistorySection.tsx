import { Clock, Trash2 } from 'lucide-react';
import { getPingTier } from '../data/mlbbServers';
import type { PingHistoryEntry } from '../types/ping';

interface HistorySectionProps {
  entries: PingHistoryEntry[];
  onClear: () => void;
  onRunScan: () => void;
}

function formatTime(ts: number): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(ts));
}

const MODE_LABELS: Record<PingHistoryEntry['mode'], string> = {
  all: 'Semua Server',
  region: 'Filter Region',
  single: 'Tes Tunggal',
  auto: 'Auto Monitor',
};

export function HistorySection({ entries, onClear, onRunScan }: HistorySectionProps) {
  if (entries.length === 0) {
    return (
      <section className="rounded-2xl border border-white/[0.08] bg-[#11161F] p-10 flex flex-col items-center justify-center text-center">
        <div className="w-12 h-12 rounded-xl bg-[#171E2B] border border-white/[0.08] flex items-center justify-center text-[#94A3B8] mb-4">
          <Clock className="w-5 h-5" />
        </div>
        <h2 className="text-lg font-semibold text-[#F8FAFC]">Belum Ada Riwayat Tes</h2>
        <p className="text-sm text-[#94A3B8] mt-1.5 max-w-md">
          Jalankan tes ping untuk menyimpan log perbandingan server terbaik, rata-rata latensi, dan
          tingkat respons jaringan Anda.
        </p>
        <button
          type="button"
          onClick={onRunScan}
          className="mt-5 min-h-[42px] px-5 py-2.5 rounded-xl bg-[#F5A623] hover:bg-[#FBBF24] text-[#0A0D12] text-sm font-bold cursor-pointer transition-colors"
        >
          Mulai Tes Pertama
        </button>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-white/[0.08] bg-[#11161F] overflow-hidden">
      <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-white/[0.08]">
        <div>
          <h2 className="text-lg font-semibold text-[#F8FAFC]">Riwayat Pengujian</h2>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Menyimpan {entries.length} hasil scan terakhir secara lokal di perangkat ini.
          </p>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#171E2B] hover:bg-[#EF4444]/15 border border-white/[0.08] hover:border-[#EF4444]/35 text-xs font-semibold text-[#CBD5E1] hover:text-[#F87171] flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Hapus Log
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[620px]">
          <thead>
            <tr className="border-b border-white/[0.06] text-xs font-semibold text-[#94A3B8]">
              <th className="px-5 py-3">Waktu</th>
              <th className="px-5 py-3">Mode</th>
              <th className="px-5 py-3">Server Terbaik</th>
              <th className="px-5 py-3 text-right">Ping Terbaik</th>
              <th className="px-5 py-3 text-right">Rata-rata</th>
              <th className="px-5 py-3 text-right">Respons</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05] text-sm">
            {entries.map((entry) => {
              const tier = getPingTier(
                entry.bestPingMs !== null ? 'online' : 'timeout',
                entry.bestPingMs
              );
              return (
                <tr key={entry.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="px-5 py-3.5 font-mono-tabular text-xs text-[#CBD5E1] whitespace-nowrap">
                    {formatTime(entry.timestamp)}
                  </td>
                  <td className="px-5 py-3.5 text-xs text-[#94A3B8] whitespace-nowrap">
                    {MODE_LABELS[entry.mode]}
                  </td>
                  <td className="px-5 py-3.5 font-medium text-[#F1F5F9]">
                    <span className="font-mono-tabular text-[#94A3B8] mr-1.5 text-xs">
                      {entry.bestServerCode}
                    </span>
                    {entry.bestServerName}
                  </td>
                  <td
                    className="px-5 py-3.5 text-right font-mono-tabular font-semibold whitespace-nowrap"
                    style={{ color: tier.colorHex }}
                  >
                    {entry.bestPingMs !== null ? `${entry.bestPingMs} ms` : 'RTO'}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono-tabular text-[#CBD5E1] whitespace-nowrap">
                    {entry.avgPingMs !== null ? `${entry.avgPingMs} ms` : '--'}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono-tabular text-[#94A3B8] whitespace-nowrap">
                    {entry.onlineCount}/{entry.totalCount}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
