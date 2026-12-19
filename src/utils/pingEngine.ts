import type { PingResult, ServerNode } from '../types/ping';

export function createInitialResult(serverId: string): PingResult {
  return {
    serverId,
    status: 'idle',
    pingMs: null,
    minMs: null,
    maxMs: null,
    jitterMs: null,
    lossPct: 0,
    samples: [],
    history: [],
    testedAt: null,
  };
}

function appendCacheBuster(url: string, idx: number): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_t=${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
}

async function singleHttpProbe(
  url: string,
  timeoutMs: number,
  parentSignal?: AbortSignal,
  index = 0
): Promise<number | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  const onParentAbort = () => controller.abort();
  if (parentSignal) {
    if (parentSignal.aborted) {
      window.clearTimeout(timer);
      return null;
    }
    parentSignal.addEventListener('abort', onParentAbort, { once: true });
  }

  const probeUrl = appendCacheBuster(url, index);
  const start = performance.now();

  try {
    await fetch(probeUrl, {
      method: 'GET',
      mode: 'no-cors',
      cache: 'no-store',
      credentials: 'omit',
      signal: controller.signal,
    });
    const elapsed = performance.now() - start;
    return Math.max(1, Math.round(elapsed));
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
    if (parentSignal) {
      parentSignal.removeEventListener('abort', onParentAbort);
    }
  }
}

export async function measureServerPing(
  server: ServerNode,
  previousHistory: number[],
  options: {
    samples?: number;
    timeoutMs?: number;
    warmup?: boolean;
    signal?: AbortSignal;
  } = {}
): Promise<PingResult> {
  const { samples = 3, timeoutMs = 2800, warmup = true, signal } = options;

  // Quick warm-up to establish DNS + TCP/TLS keep-alive before measuring real RTT
  if (warmup && !signal?.aborted) {
    await singleHttpProbe(server.probeUrl, timeoutMs, signal, 0);
  }

  const collected: number[] = [];
  let failed = 0;

  for (let i = 1; i <= samples; i++) {
    if (signal?.aborted) {
      break;
    }
    const rtt = await singleHttpProbe(server.probeUrl, timeoutMs, signal, i);
    if (rtt === null) {
      failed++;
    } else {
      collected.push(rtt);
    }
  }

  if (collected.length === 0) {
    return {
      serverId: server.id,
      status: 'timeout',
      pingMs: null,
      minMs: null,
      maxMs: null,
      jitterMs: null,
      lossPct: 100,
      samples: [],
      history: previousHistory,
      testedAt: Date.now(),
      errorLabel: 'Tidak merespons / RTO',
    };
  }

  const minMs = Math.min(...collected);
  const maxMs = Math.max(...collected);
  const avgMs = Math.round(collected.reduce((acc, v) => acc + v, 0) / collected.length);

  let jitterMs = 0;
  if (collected.length > 1) {
    let diffSum = 0;
    for (let i = 1; i < collected.length; i++) {
      diffSum += Math.abs(collected[i] - collected[i - 1]);
    }
    jitterMs = Math.round(diffSum / (collected.length - 1));
  }

  const totalAttempts = collected.length + failed;
  const lossPct = Math.round((failed / totalAttempts) * 100);
  const nextHistory = [...previousHistory, avgMs].slice(-14);

  return {
    serverId: server.id,
    status: 'online',
    pingMs: avgMs,
    minMs,
    maxMs,
    jitterMs,
    lossPct,
    samples: collected,
    history: nextHistory,
    testedAt: Date.now(),
  };
}
