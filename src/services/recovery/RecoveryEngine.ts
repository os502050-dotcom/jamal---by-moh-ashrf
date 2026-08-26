import { offlineStorage } from '../OfflineStorage';

export interface RecoverySession {
  currentRoute: string;
  activeModalId?: string | null;
  activeModalData?: any | null;
  researcherSessionId?: string | null;
  timestamp: string;
}

const SESSION_KEY = 'wama_recovery_session';
const STALE_TIMEOUT_MS = 24 * 60 * 60 * 1000; // 24 hours expiration

class RecoveryEngine {
  // Save current route, active modal context, and field researcher session
  public saveSessionState(route: string, activeModalId?: string | null, activeModalData?: any | null, researcherSessionId?: string | null) {
    if (typeof window === 'undefined') return;
    try {
      const session: RecoverySession = {
        currentRoute: route,
        activeModalId: activeModalId || null,
        activeModalData: activeModalData || null,
        researcherSessionId: researcherSessionId || null,
        timestamp: new Date().toISOString()
      };
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch (e) {
      // Quietly swallow storage failures (e.g. storage full or safari private scrolling)
    }
  }

  // Retrieve recovery session state if not stale
  public getSessionState(): RecoverySession | null {
    if (typeof window === 'undefined') return null;
    try {
      const stored = localStorage.getItem(SESSION_KEY);
      if (!stored) return null;

      const session: RecoverySession = JSON.parse(stored);
      const isStale = (Date.now() - new Date(session.timestamp).getTime()) > STALE_TIMEOUT_MS;
      if (isStale) {
        this.clearSessionState();
        return null;
      }
      return session;
    } catch (e) {
      return null;
    }
  }

  public clearSessionState() {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(SESSION_KEY);
  }

  // --- Automatic Draft Saves for Any Form (Unfinished Requests, Beneficiaries) ---
  public async saveFormCheckpoint(formId: string, formData: any): Promise<void> {
    try {
      // Validate that formData is clean and not empty
      if (!formData || typeof formData !== 'object') return;
      
      const payload = {
        formData,
        savedAt: new Date().toISOString(),
        checksum: this.generateChecksum(formData)
      };
      
      await offlineStorage.saveDraft(formId, payload);
    } catch (e) {
      // Protected execution
    }
  }

  public async getFormCheckpoint(formId: string): Promise<any | null> {
    try {
      const payload = await offlineStorage.getDraft(formId);
      if (!payload) return null;

      // Integrity checks
      const { formData, checksum, savedAt } = payload;
      if (!formData) return null;

      // Expiry validation (drafts older than 2 days are expired)
      const isExpired = (Date.now() - new Date(savedAt).getTime()) > (2 * 24 * 60 * 60 * 1000);
      if (isExpired) {
        await this.clearFormCheckpoint(formId);
        return null;
      }

      // Checksum validation to safeguard against corrupt data
      const calculatedChecksum = this.generateChecksum(formData);
      if (calculatedChecksum !== checksum) {
        await this.clearFormCheckpoint(formId);
        return null;
      }

      return formData;
    } catch (e) {
      return null;
    }
  }

  public async clearFormCheckpoint(formId: string): Promise<void> {
    try {
      await offlineStorage.removeDraft(formId);
    } catch (e) {
      // Safe execution
    }
  }

  // Helper helper to draft clean simple check hashes
  private generateChecksum(obj: any): string {
    try {
      const str = JSON.stringify(obj);
      let hash = 0;
      for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = (hash << 5) - hash + char;
        hash |= 0; // Convert to 32bit integer
      }
      return hash.toString(16);
    } catch (e) {
      return 'generic_hash';
    }
  }
}

export const recoveryEngine = new RecoveryEngine();
