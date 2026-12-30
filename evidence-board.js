/**
 * THE PSYCHE FILES — Interactive Evidence Board Module
 * Stores nodes and typed relationships as real graph data inside session state
 * (persisted to LocalStorage and scored in the psychological report).
 */

function uid(prefix) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
}

export class EvidenceBoard {
  constructor(state, audioManager, toastFn) {
    this.state = state;
    this.audio = audioManager;
    this.toast = toastFn;
  }

  getGraph() {
    return this.state.session?.boardState || { nodes: [], edges: [] };
  }

  addNode({ refId, nodeKind, statusType, label, subtitle }) {
    const graph = this.getGraph();
    if (refId && graph.nodes.some((n) => n.refId === refId)) {
      this.toast?.("Item is already placed on the Evidence Board.");
      return null;
    }
    const offset = graph.nodes.length;
    const col = offset % 3;
    const row = Math.floor(offset / 3);
    const node = {
      id: uid("NODE"),
      refId: refId || null,
      nodeKind: nodeKind || "evidence",
      statusType: statusType || "fact",
      label: label.trim(),
      subtitle: (subtitle || nodeKind || "").toUpperCase(),
      x: 70 + col * 240,
      y: 70 + row * 155
    };
    graph.nodes.push(node);
    this.state.saveSession();
    this.audio?.playClick();
    this.toast?.(`Pinned to Evidence Board: ${node.label}`);
    this.state.emit("board");
    return node;
  }

  removeNode(nodeId) {
    const graph = this.getGraph();
    graph.nodes = graph.nodes.filter((n) => n.id !== nodeId);
    graph.edges = graph.edges.filter((e) => e.from !== nodeId && e.to !== nodeId);
    if (this.state.ui.linkingSourceNodeId === nodeId) {
      this.state.ui.linkingSourceNodeId = null;
    }
    this.state.saveSession();
    this.audio?.playClick();
    this.state.emit("board");
  }

  moveNode(nodeId, x, y, stageW, stageH) {
    const graph = this.getGraph();
    const node = graph.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    const clampedX = Math.max(12, Math.min(Math.max(12, stageW - 198), Math.round(x)));
    const clampedY = Math.max(12, Math.min(Math.max(12, stageH - 108), Math.round(y)));
    node.x = clampedX;
    node.y = clampedY;
    this.state.saveSession();
  }

  startOrCompleteLink(nodeId, linkType = "HYPOTHESIS") {
    const currentSource = this.state.ui.linkingSourceNodeId;
    if (!currentSource) {
      this.state.ui.linkingSourceNodeId = nodeId;
      this.audio?.playClick();
      this.state.emit("board");
      return;
    }
    if (currentSource === nodeId) {
      this.state.ui.linkingSourceNodeId = null;
      this.state.emit("board");
      return;
    }

    const graph = this.getGraph();
    const duplicate = graph.edges.some(
      (e) =>
        (e.from === currentSource && e.to === nodeId) ||
        (e.from === nodeId && e.to === currentSource)
    );
    if (!duplicate) {
      graph.edges.push({
        id: uid("EDGE"),
        from: currentSource,
        to: nodeId,
        type: linkType,
        label: linkType
      });
      this.state.session.behaviorMetrics.boardConnectionsCreated += 1;
      if (linkType === "CONTRADICTION") {
        this.state.session.behaviorMetrics.contradictionLinksCreated += 1;
      }
      this.audio?.playDocumentOpen();
      this.toast?.(`Connection logged (${linkType}).`);
      this.state.saveSession();
    } else {
      this.toast?.("Those two items are already connected.");
    }

    this.state.ui.linkingSourceNodeId = null;
    this.state.emit("board");
  }

  removeEdge(edgeId) {
    const graph = this.getGraph();
    graph.edges = graph.edges.filter((e) => e.id !== edgeId);
    this.state.saveSession();
    this.audio?.playClick();
    this.toast?.("Connection removed.");
    this.state.emit("board");
  }

  autoLayout() {
    const graph = this.getGraph();
    graph.nodes.forEach((n, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      n.x = 64 + col * 245;
      n.y = 64 + row * 150;
    });
    this.state.saveSession();
    this.audio?.playClick();
    this.state.emit("board");
  }

  bindInteractions(stageEl, getSelectedLinkType) {
    if (!stageEl) return;

    let dragging = null;

    const updateEdgesSvg = () => {
      const svg = stageEl.querySelector(".board-svg");
      if (!svg) return;
      const graph = this.getGraph();
      const paths = [];
      for (const edge of graph.edges) {
        const fromEl = stageEl.querySelector(`[data-node-id="${edge.from}"]`);
        const toEl = stageEl.querySelector(`[data-node-id="${edge.to}"]`);
        if (!fromEl || !toEl) continue;

        const x1 = fromEl.offsetLeft + fromEl.offsetWidth / 2;
        const y1 = fromEl.offsetTop + fromEl.offsetHeight / 2;
        const x2 = toEl.offsetLeft + toEl.offsetWidth / 2;
        const y2 = toEl.offsetTop + toEl.offsetHeight / 2;
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2 - 22;

        const stroke =
          edge.type === "CONTRADICTION"
            ? "#b58994"
            : edge.type === "HYPOTHESIS"
              ? "#b49a70"
              : edge.type === "ASSUMPTION"
                ? "#8793a1"
                : "#d1d5da";
        const dash = edge.type === "ASSUMPTION" || edge.type === "HYPOTHESIS" ? 'stroke-dasharray="5 5"' : "";

        paths.push(
          `<path d="M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}" fill="none" stroke="${stroke}" stroke-width="1.6" ${dash} opacity="0.88" />`,
          `<path class="board-edge-hit" data-edge-id="${edge.id}" d="M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}" fill="none" stroke="transparent" stroke-width="12"><title>Click to remove ${edge.type} connection</title></path>`
        );
      }
      svg.innerHTML = paths.join("");
    };

    stageEl.querySelectorAll(".board-node").forEach((nodeEl) => {
      nodeEl.addEventListener("pointerdown", (ev) => {
        if (ev.target.closest("button")) return;
        const nodeId = nodeEl.dataset.nodeId;
        dragging = {
          nodeEl,
          nodeId,
          startX: ev.clientX,
          startY: ev.clientY,
          originX: nodeEl.offsetLeft,
          originY: nodeEl.offsetTop
        };
        nodeEl.setPointerCapture?.(ev.pointerId);
      });

      nodeEl.addEventListener("pointermove", (ev) => {
        if (!dragging || dragging.nodeId !== nodeEl.dataset.nodeId) return;
        const dx = ev.clientX - dragging.startX;
        const dy = ev.clientY - dragging.startY;
        const nextX = Math.max(12, Math.min(stageEl.clientWidth - nodeEl.offsetWidth - 12, dragging.originX + dx));
        const nextY = Math.max(12, Math.min(stageEl.clientHeight - nodeEl.offsetHeight - 12, dragging.originY + dy));
        nodeEl.style.left = `${nextX}px`;
        nodeEl.style.top = `${nextY}px`;
        updateEdgesSvg();
      });

      nodeEl.addEventListener("pointerup", () => {
        if (!dragging || dragging.nodeId !== nodeEl.dataset.nodeId) return;
        this.moveNode(
          dragging.nodeId,
          dragging.nodeEl.offsetLeft,
          dragging.nodeEl.offsetTop,
          stageEl.clientWidth,
          stageEl.clientHeight
        );
        dragging = null;
      });
    });

    stageEl.querySelectorAll("[data-action='link-node']").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.startOrCompleteLink(btn.dataset.nodeId, getSelectedLinkType());
      });
    });

    stageEl.querySelectorAll("[data-action='remove-node']").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.removeNode(btn.dataset.nodeId);
      });
    });

    stageEl.addEventListener("click", (ev) => {
      const hit = ev.target.closest(".board-edge-hit");
      if (hit?.dataset?.edgeId) {
        this.removeEdge(hit.dataset.edgeId);
      }
    });

    updateEdgesSvg();
  }
}

