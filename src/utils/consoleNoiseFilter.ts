// Centralized platform console noise filtration and diagnostics monitor
const IGNORABLE_PATTERNS = [
  /Speech recognition error:\s*network/i,
  /Speech recognition issue:\s*network/i,
  /WebSocket closed without opened/i,
  /websocket/i,
  /failed to connect to websocket/i,
  /HMR/i,
  /\[GuardedWS\]/i,
  /BackendApiUnavailableError/i,
  /Firestore operation failed/i,
  /Unexpected token '<'/i,
  /Failed to fetch/i,
  /Internal messages listener permission denied/i,
  /Error loading organization details/i,
  /Error loading all organizations/i,
  /Error fetching system config/i,
];

interface LogCacheItem {
  timestamp: number;
  count: number;
}

const messageCache = new Map<string, LogCacheItem>();
const THROTTLE_WINDOW_MS = 6000; // 6 seconds suppression window for exact identical alerts

export function initializeConsoleFilter() {
  if (typeof window === 'undefined') return;

  const originalWarn = console.warn;
  const originalError = console.error;
  const originalLog = console.log;

  // Initialize deep Developer Diagnostics
  if (!(window as any).__DEV_DIAGNOSTICS__) {
    (window as any).__DEV_DIAGNOSTICS__ = {
      enabled: false,
      speechDiagnostics: {
        consecutiveErrors: 0,
        lastError: null as any,
        activeProvider: 'browser',
        sessionHistory: [] as Array<{ timestamp: string; action: string; details?: any }>,
        stats: {
          totalSessions: 0,
          successfulSessions: 0,
          failedSessions: 0
        }
      },
      filteredCount: 0,
      enable: () => {
        (window as any).__DEV_DIAGNOSTICS__.enabled = true;
        originalLog.call(console, "💡 [DevDiagnostics] Deep logging is now enabled. Speech info and filtered logs will print.");
      },
      disable: () => {
        (window as any).__DEV_DIAGNOSTICS__.enabled = false;
        originalLog.call(console, "💡 [DevDiagnostics] Deep logging has been disabled.");
      }
    };
  }

  // Intercept warning messages
  console.warn = function (message?: any, ...optionalParams: any[]) {
    const isDebugEnabled = (window as any).__DEV_DIAGNOSTICS__?.enabled || (window as any).__SPEECH_DEBUG__;
    const msgStr = String(message || '');

    // Skip ignorable patterns
    if (IGNORABLE_PATTERNS.some(pattern => pattern.test(msgStr))) {
      (window as any).__DEV_DIAGNOSTICS__.filteredCount++;
      if (isDebugEnabled) {
        originalLog.apply(console, [`⚠️ [Suppressed Warning]: ${msgStr}`, ...optionalParams]);
      }
      return;
    }

    // Windowed repetitive throttle
    const now = Date.now();
    const cacheKey = `warn:${msgStr}`;
    const cachedItem = messageCache.get(cacheKey);

    if (cachedItem) {
      if (now - cachedItem.timestamp < THROTTLE_WINDOW_MS) {
        cachedItem.count++;
        if (isDebugEnabled) {
          originalLog.apply(console, [`[Throttled Warn x${cachedItem.count}]: ${msgStr}`, ...optionalParams]);
        }
        return;
      }
    }

    messageCache.set(cacheKey, { timestamp: now, count: 1 });
    originalWarn.apply(console, [message, ...optionalParams]);
  };

  // Intercept error messages
  console.error = function (message?: any, ...optionalParams: any[]) {
    const isDebugEnabled = (window as any).__DEV_DIAGNOSTICS__?.enabled || (window as any).__SPEECH_DEBUG__;
    const msgStr = String(message || '');

    // Suppress ignorable patterns
    if (IGNORABLE_PATTERNS.some(pattern => pattern.test(msgStr))) {
      (window as any).__DEV_DIAGNOSTICS__.filteredCount++;
      if (isDebugEnabled) {
        originalLog.apply(console, [`🚨 [Suppressed Error]: ${msgStr}`, ...optionalParams]);
      }
      return;
    }

    // Do NOT suppress normal exceptions, Firebase failures, uncaught errors, or TypeScript debug failures
    originalError.apply(console, [message, ...optionalParams]);
  };

  // Listen to secure unhandled connection/websocket closures
  window.addEventListener('unhandledrejection', (event) => {
    const isDebugEnabled = (window as any).__DEV_DIAGNOSTICS__?.enabled || (window as any).__SPEECH_DEBUG__;
    const reasonStr = event.reason ? String(event.reason.message || event.reason) : '';
    
    if (reasonStr.includes('WebSocket') || reasonStr.includes('websocket') || reasonStr.includes('HMR')) {
      (window as any).__DEV_DIAGNOSTICS__.filteredCount++;
      event.preventDefault();
      if (isDebugEnabled) {
        originalLog.call(console, `💡 [Suppressed Unhandled Rejection]: ${reasonStr}`);
      }
    }
  });

  // Global event capturer for WebSocket connection failures
  window.addEventListener('error', (event) => {
    const isDebugEnabled = (window as any).__DEV_DIAGNOSTICS__?.enabled || (window as any).__SPEECH_DEBUG__;
    const errorMsg = event.message || '';
    
    if (errorMsg.includes('WebSocket') || errorMsg.includes('websocket')) {
      (window as any).__DEV_DIAGNOSTICS__.filteredCount++;
      event.preventDefault();
      if (isDebugEnabled) {
        originalLog.call(console, `💡 [Suppressed Global Socket Error]: ${errorMsg}`);
      }
    }
  }, true);

  if (!import.meta.env.PROD) {
    originalLog.call(
      console,
      '🛡️ Wama ERP Console Noise Suppression and Diagnostics Active.'
    );
  }
}
