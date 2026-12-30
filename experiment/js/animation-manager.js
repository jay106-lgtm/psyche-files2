/**
 * THE PSYCHE FILES — Cinematic Animation Manager (GSAP + Fail-Safe Visibility)
 * Guarantees no screen, card, or transition curtain can ever remain stuck hidden.
 */

export class AnimationManager {
  constructor(audioManager) {
    this.audio = audioManager;
    this.reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches || false;
    this.typewriterTimer = null;
    this.openingTimeline = null;
    this._stRegistered = false;
  }

  get hasGsap() {
    const ok = typeof window.gsap !== "undefined";
    if (ok && !this._stRegistered && typeof window.ScrollTrigger !== "undefined") {
      try {
        window.gsap.registerPlugin(window.ScrollTrigger);
        this._stRegistered = true;
      } catch (err) {
        console.warn("[AnimationManager] ScrollTrigger registration skipped:", err);
      }
    }
    return ok;
  }

  stopTypewriter() {
    if (this.typewriterTimer) {
      clearInterval(this.typewriterTimer);
      this.typewriterTimer = null;
    }
  }

  _tweenToPromise(target, vars, fallbackMs = 700) {
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(done, fallbackMs);
      try {
        window.gsap.killTweensOf(target);
        window.gsap.to(target, {
          ...vars,
          onComplete: done,
          onInterrupt: done
        });
      } catch {
        done();
      }
    });
  }

  forceVisible(el) {
    if (!el) return;
    if (this.hasGsap) {
      try { window.gsap.killTweensOf(el); } catch {}
    }
    el.style.opacity = "1";
    el.style.visibility = "visible";
    el.style.transform = "";
  }

  animateOpeningSequence() {
    if (this.reducedMotion || !this.hasGsap) return;
    const gsap = window.gsap;
    if (this.openingTimeline) {
      this.openingTimeline.kill();
      this.openingTimeline = null;
    }

    const targets = ".opening-content .eyebrow, .opening-rule, .opening-title, .opening-subtitle, .opening-meta, .opening-actions .btn, .opening-audio-note";
    try {
      gsap.killTweensOf(targets);
      gsap.set(targets, { clearProps: "opacity,transform,letterSpacing" });

      const tl = gsap.timeline({
        defaults: { ease: "power2.out", clearProps: "opacity,transform,letterSpacing" }
      });
      tl.from(".opening-content .eyebrow", { y: 10, opacity: 0.2, duration: 0.45 })
        .from(".opening-rule", { scaleX: 0.2, opacity: 0.2, duration: 0.4 }, "-=0.25")
        .from(".opening-title", { y: 14, opacity: 0.2, duration: 0.65 }, "-=0.2")
        .from(".opening-subtitle", { y: 10, opacity: 0.2, duration: 0.45 }, "-=0.35")
        .from(".opening-meta", { opacity: 0.25, duration: 0.35 }, "-=0.25")
        .from(".opening-actions .btn:not(.hidden)", { y: 10, opacity: 0.25, stagger: 0.08, duration: 0.35 }, "-=0.2");
      this.openingTimeline = tl;
    } catch (err) {
      console.warn("[AnimationManager] Opening sequence fallback:", err);
      document.querySelectorAll(targets).forEach((el) => this.forceVisible(el));
    }
  }

  animateScreenEnter(screenEl) {
    if (!screenEl) return;
    // Outer screen ALWAYS stays visible; only apply a gentle vertical lift on content
    this.forceVisible(screenEl);
    if (this.reducedMotion || !this.hasGsap) return;

    const staggerTargets = screenEl.querySelectorAll(".stagger-item");
    if (staggerTargets.length === 0) return;

    try {
      window.gsap.killTweensOf(staggerTargets);
      window.gsap.set(staggerTargets, { clearProps: "transform,opacity" });
      window.gsap.fromTo(
        staggerTargets,
        { y: 12, opacity: 0.35 },
        { y: 0, opacity: 1, duration: 0.42, stagger: 0.05, ease: "power2.out", clearProps: "transform,opacity" }
      );
    } catch (err) {
      console.warn("[AnimationManager] Screen enter fallback:", err);
      staggerTargets.forEach((el) => this.forceVisible(el));
    }
  }

  async curtainTransition(labelText, onMidpoint) {
    const curtain = document.getElementById("scene-curtain");
    const label = document.getElementById("scene-curtain-label");
    if (label) label.textContent = labelText || "";

    this.audio?.playTransition();

    if (!curtain || this.reducedMotion || !this.hasGsap) {
      await onMidpoint();
      if (curtain) {
        curtain.style.opacity = "0";
        curtain.style.pointerEvents = "none";
      }
      return;
    }

    try {
      await this._tweenToPromise(curtain, {
        opacity: 0.92,
        duration: 0.18,
        ease: "power2.inOut"
      }, 450);

      await onMidpoint();
    } finally {
      await this._tweenToPromise(curtain, {
        opacity: 0,
        duration: 0.28,
        ease: "power2.out"
      }, 550);
      // Hard guarantee curtain is ALWAYS cleared after every transition
      try { window.gsap.killTweensOf(curtain); } catch {}
      curtain.style.opacity = "0";
      curtain.style.pointerEvents = "none";
    }
  }

  typewriterText(targetEl, fullText, { speed = 15, playTicks = false } = {}) {
    this.stopTypewriter();
    if (!targetEl) return;
    if (this.reducedMotion || !fullText) {
      targetEl.textContent = fullText || "";
      return;
    }

    targetEl.textContent = "";
    const textNode = document.createTextNode("");
    const cursor = document.createElement("span");
    cursor.className = "typewriter-cursor";
    targetEl.appendChild(textNode);
    targetEl.appendChild(cursor);

    let index = 0;
    this.typewriterTimer = setInterval(() => {
      index += 2;
      if (index >= fullText.length) {
        textNode.nodeValue = fullText;
        cursor.remove();
        this.stopTypewriter();
      } else {
        textNode.nodeValue = fullText.slice(0, index);
        if (playTicks && index % 6 === 0) {
          this.audio?.playTypeTick();
        }
      }
    }, speed);
  }

  animateModalOpen(panelEl) {
    if (!panelEl || this.reducedMotion || !this.hasGsap) return;
    try {
      window.gsap.fromTo(
        panelEl,
        { opacity: 0.4, y: 12, scale: 0.99 },
        { opacity: 1, y: 0, scale: 1, duration: 0.28, ease: "power2.out", clearProps: "transform,opacity" }
      );
    } catch {
      this.forceVisible(panelEl);
    }
  }

  refreshScrollReveals() {
    if (this.reducedMotion || !this.hasGsap || typeof window.ScrollTrigger === "undefined") return;
    try { window.ScrollTrigger.refresh(); } catch {}
  }
}
