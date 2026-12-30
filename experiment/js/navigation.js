/**
 * THE PSYCHE FILES — Navigation Controller
 */

export class NavigationController {
  constructor(state, sceneManager, audioManager, onScreenChanged) {
    this.state = state;
    this.scenes = sceneManager;
    this.audio = audioManager;
    this.onScreenChanged = onScreenChanged;
  }

  async goTo(screenId, label = "") {
    const entry = this.state.getCatalogEntry?.(this.state.ui.activeCaseId);
    const dynamicCaseLabel = entry ? `CASE ${entry.code} // ${String(entry.title).toUpperCase()}` : "OPENING CASE FILE";
    const labelMap = {
      opening: "THE PSYCHE FILES",
      archive: "ENTERING ARCHIVE",
      "case-intro": dynamicCaseLabel,
      workspace: "OPENING INVESTIGATION FILE"
    };
    await this.scenes.showScreen(
      this.state,
      screenId,
      label || labelMap[screenId] || "",
      (activeId) => this.onScreenChanged?.(activeId)
    );
  }

  setWorkspaceModule(moduleName) {
    if (moduleName === "report" && !this.state.session?.isCompleted) {
      return false;
    }
    this.audio?.playClick();
    this.state.setModule(moduleName);
    return true;
  }
}

