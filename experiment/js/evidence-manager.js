/**
 * THE PSYCHE FILES — Evidence Manager
 * Controls evidence discovery, silent inspection flags, and unretrieved lead
 * tracking without exposing branching mechanics to the player.
 */

export class EvidenceManager {
  constructor(state, audioManager, toastFn) {
    this.state = state;
    this.audio = audioManager;
    this.toast = toastFn;
  }

  getAll() {
    return this.state.getActiveBundle()?.evidence || [];
  }

  getById(id) {
    return this.getAll().find((e) => e.id === id) || null;
  }

  getStatus(evidenceId) {
    const session = this.state.session;
    if (!session) return "locked";
    if (session.discoveredEvidenceIds.includes(evidenceId)) return "discovered";
    if (session.inaccessibleEvidenceIds.includes(evidenceId)) return "inaccessible";
    return "locked";
  }

  unlock(evidenceId, { silent = false } = {}) {
    const session = this.state.session;
    const item = this.getById(evidenceId);
    if (!session || !item) return false;
    if (session.discoveredEvidenceIds.includes(evidenceId)) return false;

    session.discoveredEvidenceIds.push(evidenceId);
    session.inaccessibleEvidenceIds = session.inaccessibleEvidenceIds.filter((id) => id !== evidenceId);
    this.state.saveSession();

    if (!silent) {
      this.toast?.(`Added to Evidence: ${item.code} — ${item.title}`);
    }
    this.state.emit("evidence");
    return true;
  }

  inspect(evidenceId) {
    const session = this.state.session;
    const item = this.getById(evidenceId);
    if (!session || !item) return { item: null, unlockedFlag: null, discoveryNote: null };

    const firstInspection = !session.inspectedEvidenceIds.includes(evidenceId);
    if (firstInspection) {
      session.inspectedEvidenceIds.push(evidenceId);
      session.behaviorMetrics.evidenceInspectionsTotal += 1;
      if (session.decisionHistory.length === 0) {
        session.behaviorMetrics.evidenceInspectionsBeforeDecision += 1;
      }
    }
    session.behaviorMetrics.modalOpens += 1;

    let unlockedFlag = null;
    let discoveryNote = null;
    if (item.inspectUnlocksFlag && !session.unlockedFlags.includes(item.inspectUnlocksFlag)) {
      session.unlockedFlags.push(item.inspectUnlocksFlag);
      unlockedFlag = item.inspectUnlocksFlag;
      discoveryNote = "Looking closely, you notice the crimson wax seal was cut cleanly along a flat edge rather than torn in haste.";
      this.toast?.("Detail noted: the wax seal appears cleanly cut.");
    }

    this.audio?.playDocumentOpen();
    this.state.saveSession();
    this.state.emit("evidence");
    return { item, unlockedFlag, discoveryNote, firstInspection };
  }
}
