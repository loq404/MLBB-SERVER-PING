export type RegionId = 'all' | 'sea' | 'east-south-asia' | 'oceania-me' | 'europe' | 'americas';

export type PingTier = 'idle' | 'testing' | 'good' | 'mid' | 'bad' | 'timeout';

export type SortMode = 'fastest' | 'region' | 'name' | 'stability';

export type NavTab = 'servers' | 'favorites' | 'history' | 'pip';

export interface ServerNode {
  id: string;
  code: string;
  name: string;
  city: string;
  country: string;
  countryCode: string;
  region: Exclude<RegionId, 'all'>;
  regionLabel: string;
  probeUrl: string;
  gatewayLabel: string;
  note: string;
  serverType: 'Original' | 'Cross-Region' | 'Gateway';
  recommended?: boolean;
  isDefaultFavorite?: boolean;
}

export interface PingResult {
  serverId: string;
  status: 'idle' | 'testing' | 'online' | 'timeout';
  pingMs: number | null;
  minMs: number | null;
  maxMs: number | null;
  jitterMs: number | null;
  lossPct: number;
  samples: number[];
  history: number[];
  testedAt: number | null;
  errorLabel?: string;
}

export interface PingHistoryEntry {
  id: string;
  timestamp: number;
  mode: 'all' | 'region' | 'single' | 'auto';
  bestServerCode: string;
  bestServerName: string;
  bestPingMs: number | null;
  avgPingMs: number | null;
  onlineCount: number;
  totalCount: number;
}
