/**
 * THE PSYCHE FILES — Versioned LocalStorage Manager (Schema v2)
 * Preserves tutorial completion, active investigation state, and completed
 * reports across upgrades without overwriting past playthroughs.
 */

const STORAGE_KEY = "the_psyche_files_store";
const CURRENT_SCHEMA_VERSION = 2;

function createDefaultStore() {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    preferences: {
      audioEnabled: false,
      tutorialCompleted: false,
      hideCaseGuidePopup: false
    },
    activeSessions: {},
    completedReports: []
  };
}

function safeParse(raw) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (err) {
    console.warn("[StorageManager] Corrupted JSON ignored:", err);
    return null;
  }
}

function migrateStore(parsed) {
  if (!parsed || typeof parsed !== "object") {
    return createDefaultStore();
  }
  const base = createDefaultStore();
  return {
    ...base,
    ...parsed,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    preferences: {
      ...base.preferences,
      ...(parsed.preferences || {})
    },
    activeSessions:
      parsed.activeSessions && typeof parsed.activeSessions === "object" && !Array.isArray(parsed.activeSessions)
        ? parsed.activeSessions
        : {},
    completedReports: Array.isArray(parsed.completedReports) ? parsed.completedReports : []
  };
}

export class StorageManager {
  constructor() {
    this.available = this._checkAvailability();
    this.cache = this.load();
  }

  _checkAvailability() {
    try {
      const probe = "__psyche_probe__";
      localStorage.setItem(probe, "1");
      localStorage.removeItem(probe);
      return true;
    } catch {
      return false;
    }
  }

  load() {
    if (!this.available) return createDefaultStore();
    return migrateStore(safeParse(localStorage.getItem(STORAGE_KEY)));
  }

  persist() {
    this.cache.updatedAt = new Date().toISOString();
    if (!this.available) return false;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.cache));
      return true;
    } catch (err) {
      console.error("[StorageManager] Failed to persist:", err);
      return false;
    }
  }

  getAudioPreference() {
    return Boolean(this.cache.preferences.audioEnabled);
  }

  setAudioPreference(enabled) {
    this.cache.preferences.audioEnabled = Boolean(enabled);
    this.persist();
  }

  isTutorialCompleted() {
    return Boolean(this.cache.preferences.tutorialCompleted);
  }

  setTutorialCompleted(completed) {
    this.cache.preferences.tutorialCompleted = Boolean(completed);
    this.persist();
  }

  shouldShowCaseGuidePopup() {
    return !this.cache.preferences.hideCaseGuidePopup;
  }

  setHideCaseGuidePopup(hide) {
    this.cache.preferences.hideCaseGuidePopup = Boolean(hide);
    this.persist();
  }

  getSession(caseId) {
    return this.cache.activeSessions[caseId] || null;
  }

  saveSession(caseId, sessionState) {
    this.cache.activeSessions[caseId] = {
      ...sessionState,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      savedAt: new Date().toISOString()
    };
    return this.persist();
  }

  clearSession(caseId) {
    delete this.cache.activeSessions[caseId];
    return this.persist();
  }

  getReports(caseId = null) {
    const list = this.cache.completedReports || [];
    return caseId ? list.filter((r) => r.caseId === caseId) : list;
  }

  saveReport(report) {
    const existingIdx = this.cache.completedReports.findIndex((r) => r.reportId === report.reportId);
    if (existingIdx >= 0) {
      this.cache.completedReports[existingIdx] = report;
    } else {
      this.cache.completedReports.unshift(report);
    }
    this.persist();
    return report;
  }

  getStorageSummary() {
    return {
      available: this.available,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      sessionCount: Object.keys(this.cache.activeSessions).length,
      reportCount: this.cache.completedReports.length,
      tutorialCompleted: this.isTutorialCompleted(),
      updatedAt: this.cache.updatedAt
    };
  }
}
