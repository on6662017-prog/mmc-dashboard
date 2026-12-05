/* Pan and pinch the existing raster + SVG together; room taps stay native. */
(function () {
  window.bindPlanGestures = function (view, zoom) {
    if (!window.PointerEvent) return; // Native scrolling + zoom buttons remain available.
    const points = new Map();
    let start = null,
      pinch = null,
      dragged = false;
    view.style.touchAction = "none";
    view.tabIndex = 0;
    view.setAttribute(
      "aria-label",
      "План этажа: перетаскивание и масштабирование двумя пальцами",
    );
    const center = () => {
      const [a, b] = [...points.values()];
      return {
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
        distance: Math.hypot(a.x - b.x, a.y - b.y),
      };
    };
    const beginPinch = () => {
      const c = center(),
        r = view.getBoundingClientRect();
      pinch = {
        ...c,
        scale: zoom.get(),
        left: view.scrollLeft,
        top: view.scrollTop,
        x: c.x - r.left,
        y: c.y - r.top,
      };
      dragged = true;
    };
    view.addEventListener("dragstart", (e) => e.preventDefault());
    view.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (e.target.closest("button,a,input")) return;
      if (!points.size) {
        dragged = false;
        start = {
          x: e.clientX,
          y: e.clientY,
          left: view.scrollLeft,
          top: view.scrollTop,
        };
      }
      points.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (points.size === 2) beginPinch();
    });
    view.addEventListener("pointermove", (e) => {
      if (!points.has(e.pointerId)) return;
      points.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (points.size === 2 && pinch) {
        const c = center(),
          r = view.getBoundingClientRect();
        const next = zoom.set(
          (pinch.scale * c.distance) / Math.max(1, pinch.distance),
        );
        const ratio = next / pinch.scale;
        view.scrollLeft = (pinch.left + pinch.x) * ratio - (c.x - r.left);
        view.scrollTop = (pinch.top + pinch.y) * ratio - (c.y - r.top);
      } else if (points.size === 1 && start) {
        const dx = e.clientX - start.x,
          dy = e.clientY - start.y;
        if (!dragged && Math.hypot(dx, dy) < 8) return;
        dragged = true;
        view.scrollLeft = start.left - dx;
        view.scrollTop = start.top - dy;
      } else return;
      view.setPointerCapture(e.pointerId);
      view.classList.add("is-panning");
      e.preventDefault();
    });
    const finish = (e) => {
      points.delete(e.pointerId);
      pinch = null;
      if (view.hasPointerCapture(e.pointerId))
        view.releasePointerCapture(e.pointerId);
      if (points.size === 1) {
        const p = [...points.values()][0];
        start = { ...p, left: view.scrollLeft, top: view.scrollTop };
      }
      if (!points.size) {
        start = null;
        view.classList.remove("is-panning");
      }
    };
    view.addEventListener("pointerup", finish);
    view.addEventListener("pointercancel", finish);
    view.addEventListener("pointerleave", () => {
      if (!dragged && points.size === 1) {
        points.clear();
        start = null;
      }
    });
    view.addEventListener(
      "click",
      (e) => {
        if (dragged) {
          e.preventDefault();
          e.stopPropagation();
        }
      },
      true,
    );
    view.addEventListener("keydown", (e) => {
      if (e.target !== view) return;
      const offsets = {
        ArrowLeft: [-60, 0],
        ArrowRight: [60, 0],
        ArrowUp: [0, -60],
        ArrowDown: [0, 60],
      };
      const delta = offsets[e.key];
      if (delta) {
        view.scrollLeft += delta[0];
        view.scrollTop += delta[1];
        e.preventDefault();
      }
    });
  };
})();
