/**
 * THE PSYCHE FILES — Multi-Case Reactive State Manager
 * Keeps CASE-001 and CASE-002 sessions, boards, and reports completely isolated.
 */

function createFreshSession(caseBundle) {
  const { caseData, locations, characters } = caseBundle;
  const now = new Date().toISOString();
  const defaultUnlockedLocs = (locations || [])
    .filter((l) => l.unlockedByDefault)
    .map((l) => l.id);

  const isHeist = caseData.caseId === "CASE-002";
  const initialNodes = isHeist
    ? [
        {
          id: "node-c2-vault",
          refId: "LOC-C2-VAULT",
          nodeKind: "location",
          statusType: "fact",
          label: "Settlement Buffer",
          subtitle: "HELVETIA CLEARBANK",
          x: 64,
          y: 64
        },
        {
          id: "node-c2-victor",
          refId: "CHR-VICTOR",
          nodeKind: "character",
          statusType: "fact",
          label: "Victor Lindemann",
          subtitle: "THE STRATEGIST",
          x: 340,
          y: 64
        }
      ]
    : [
        {
          id: "node-loc-library",
          refId: "LOC-LIBRARY",
          nodeKind: "location",
          statusType: "fact",
          label: "Private Library",
          subtitle: "BLACKWOOD MANOR",
          x: 64,
          y: 64
        },
        {
          id: "node-chr-adrian",
          refId: "CHR-ADRIAN",
          nodeKind: "character",
          statusType: "fact",
          label: "Adrian Voss",
          subtitle: "VICTIM · 11:25 PM",
          x: 340,
          y: 64
        }
      ];

  const initialEdges = isHeist
    ? [{ id: "edge-c2-init", from: "node-c2-victor", to: "node-c2-vault", type: "ESTABLISHED", label: "Blueprint" }]
    : [{ id: "edge-init-1", from: "node-chr-adrian", to: "node-loc-library", type: "ESTABLISHED", label: "Found Here" }];

  return {
    caseId: caseData.caseId,
    sessionId: `SES-${Date.now().toString(36).toUpperCase()}`,
    startedAt: now,
    updatedAt: now,
    currentSceneId: caseData.entrySceneId,
    currentLocationId: caseData.defaultLocationId || defaultUnlockedLocs[0] || "",
    unlockedLocationIds: defaultUnlockedLocs,
    examinedHotspotIds: [],
    visitedScenes: [],
    discoveredEvidenceIds: [],
    inspectedEvidenceIds: [],
    inaccessibleEvidenceIds: [],
    unlockedFlags: [],
    activeBranches: [],
    interviewHistory: [],
    conversationStates: {},
    disclosedCharacterNotes: {},
    decisionHistory: [],
    journalEntries: [],
    timelineEvents: (caseData.timelineBaseEvents || []).map((evt) => ({ ...evt })),
    hypotheses: [],
    boardState: { nodes: initialNodes, edges: initialEdges },
    behaviorMetrics: {
      evidenceInspectionsBeforeDecision: 0,
      evidenceInspectionsTotal: 0,
      dossierViews: [],
      guestsInterviewed: [],
      accusationsMade: [],
      hypothesisRevisions: 0,
      userJournalNotesCount: 0,
      contradictionLinksCreated: 0,
      boardConnectionsCreated: 0,
      modalOpens: 0
    },
    finalJudgement: null,
    endingId: null,
    isCompleted: false,
    lastReportId: null
  };
}

export class StateManager {
  constructor(storage) {
    this.storage = storage;
    this.listeners = new Set();

    this.ui = {
      appStatus: "INITIALIZING",
      initError: null,
      activeScreen: "preloader",
      activeModule: "scene",
      activeCaseId: "CASE-001",
      activeTutorialKey: "investigator",
      activeLocationId: "LOC-LIBRARY",
      activeGuestId: "CHR-ELENA",
      activeReport: null,
      selectedDecisionOptionId: null,
      decisionConfidence: 50,
      decisionReasoning: "",
      linkingSourceNodeId: null
    };

    this.data = null;
    this.session = null;
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(reason = "update") {
    for (const listener of this.listeners) listener(this, reason);
  }

  setLoadedData(loadedData) {
    this.data = loadedData;
    this._syncSessionForCase(this.ui.activeCaseId);
  }

  switchCase(caseId) {
    if (!this.data?.caseBundles?.[caseId]) {
      throw new Error(`Unknown case: ${caseId}`);
    }
    this.ui.activeCaseId = caseId;
    const bundle = this.data.caseBundles[caseId];
    this.ui.activeTutorialKey = bundle.tutorialKey || "investigator";
    this.ui.activeLocationId = bundle.caseData.defaultLocationId || bundle.locations[0]?.id || "";
    this.ui.activeGuestId = bundle.caseData.defaultGuestId || bundle.characters.find((c) => c.interviewable)?.id || bundle.characters[0]?.id || "";
    this.ui.activeReport = null;
    this.resetDecisionDraft();
    this._syncSessionForCase(caseId);
    this.emit("case-switch");
  }

  _syncSessionForCase(caseId) {
    const bundle = this.data?.caseBundles?.[caseId] || null;
    const saved = this.storage.getSession(caseId);
    if (saved && bundle && this._isSessionCompatible(saved, bundle)) {
      this.session = saved;
    } else {
      if (saved && bundle) {
        console.warn(`[StateManager] Stored session for ${caseId} incompatible; resetting case session only.`);
        this.storage.clearSession(caseId);
      }
      this.session = null;
    }
  }

  _isSessionCompatible(saved, bundle) {
    if (!saved || typeof saved !== "object") return false;
    const validSceneIds = new Set((bundle?.caseData?.scenes || []).map((s) => s.id));
    if (!saved.currentSceneId || !validSceneIds.has(saved.currentSceneId)) return false;

    const ensureArr = (k) => { if (!Array.isArray(saved[k])) saved[k] = []; };
    [
      "unlockedLocationIds", "examinedHotspotIds", "visitedScenes",
      "discoveredEvidenceIds", "inspectedEvidenceIds", "inaccessibleEvidenceIds",
      "unlockedFlags", "activeBranches", "interviewHistory", "decisionHistory",
      "journalEntries", "timelineEvents", "hypotheses"
    ].forEach(ensureArr);

    if (!saved.conversationStates || typeof saved.conversationStates !== "object") saved.conversationStates = {};
    if (!saved.disclosedCharacterNotes || typeof saved.disclosedCharacterNotes !== "object") saved.disclosedCharacterNotes = {};
    if (!saved.boardState || !Array.isArray(saved.boardState.nodes) || !Array.isArray(saved.boardState.edges)) {
      saved.boardState = { nodes: [], edges: [] };
    }
    if (!saved.behaviorMetrics || typeof saved.behaviorMetrics !== "object") {
      saved.behaviorMetrics = {
        evidenceInspectionsBeforeDecision: 0,
        evidenceInspectionsTotal: 0,
        dossierViews: [],
        guestsInterviewed: [],
        accusationsMade: [],
        hypothesisRevisions: 0,
        userJournalNotesCount: 0,
        contradictionLinksCreated: 0,
        boardConnectionsCreated: 0,
        modalOpens: 0
      };
    }
    ["dossierViews", "guestsInterviewed", "accusationsMade"].forEach((k) => {
      if (!Array.isArray(saved.behaviorMetrics[k])) saved.behaviorMetrics[k] = [];
    });
    return true;
  }

  setAppStatus(status, error = null) {
    this.ui.appStatus = status;
    this.ui.initError = error;
    this.emit("status");
  }

  getActiveBundle() {
    return this.data?.caseBundles?.[this.ui.activeCaseId] || null;
  }

  getCatalogEntry(caseId = this.ui.activeCaseId) {
    return this.data?.catalog?.find((c) => c.id === caseId) || null;
  }

  hasSavedSession(caseId = this.ui.activeCaseId) {
    const s = this.storage.getSession(caseId);
    const b = this.data?.caseBundles?.[caseId];
    return Boolean(s && b && s.currentSceneId && (b.caseData.scenes || []).some((x) => x.id === s.currentSceneId));
  }

  resetCase(caseId = this.ui.activeCaseId) {
    this.storage.clearSession(caseId);
    const bundle = this.data?.caseBundles?.[caseId];
    if (this.ui.activeCaseId === caseId) {
      this.session = null;
      this.ui.activeReport = null;
      this.ui.linkingSourceNodeId = null;
      this.ui.activeModule = "scene";
      if (bundle) {
        this.ui.activeLocationId = bundle.caseData.defaultLocationId || bundle.locations[0]?.id || "";
        this.ui.activeGuestId = bundle.caseData.defaultGuestId || bundle.characters.find((c) => c.interviewable)?.id || bundle.characters[0]?.id || "";
      }
      this.resetDecisionDraft();
    }
    this.emit("case-reset");
  }

  ensureSession({ restart = false } = {}) {
    const bundle = this.getActiveBundle();
    if (!bundle) throw new Error(`Missing case bundle for ${this.ui.activeCaseId}`);
    if (restart || !this.session) {
      if (restart) {
        this.storage.clearSession(this.ui.activeCaseId);
        this.ui.activeReport = null;
        this.ui.linkingSourceNodeId = null;
        this.ui.activeLocationId = bundle.caseData.defaultLocationId || bundle.locations[0]?.id || "";
        this.ui.activeGuestId = bundle.caseData.defaultGuestId || bundle.characters.find((c) => c.interviewable)?.id || bundle.characters[0]?.id || "";
        this.resetDecisionDraft();
      }
      this.session = createFreshSession(bundle);
      this.saveSession();
    }
    return this.session;
  }

  saveSession() {
    if (!this.session) return;
    this.session.updatedAt = new Date().toISOString();
    this.storage.saveSession(this.ui.activeCaseId, this.session);
  }

  setScreen(screen) {
    this.ui.activeScreen = screen;
    this.emit("screen");
  }

  setModule(moduleName) {
    this.ui.activeModule = moduleName;
    this.emit("module");
  }

  resetDecisionDraft() {
    this.ui.selectedDecisionOptionId = null;
    this.ui.decisionConfidence = 50;
    this.ui.decisionReasoning = "";
  }
}
