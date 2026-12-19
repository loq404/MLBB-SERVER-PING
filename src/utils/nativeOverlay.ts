interface NativeFloatingPlugin {
  getStatus: () => Promise<{ available: boolean; hasPermission: boolean; running: boolean }>;
  requestPermission: () => Promise<{ hasPermission: boolean; openedSettings: boolean }>;
  startOverlay: (options: {
    serverCode: string;
    serverName: string;
    serverHost: string;
    minimized?: boolean;
  }) => Promise<{ started: boolean; needsPermission: boolean }>;
  stopOverlay: () => Promise<{ stopped: boolean }>;
}

interface CapacitorWindow {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      FloatingPing?: NativeFloatingPlugin;
    };
  };
}

export function getNativeOverlayPlugin(): NativeFloatingPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as CapacitorWindow).Capacitor;
  if (cap?.isNativePlatform?.() && cap.Plugins?.FloatingPing) {
    return cap.Plugins.FloatingPing;
  }
  return null;
}

export function extractHostname(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return 'dynamodb.ap-southeast-3.amazonaws.com';
  }
}
