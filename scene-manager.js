/**
 * THE PSYCHE FILES — Cinematic Scene & Asset Preloader Manager
 */

export class SceneManager {
  constructor(animationManager) {
    this.anim = animationManager;
    this.preloadedUrls = new Set();
  }

  async preloadAssets(urls, onProgress, perAssetTimeoutMs = 4000) {
    const unique = [...new Set(urls.filter(Boolean))];
    if (unique.length === 0) {
      onProgress?.(100, "Archive ready");
      return;
    }

    let completed = 0;
    const step = async (url) => {
      if (this.preloadedUrls.has(url)) {
        completed += 1;
        onProgress?.(Math.round((completed / unique.length) * 100), `Indexing plate ${completed} of ${unique.length}`);
        return;
      }
      await new Promise((resolve) => {
        let settled = false;
        const finish = (loaded) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (loaded) this.preloadedUrls.add(url);
          resolve();
        };
        const timer = setTimeout(() => finish(false), perAssetTimeoutMs);
        const img = new Image();
        img.onload = () => finish(true);
        img.onerror = () => finish(false);
        img.src = url;
      });
      completed += 1;
      onProgress?.(Math.round((completed / unique.length) * 100), `Indexing plate ${completed} of ${unique.length}`);
    };

    await Promise.allSettled(unique.map(step));
  }

  async showScreen(state, screenId, transitionLabel = "", onBeforeAnimate = null) {
    const apply = async () => {
      document.querySelectorAll(".app-screen").forEach((el) => {
        el.classList.remove("is-active");
        el.hidden = true;
        el.setAttribute("aria-hidden", "true");
        el.style.opacity = "";
        el.style.visibility = "";
      });

      const target = document.getElementById(`screen-${screenId}`);
      if (target) {
        target.removeAttribute("hidden");
        target.hidden = false;
        target.setAttribute("aria-hidden", "false");
        target.classList.add("is-active");
        target.style.opacity = "1";
        target.style.visibility = "visible";
        window.scrollTo({ top: 0, behavior: "instant" });
      }

      const globalTopbar = document.getElementById("global-topbar");
      if (globalTopbar) {
        globalTopbar.classList.toggle("hidden", screenId === "workspace" || screenId === "preloader");
      }

      state.setScreen(screenId);

      // Always render content BEFORE animation, and surface any unexpected error visually
      try {
        onBeforeAnimate?.(screenId);
      } catch (err) {
        console.error(`[SceneManager] Render error for screen "${screenId}":`, err);
        const slot = target?.querySelector(".page-shell") || target;
        if (slot) {
          slot.innerHTML = `
            <div style="max-width:600px; margin:6rem auto; padding:2rem; border:1px solid var(--line-crimson); background:var(--bg-surface);">
              <div class="eyebrow eyebrow--crimson">Display Recovery</div>
              <h2 class="section-title" style="margin-top:0.5rem;">Unable to render this view</h2>
              <p class="prose-muted" style="font-size:0.92rem;">${String(err?.message || err)}</p>
              <button type="button" class="btn btn--primary btn--sm" id="btn-recover-reset">Reset Local Progress &amp; Reload</button>
            </div>
          `;
          slot.querySelector("#btn-recover-reset")?.addEventListener("click", () => {
            localStorage.removeItem("the_psyche_files_store");
            window.location.reload();
          });
        }
      }

      try {
        if (screenId === "opening") {
          this.anim.animateOpeningSequence();
        } else if (target) {
          this.anim.animateScreenEnter(target);
        }
        this.anim.refreshScrollReveals();
      } catch (err) {
        console.warn("[SceneManager] Non-fatal animation error:", err);
        this.anim.forceVisible(target);
      }
    };

    if (transitionLabel && state.ui.activeScreen !== "preloader") {
      await this.anim.curtainTransition(transitionLabel, apply);
    } else {
      await apply();
    }
  }
}
