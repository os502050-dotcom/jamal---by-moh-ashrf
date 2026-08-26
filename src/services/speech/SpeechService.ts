import { toast } from 'sonner';

export interface SpeechProvider {
  id: string;
  name: string;
  isSupported(): boolean;
  start(options: {
    onResult: (text: string) => void;
    onListeningStateChange: (listening: boolean) => void;
    onError?: (error: string) => void;
  }): { stop: () => void; abort: () => void } | null;
}

// Global state
let activeProviderId: string = 'browser';
const providers: Map<string, SpeechProvider> = new Map();
let activeInstance: { stop: () => void; abort: () => void } | null = null;
let consecutiveErrors = 0;
let lastErrorTime = 0;
let isMicrophoneDenied = false;

// Monitor microphone permission state on boot
if (typeof window !== 'undefined' && typeof navigator !== 'undefined' && navigator.permissions && navigator.permissions.query) {
  navigator.permissions.query({ name: 'microphone' as PermissionName }).then(status => {
    isMicrophoneDenied = status.state === 'denied';
    status.onchange = () => {
      isMicrophoneDenied = status.state === 'denied';
    };
  }).catch(() => {});
}

// Throttled and debug-only logger to avoid console spamming
function logDebug(message: string, ...args: unknown[]) {
  if (typeof window !== 'undefined' && ((window as any).__SPEECH_DEBUG__ || (window as any).__DEV_DIAGNOSTICS__?.enabled)) {
    (window as any).__DEV_DIAGNOSTICS__?.speechDiagnostics?.sessionHistory?.push({
      timestamp: new Date().toISOString(),
      action: 'debug',
      details: { message, args }
    });
  }
}

// Check if dev diagnostics is enabled and feed log information
function updateSpeechDiagnostics(action: string, errorType?: string, details?: unknown) {
  if (typeof window === 'undefined') return;
  const diagnostics = (window as any).__DEV_DIAGNOSTICS__;
  if (diagnostics) {
    const speechDiag = diagnostics.speechDiagnostics;
    if (speechDiag) {
      if (errorType) {
        speechDiag.consecutiveErrors = consecutiveErrors;
        speechDiag.lastError = { errorType, timestamp: new Date().toISOString() };
        speechDiag.stats.failedSessions++;
      } else if (action === 'start') {
        speechDiag.stats.totalSessions++;
      } else if (action === 'success') {
        speechDiag.stats.successfulSessions++;
      }

      speechDiag.sessionHistory.push({
        timestamp: new Date().toISOString(),
        action,
        details
      });

      // Avoid potential memory leaks by limiting log array scope
      if (speechDiag.sessionHistory.length > 50) {
        speechDiag.sessionHistory.shift();
      }
    }
  }
}

// Default Browser Speech Recognition Provider
const BrowserSpeechProvider: SpeechProvider = {
  id: 'browser',
  name: 'Browser Native Speech Recognition',
  isSupported: (): boolean => {
    if (typeof window === 'undefined') return false;
    const SpeechClass = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    return !!SpeechClass;
  },
  start: ({ onResult, onListeningStateChange, onError }) => {
    const SpeechClass = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechClass) {
      if (onError) onError('not-supported');
      return null;
    }

    try {
      const recognition = new SpeechClass();
      recognition.continuous = true;
      recognition.lang = 'ar-EG';
      recognition.interimResults = true;

      recognition.onstart = () => {
        onListeningStateChange(true);
        updateSpeechDiagnostics('start', undefined, { provider: 'browser' });
        toast.dismiss();
        toast.success("الميكروفون نشط.. يمكنك التحدث الآن ليتم كتابة كلامك مباشرة.");
      };

      recognition.onresult = (event: any) => {
        let fullSessionTranscript = '';
        for (let i = 0; i < event.results.length; ++i) {
          fullSessionTranscript += event.results[i][0].transcript;
        }
        if (fullSessionTranscript) {
          updateSpeechDiagnostics('result', undefined, { textLength: fullSessionTranscript.length });
          onResult(fullSessionTranscript);
        }
      };

      recognition.onerror = (event: any) => {
        const errorType = event.error || 'unknown';
        
        // Feed quiet debug log instead of console.warn spam
        logDebug("Browser Speech error event:", errorType);

        if (onError) {
          onError(errorType);
        }
      };

      recognition.onend = () => {
        logDebug("Browser Speech session ended.");
        updateSpeechDiagnostics('end', undefined);
        onListeningStateChange(false);
      };

      recognition.start();

      return {
        stop: () => {
          try {
            recognition.onstart = null;
            recognition.onresult = null;
            recognition.onerror = null;
            recognition.onend = null;
            recognition.stop();
          } catch (e) {
            logDebug("Error during stop:", e);
          }
        },
        abort: () => {
          try {
            recognition.onstart = null;
            recognition.onresult = null;
            recognition.onerror = null;
            recognition.onend = null;
            recognition.abort();
          } catch (e) {
            logDebug("Error during abort:", e);
          }
        }
      };
    } catch (err) {
      logDebug("Browser Speech init exception:", err);
      if (onError) onError('init-failed');
      return null;
    }
  }
};

// Register default browser provider
providers.set('browser', BrowserSpeechProvider);

export const SpeechService = {
  // Provider API
  registerProvider: (provider: SpeechProvider) => {
    providers.set(provider.id, provider);
    logDebug(`Speech provider registered: ${provider.name} (${provider.id})`);
  },

  setProvider: (providerId: string) => {
    if (providers.has(providerId)) {
      activeProviderId = providerId;
      logDebug(`Active speech provider set to: ${providerId}`);
      return true;
    }
    return false;
  },

  getProviders: () => {
    return Array.from(providers.values());
  },

  getActiveProvider: (): SpeechProvider | undefined => {
    return providers.get(activeProviderId);
  },

  isSupported: (): boolean => {
    const provider = SpeechService.getActiveProvider();
    return provider ? provider.isSupported() : false;
  },

  // Smart Speech Availability Detection
  isSpeechRecognitionAvailable: (): boolean => {
    if (typeof window === 'undefined') return false;

    // 1. Browser Support
    const SpeechClass = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechClass) return false;

    // 2. Online State
    if (typeof navigator !== 'undefined' && !navigator.onLine) return false;

    // 3. Document Tab Visibility
    if (typeof document !== 'undefined' && document.hidden) return false;

    // 4. Secure Context (HTTPS)
    if (!window.isSecureContext) {
      const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      if (!isLocal) return false;
    }

    // 5. Microphone Permission Cache Check
    if (isMicrophoneDenied) return false;

    return true;
  },

  isSpeechRecognitionAvailableSynchronous: (): boolean => {
    return SpeechService.isSpeechRecognitionAvailable();
  },

  stopLastDictation: () => {
    if (activeInstance) {
      logDebug("Stopping last dictation session...");
      try {
        activeInstance.abort();
      } catch (e) {
        // Silenced error
      }
      activeInstance = null;
    }
  },

  // Smart Pre-Session Validation
  canStartSpeech: async (): Promise<{ eligible: boolean; code?: string; message?: string }> => {
    // 1. Browser Support
    if (!SpeechService.isSupported()) {
      return { 
        eligible: false, 
        code: 'not_supported', 
        message: "الإملاء الصوتي غير مدعوم في متصفحك الحالي" 
      };
    }

    // 2. Network Availability
    if (!navigator.onLine) {
      return { 
        eligible: false, 
        code: 'offline', 
        message: "الإملاء الصوتي غير متاح حالياً لعدم وجود اتصال بالإنترنت" 
      };
    }

    // 3. Document Tab Visibility
    if (typeof document !== 'undefined' && document.hidden) {
      return { 
        eligible: false, 
        code: 'tab_hidden', 
        message: "يتعذر بدء الإملاء الصوتي لأن التبويب غير نشط" 
      };
    }

    // 4. Secure Context Check
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      if (!isLocal) {
        return { 
          eligible: false, 
          code: 'insecure_context', 
          message: "يتطلب الإملاء الصوتي بيئة اتصال آمنة (HTTPS)" 
        };
      }
    }

    // 5. Microphone Permission pre-query if browser supports it
    if (typeof navigator !== 'undefined' && navigator.permissions && navigator.permissions.query) {
      try {
        const permissionStatus = await navigator.permissions.query({ name: 'microphone' as PermissionName });
        logDebug("Microphone permission status:", permissionStatus.state);
        isMicrophoneDenied = permissionStatus.state === 'denied';
        if (isMicrophoneDenied) {
          return { 
            eligible: false, 
            code: 'permission_denied', 
            message: "تم رفض صلاحية الوصول إلى الميكروفون" 
          };
        }
      } catch (e) {
        logDebug("Permission query unsupported or restricted in this environment:", e);
      }
    }

    return { eligible: true };
  },

  startDictation: (
    onResult: (text: string) => void,
    onListeningStateChange: (listening: boolean) => void,
    onError?: (error: string) => void
  ): any => {
    // Immediate Synchronous Pre-flight Checks
    if (!navigator.onLine) {
      toast.dismiss();
      toast.error("الإملاء الصوتي غير متاح حالياً. يرجى التحقق من اتصالك بالإنترنت.");
      onListeningStateChange(false);
      if (onError) onError('network');
      return null;
    }

    // Throttling Check
    const now = Date.now();
    if (consecutiveErrors >= 3 && now - lastErrorTime < 15000) {
      toast.dismiss();
      toast.warning("الإملاء الصوتي غير متاح حالياً. يمكنك استخدام الإدخال اليدوي أو ميكروفون لوحة المفاتيح.");
      onListeningStateChange(false);
      if (onError) onError('throttled');
      return null;
    }

    // Stop active dictation to clean up completely
    SpeechService.stopLastDictation();

    const provider = SpeechService.getActiveProvider();
    if (!provider) {
      onListeningStateChange(false);
      return null;
    }

    try {
      const recInstance = provider.start({
        onResult,
        onListeningStateChange,
        onError: (errCode) => {
          lastErrorTime = Date.now();
          
          // Non-critical silent vs critical error classification
          const ignorableErrors = ['aborted', 'no-speech'];
          const recoverableErrors = ['network', 'not-allowed', 'service-not-allowed', 'permission-denied'];
          
          const isIgnorable = ignorableErrors.includes(errCode);
          const isRecoverable = recoverableErrors.includes(errCode);

          if (!isIgnorable && isRecoverable) {
            consecutiveErrors++;
          }

          logDebug(`Provider onError handler triggered: ${errCode} | isIgnorable: ${isIgnorable} | isRecoverable: ${isRecoverable}`);
          updateSpeechDiagnostics('error', errCode, { isIgnorable, isRecoverable });

          toast.dismiss();
          
          if (errCode === 'not-allowed' || errCode === 'permission-denied') {
            isMicrophoneDenied = true;
            toast.warning("يرجى تفعيل صلاحية الميكروفون من إعدادات المتصفح لإستخدام الإملاء الصوتي.");
          } else if (errCode === 'network') {
            toast.warning("الإملاء الصوتي غير متاح حالياً. تحقق من الاتصال بالإنترنت.");
          } else if (errCode === 'no-speech') {
            logDebug("No speech detected - skip alert.");
          } else if (errCode === 'aborted') {
            logDebug("Session completed or aborted.");
          } else {
            // General silent degradation
            logDebug("Speech recognition warning:", errCode);
          }

          if (onError) {
            try {
              onError(errCode);
            } catch (e) {
              logDebug("Callback onError threw exception:", e);
            }
          }
          onListeningStateChange(false);
        }
      });

      if (recInstance) {
        activeInstance = recInstance;
        if (consecutiveErrors > 0) {
          consecutiveErrors = Math.max(0, consecutiveErrors - 1);
        }
      } else {
        onListeningStateChange(false);
      }

      return recInstance;
    } catch (e) {
      logDebug("Failed to launch speech provider:", e);
      onListeningStateChange(false);
      return null;
    }
  }
};

// Global Event Listeners for safe session cleanup
if (typeof window !== 'undefined') {
  // Offline transition cleanup
  window.addEventListener('offline', () => {
    if (activeInstance) {
      logDebug("Platform went offline. Terminating active speech session safely.");
      SpeechService.stopLastDictation();
    }
  });

  // Tab hidden cleanup
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && activeInstance) {
      logDebug("Browser tab is now hidden. Aborting active speech session to release hardware.");
      SpeechService.stopLastDictation();
    }
  });
}
