import { db, auth, handleFirestoreError, OperationType } from '../../firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';

export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL';

export interface StructuredLog {
  id: string;
  timestamp: string;
  level: LogLevel;
  message: string;
  traceId: string;
  userId?: string;
  userRole?: string;
  context: Record<string, any>;
  error?: {
    message: string;
    stack?: string;
    code?: string;
  };
}

class ProductionLogger {
  private inMemoryLogs: StructuredLog[] = [];
  private readonly maxInMemory = 1000;
  private isSyncing = false;

  public generateTraceId(): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 8);
    return `trx-${timestamp}-${random}`.toUpperCase();
  }

  public log(
    level: LogLevel,
    message: string,
    context: Record<string, any> = {},
    error?: Error | unknown,
    traceId?: string
  ): StructuredLog {
    const isDev = !!(import.meta as any).env?.DEV;
    const isVerbose = level === 'DEBUG' || level === 'INFO' || level === 'WARN';

    if (isVerbose && !isDev) {
      return {
        id: 'no-op',
        timestamp: new Date().toISOString(),
        level,
        message,
        traceId: traceId || 'no-op',
        context: {}
      };
    }

    const activeTraceId = traceId || context.traceId || this.generateTraceId();
    const formattedError = error instanceof Error ? {
      message: error.message,
      stack: error.stack,
      code: (error as any).code || undefined
    } : error ? {
      message: String(error)
    } : undefined;

    const logEntry: StructuredLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toISOString(),
      level,
      message,
      traceId: activeTraceId,
      userId: auth.currentUser?.uid || undefined,
      context,
      error: formattedError
    };

    // Output to console for observability
    const consoleMsg = `[WamaAudit][${logEntry.timestamp}][${level}][Trace: ${activeTraceId}] ${message}`;
    if (level === 'ERROR' || level === 'CRITICAL') {
      console.error(consoleMsg, context, error || '');
    } else if (level === 'WARN') {
      console.warn(consoleMsg, context);
    } else {
      console.log(consoleMsg, context);
    }

    // Keep in memory
    this.inMemoryLogs.push(logEntry);
    if (this.inMemoryLogs.length > this.maxInMemory) {
      this.inMemoryLogs.shift();
    }

    // Trigger asynchronous sync to Firestore if critical or periodically
    if (level === 'CRITICAL' || level === 'ERROR' || this.inMemoryLogs.length >= 10) {
      this.flushToFirestore();
    }

    return logEntry;
  }

  public debug(message: string, context?: Record<string, any>, traceId?: string) {
    return this.log('DEBUG', message, context, undefined, traceId);
  }

  public info(message: string, context?: Record<string, any>, traceId?: string) {
    return this.log('INFO', message, context, undefined, traceId);
  }

  public warn(message: string, context?: Record<string, any>, traceId?: string) {
    return this.log('WARN', message, context, undefined, traceId);
  }

  public error(message: string, error?: Error | unknown, context?: Record<string, any>, traceId?: string) {
    return this.log('ERROR', message, context, error, traceId);
  }

  public critical(message: string, error?: Error | unknown, context?: Record<string, any>, traceId?: string) {
    return this.log('CRITICAL', message, context, error, traceId);
  }

  public getHistory(): StructuredLog[] {
    return [...this.inMemoryLogs];
  }

  public clearHistory(): void {
    this.inMemoryLogs = [];
  }

  public async flushToFirestore(): Promise<void> {
    if (this.isSyncing || this.inMemoryLogs.length === 0) return;
    this.isSyncing = true;

    try {
      const logsToFlush = [...this.inMemoryLogs];
      this.inMemoryLogs = []; // Optimistically clear

      const batch = writeBatch(db);
      logsToFlush.forEach(log => {
        const logDocRef = doc(collection(db, 'audit_logs'), log.id);
        batch.set(logDocRef, log);
      });

      await batch.commit();
    } catch (err) {
      // Restore failed logs
      console.error('Failed to sync audit logs to Firebase:', err);
      handleFirestoreError(err, OperationType.WRITE, 'audit_logs');
    } finally {
      this.isSyncing = false;
    }
  }
}

export const logger = new ProductionLogger();
