/**
 * THE PSYCHE FILES — Multi-Tutorial Engine
 * Serves Investigator's Briefing (Case 001) & Operational Briefing (Case 002)
 * using strictly fictional practice files unrelated to either actual case.
 */

export class TutorialEngine {
  constructor(state, storage, audio, toast) {
    this.state = state;
    this.storage = storage;
    this.audio = audio;
    this.toast = toast;
    this.currentIndex = 0;
    this.progress = this._freshProgress();
  }

  _freshProgress() {
    return {
      visitedTabs: new Set(),
      inspectedEvidence: false,
      inspectedHotspots: new Set(),
      openedDossier: false,
      askedGeneral: false,
      presentedEvidence: false,
      journalNotes: [],
      boardConnected: false,
      boardLinkType: "ESTABLISHED",
      reasoningText: "",
      reasoningSubmitted: false
    };
  }

  setTutorialKey(key) {
    this.state.ui.activeTutorialKey = key || "investigator";
    this.currentIndex = 0;
    this.progress = this._freshProgress();
  }

  getData() {
    const key = this.state.ui.activeTutorialKey || "investigator";
    return this.state.data?.tutorials?.[key] || this.state.data?.tutorial || null;
  }

  getModules() {
    return this.getData()?.modules || [];
  }

  resetForRevisit(key = null) {
    if (key) this.state.ui.activeTutorialKey = key;
    this.currentIndex = 0;
    this.progress = this._freshProgress();
  }

  isModuleComplete(mod) {
    const p = this.progress;
    switch (mod.interactionType) {
      case "nav-practice": return p.visitedTabs.size >= 2;
      case "evidence-practice": return p.inspectedEvidence;
      case "location-practice": return p.inspectedHotspots.size >= 2;
      case "dossier-practice": return p.openedDossier;
      case "interview-practice": return p.askedGeneral && p.presentedEvidence;
      case "journal-practice": return p.journalNotes.length >= 1;
      case "board-practice": return p.boardConnected;
      case "reasoning-practice": return p.reasoningSubmitted;
      default: return true;
    }
  }

  finishTutorial() {
    this.storage.setTutorialCompleted(true);
    this.audio?.playReveal();
    this.toast?.("Briefing complete. You may revisit it anytime from the top bar.");
  }
}
