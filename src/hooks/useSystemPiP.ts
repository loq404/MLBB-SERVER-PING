import { useCallback, useEffect, useRef, useState } from 'react';
import { getPingTier } from '../data/mlbbServers';
import type { PingResult, ServerNode } from '../types/ping';
import { extractHostname, getNativeOverlayPlugin } from '../utils/nativeOverlay';

export type PiPMode = 'none' | 'document' | 'video' | 'native';

interface DocPiPWindow extends Window {
  document: Document;
  addEventListener: Window['addEventListener'];
  resizeTo: (w: number, h: number) => void;
  close: () => void;
}

interface UseSystemPiPOptions {
  pinnedServer: ServerNode;
  pinnedResult: PingResult;
  topServers: Array<{ server: ServerNode; result: PingResult }>;
  isScanning: boolean;
  onQuickRetest: () => void;
}

export function useSystemPiP({
  pinnedServer,
  pinnedResult,
  topServers,
  isScanning,
  onQuickRetest,
}: UseSystemPiPOptions) {
  const [pipMode, setPipMode] = useState<PiPMode>('none');
  const [pipError, setPipError] = useState<string | null>(null);
  const [docMinimized, setDocMinimized] = useState(false);

  const docPipRef = useRef<DocPiPWindow | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const onQuickRetestRef = useRef(onQuickRetest);
  const docMinimizedRef = useRef(docMinimized);

  useEffect(() => {
    onQuickRetestRef.current = onQuickRetest;
  }, [onQuickRetest]);

  useEffect(() => {
    docMinimizedRef.current = docMinimized;
  }, [docMinimized]);

  useEffect(() => {
    const nativePlugin = getNativeOverlayPlugin();
    if (!nativePlugin) return;
    nativePlugin
      .getStatus()
      .then((s) => {
        if (s.running) setPipMode('native');
      })
      .catch(() => {
        // Ignore bridge error
      });
  }, []);

  const stopPiP = useCallback(async () => {
    const nativePlugin = getNativeOverlayPlugin();
    if (nativePlugin) {
      try {
        await nativePlugin.stopOverlay();
      } catch {
        // Ignore native stop error
      }
    }

    try {
      if (docPipRef.current && !docPipRef.current.closed) {
        docPipRef.current.close();
      }
      docPipRef.current = null;
    } catch {
      // Ignore close error
    }

    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      }
    } catch {
      // Ignore exit error
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setPipMode('none');
  }, []);

  // Paint live HUD canvas for Video PiP fallback (Android Chrome / Safari / Desktop)
  const paintCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const tier = getPingTier(pinnedResult.status, pinnedResult.pingMs);

    // Background obsidian panel
    ctx.fillStyle = '#0A0D12';
    ctx.fillRect(0, 0, w, h);

    // Subtle border frame
    ctx.strokeStyle = 'rgba(245, 166, 35, 0.45)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);

    // Top bar brand
    ctx.fillStyle = '#F5A623';
    ctx.font = 'bold 20px "Barlow Condensed", sans-serif';
    ctx.fillText('MLBB SERVER PING', 22, 34);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(isScanning ? 'SCANNING...' : 'LIVE HUD', w - 22, 33);
    ctx.textAlign = 'left';

    // Divider
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(22, 48);
    ctx.lineTo(w - 22, 48);
    ctx.stroke();

    // Main pinned server code + ping
    ctx.fillStyle = '#F1F5F9';
    ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(pinnedServer.name, 22, 86);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 15px "JetBrains Mono", monospace';
    ctx.fillText(`${pinnedServer.code} · ${pinnedServer.city}`, 22, 110);

    // Big ping readout
    const pingText =
      pinnedResult.status === 'online' && pinnedResult.pingMs !== null
        ? `${pinnedResult.pingMs} ms`
        : pinnedResult.status === 'timeout'
        ? 'RTO'
        : pinnedResult.status === 'testing'
        ? '...'
        : '-- ms';

    ctx.fillStyle = tier.colorHex;
    ctx.font = '700 58px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(pingText, w - 22, 102);

    ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(tier.label.toUpperCase(), w - 22, 124);
    ctx.textAlign = 'left';

    // Signal bars
    const barHeights = [8, 14, 20, 26];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i < tier.barCount ? tier.colorHex : 'rgba(255,255,255,0.14)';
      ctx.fillRect(22 + i * 11, 148 - barHeights[i], 7, barHeights[i]);
    }

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '600 15px "JetBrains Mono", monospace';
    const jitterText = pinnedResult.jitterMs !== null ? `${pinnedResult.jitterMs}ms` : '--';
    ctx.fillText(`JITTER: ${jitterText}   LOSS: ${pinnedResult.lossPct}%`, 80, 145);

    // Compact top 3 comparison rows
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(22, 166);
    ctx.lineTo(w - 22, 166);
    ctx.stroke();

    const rows = topServers.slice(0, 3);
    rows.forEach((item, idx) => {
      const y = 196 + idx * 28;
      const t = getPingTier(item.result.status, item.result.pingMs);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '600 16px "JetBrains Mono", monospace';
      ctx.fillText(item.server.code, 22, y);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 15px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(item.server.name.slice(0, 18), 112, y);

      ctx.fillStyle = t.colorHex;
      ctx.font = '700 16px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      const val =
        item.result.status === 'online' && item.result.pingMs !== null
          ? `${item.result.pingMs} ms`
          : item.result.status === 'timeout'
          ? 'RTO'
          : '--';
      ctx.fillText(val, w - 22, y);
      ctx.textAlign = 'left';
    });
  }, [pinnedServer, pinnedResult, topServers, isScanning]);

  // Render Document PiP DOM content safely using DOM APIs (no raw innerHTML injection)
  const renderDocPiP = useCallback(
    (win: DocPiPWindow) => {
      const doc = win.document;
      const root = doc.getElementById('mlbb-pip-root');
      if (!root) return;

      const tier = getPingTier(pinnedResult.status, pinnedResult.pingMs);
      const minimized = docMinimizedRef.current;

      root.textContent = '';

      const wrap = doc.createElement('div');
      wrap.className = minimized ? 'pip-wrap pip-min' : 'pip-wrap';

      const header = doc.createElement('div');
      header.className = 'pip-header';

      const brand = doc.createElement('span');
      brand.className = 'pip-brand';
      brand.textContent = minimized ? pinnedServer.code : 'MLBB SERVER PING';
      header.appendChild(brand);

      const controls = doc.createElement('div');
      controls.className = 'pip-controls';

      const minBtn = doc.createElement('button');
      minBtn.className = 'pip-btn';
      minBtn.textContent = minimized ? 'Perbesar' : 'Minimize';
      minBtn.onclick = () => {
        const next = !docMinimizedRef.current;
        docMinimizedRef.current = next;
        setDocMinimized(next);
        try {
          win.resizeTo(next ? 240 : 320, next ? 120 : 310);
        } catch {
          // Some browsers restrict resizeTo
        }
        renderDocPiP(win);
      };
      controls.appendChild(minBtn);

      const testBtn = doc.createElement('button');
      testBtn.className = 'pip-btn pip-btn-gold';
      testBtn.textContent = isScanning ? '...' : 'Tes';
      testBtn.disabled = isScanning;
      testBtn.onclick = () => onQuickRetestRef.current();
      controls.appendChild(testBtn);

      header.appendChild(controls);
      wrap.appendChild(header);

      const hero = doc.createElement('div');
      hero.className = 'pip-hero';

      const heroLeft = doc.createElement('div');
      const sName = doc.createElement('div');
      sName.className = 'pip-name';
      sName.textContent = minimized ? tier.label : pinnedServer.name;
      heroLeft.appendChild(sName);

      if (!minimized) {
        const sSub = doc.createElement('div');
        sSub.className = 'pip-sub';
        sSub.textContent = `${pinnedServer.code} · Jitter ${
          pinnedResult.jitterMs !== null ? `${pinnedResult.jitterMs}ms` : '--'
        } · Loss ${pinnedResult.lossPct}%`;
        heroLeft.appendChild(sSub);
      }

      const heroRight = doc.createElement('div');
      heroRight.className = 'pip-ping';
      heroRight.style.color = tier.colorHex;
      heroRight.textContent =
        pinnedResult.status === 'online' && pinnedResult.pingMs !== null
          ? `${pinnedResult.pingMs} ms`
          : pinnedResult.status === 'timeout'
          ? 'RTO'
          : pinnedResult.status === 'testing'
          ? '...'
          : '--';

      hero.appendChild(heroLeft);
      hero.appendChild(heroRight);
      wrap.appendChild(hero);

      if (!minimized) {
        const list = doc.createElement('div');
        list.className = 'pip-list';
        topServers.slice(0, 4).forEach(({ server, result }) => {
          const row = doc.createElement('div');
          row.className = 'pip-row';
          const rt = getPingTier(result.status, result.pingMs);

          const left = doc.createElement('span');
          left.textContent = `${server.code} · ${server.name}`;

          const right = doc.createElement('span');
          right.className = 'pip-row-val';
          right.style.color = rt.colorHex;
          right.textContent =
            result.status === 'online' && result.pingMs !== null
              ? `${result.pingMs} ms`
              : result.status === 'timeout'
              ? 'RTO'
              : '--';

          row.appendChild(left);
          row.appendChild(right);
          list.appendChild(row);
        });
        wrap.appendChild(list);
      }

      root.appendChild(wrap);
    },
    [pinnedServer, pinnedResult, topServers, isScanning]
  );

  // Sync open PiP windows whenever ping state changes
  useEffect(() => {
    if (pipMode === 'document' && docPipRef.current && !docPipRef.current.closed) {
      renderDocPiP(docPipRef.current);
    }
    if (pipMode === 'video') {
      paintCanvas();
    }
  }, [pipMode, renderDocPiP, paintCanvas]);

  const startSystemPiP = useCallback(async (): Promise<boolean> => {
    setPipError(null);

    // 0. Native Android APK Overlay (SYSTEM_ALERT_WINDOW) — floats over Home Screen & Mobile Legends!
    const nativePlugin = getNativeOverlayPlugin();
    if (nativePlugin) {
      try {
        const res = await nativePlugin.startOverlay({
          serverCode: pinnedServer.code,
          serverName: pinnedServer.name,
          serverHost: extractHostname(pinnedServer.probeUrl),
          minimized: true,
        });
        if (res.needsPermission) {
          setPipError(
            'Aktifkan izin "Tampilkan di atas aplikasi lain" untuk MLBB SERVER PING di Pengaturan HP, lalu kembali dan tekan tombol ini lagi.'
          );
          return false;
        }
        if (res.started) {
          setPipMode('native');
          return true;
        }
      } catch {
        setPipError(
          'Gagal membuka overlay sistem Android. Pastikan izin "Tampilkan di atas aplikasi lain" sudah aktif.'
        );
        return false;
      }
    }

    // 1. Try Document Picture-in-Picture API (best true interactive always-on-top window on desktop)
    const docPiPApi = (
      window as unknown as {
        documentPictureInPicture?: {
          requestWindow: (opts: { width: number; height: number }) => Promise<DocPiPWindow>;
        };
      }
    ).documentPictureInPicture;

    if (docPiPApi) {
      try {
        const win = await docPiPApi.requestWindow({ width: 320, height: 310 });
        docPipRef.current = win;
        setDocMinimized(false);
        docMinimizedRef.current = false;

        const style = win.document.createElement('style');
        style.textContent = `
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body { background: #0A0D12; color: #F1F5F9; font-family: system-ui, -apple-system, sans-serif; }
          .pip-wrap { padding: 12px; display: flex; flex-direction: column; gap: 10px; min-height: 100vh; border: 1px solid rgba(245,166,35,0.35); }
          .pip-min { gap: 6px; padding: 10px 12px; }
          .pip-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
          .pip-brand { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; color: #F5A623; }
          .pip-controls { display: flex; gap: 6px; }
          .pip-btn { background: #171E2B; color: #E2E8F0; border: 1px solid rgba(255,255,255,0.12); border-radius: 6px; padding: 4px 8px; font-size: 11px; font-weight: 600; cursor: pointer; }
          .pip-btn-gold { background: #F5A623; color: #0A0D12; border-color: #F5A623; }
          .pip-hero { display: flex; align-items: center; justify-content: space-between; padding: 10px 12px; background: #11161F; border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; }
          .pip-name { font-size: 14px; font-weight: 700; color: #F8FAFC; }
          .pip-sub { font-size: 11px; color: #94A3B8; margin-top: 2px; font-variant-numeric: tabular-nums; }
          .pip-ping { font-size: 24px; font-weight: 800; font-family: ui-monospace, SFMono-Regular, monospace; font-variant-numeric: tabular-nums; }
          .pip-list { display: flex; flex-direction: column; gap: 6px; margin-top: 2px; }
          .pip-row { display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: #CBD5E1; padding: 6px 8px; background: #11161F; border-radius: 6px; border: 1px solid rgba(255,255,255,0.05); }
          .pip-row-val { font-family: ui-monospace, SFMono-Regular, monospace; font-weight: 700; font-variant-numeric: tabular-nums; }
        `;
        win.document.head.appendChild(style);

        const root = win.document.createElement('div');
        root.id = 'mlbb-pip-root';
        win.document.body.appendChild(root);

        win.addEventListener('pagehide', () => {
          docPipRef.current = null;
          setPipMode('none');
        });

        setPipMode('document');
        renderDocPiP(win);
        return true;
      } catch {
        // Fall through to canvas video PiP
      }
    }

    // 2. Try Canvas Video Picture-in-Picture (works on Android Chrome & Safari!)
    try {
      if (!canvasRef.current) {
        const c = document.createElement('canvas');
        c.width = 480;
        c.height = 276;
        canvasRef.current = c;
      }
      if (!videoRef.current) {
        const v = document.createElement('video');
        v.muted = true;
        v.playsInline = true;
        v.autoplay = true;
        v.style.position = 'fixed';
        v.style.width = '1px';
        v.style.height = '1px';
        v.style.opacity = '0';
        v.style.pointerEvents = 'none';
        v.addEventListener('leavepictureinpicture', () => {
          setPipMode('none');
        });
        document.body.appendChild(v);
        videoRef.current = v;
      }

      paintCanvas();

      const captureFn = canvasRef.current.captureStream;
      if (!captureFn || !document.pictureInPictureEnabled) {
        setPipError(
          'Browser ini membatasi jendela PiP sistem. Gunakan Mode Melayang Dalam Aplikasi atau buka di tab baru / Chrome.'
        );
        return false;
      }

      const stream = canvasRef.current.captureStream(2);
      streamRef.current = stream;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      await videoRef.current.requestPictureInPicture();
      setPipMode('video');
      return true;
    } catch {
      setPipError(
        'Izin PiP sistem diblokir oleh frame pratinjau. Overlay melayang dalam aplikasi tetap aktif & bisa di-minimize.'
      );
      return false;
    }
  }, [paintCanvas, renderDocPiP, pinnedServer]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (docPipRef.current && !docPipRef.current.closed) {
        docPipRef.current.close();
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (videoRef.current && videoRef.current.parentNode) {
        videoRef.current.parentNode.removeChild(videoRef.current);
      }
    };
  }, []);

  return {
    pipMode,
    pipError,
    setPipError,
    startSystemPiP,
    stopPiP,
  };
}
