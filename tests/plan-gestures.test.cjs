const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
function fixture() {
  const handlers = {},
    captured = new Set();
  let scale = 1;
  const view = {
    style: {},
    scrollLeft: 200,
    scrollTop: 100,
    setAttribute() {},
    classList: { add() {}, remove() {} },
    addEventListener: (name, fn) => (handlers[name] = fn),
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    setPointerCapture: (id) => captured.add(id),
    hasPointerCapture: (id) => captured.has(id),
    releasePointerCapture: (id) => captured.delete(id),
  };
  const window = { PointerEvent: function () {} };
  const context = { window };
  vm.createContext(context);
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, "../assets/plan-gestures.js"), "utf8"),
    context,
  );
  window.bindPlanGestures(view, {
    get: () => scale,
    set: (n) => (scale = Math.max(1, Math.min(4, n))),
  });
  const event = (props = {}) => ({
    target: { closest: () => null },
    pointerType: "touch",
    pointerId: 1,
    clientX: 100,
    clientY: 100,
    preventDefault() {
      this.prevented = true;
    },
    stopPropagation() {
      this.stopped = true;
    },
    ...props,
  });
  return { view, handlers, captured, event, scale: () => scale };
}
test("a room tap is not captured or blocked by the plan gestures", () => {
  const f = fixture();
  f.handlers.pointerdown(f.event());
  f.handlers.pointerup(f.event());
  const click = f.event();
  f.handlers.click(click);
  assert.equal(click.prevented, undefined);
  assert.equal(f.captured.size, 0);
});
test("drag pans the image and blocks the resulting room click", () => {
  const f = fixture();
  f.handlers.pointerdown(f.event());
  f.handlers.pointermove(f.event({ clientX: 140, clientY: 125 }));
  assert.equal(f.view.scrollLeft, 160);
  assert.equal(f.view.scrollTop, 75);
  f.handlers.pointerup(f.event());
  const click = f.event();
  f.handlers.click(click);
  assert.equal(click.stopped, true);
});
test("two fingers zoom around their midpoint and respect the scale limit", () => {
  const f = fixture();
  f.handlers.pointerdown(f.event());
  f.handlers.pointerdown(f.event({ pointerId: 2, clientX: 200 }));
  f.handlers.pointermove(f.event({ pointerId: 2, clientX: 300 }));
  assert.equal(f.scale(), 2);
  assert.equal(f.view.scrollLeft, 500);
  f.handlers.pointermove(f.event({ pointerId: 2, clientX: 1000 }));
  assert.equal(f.scale(), 4);
});
test("cancelled gesture does not block the next tap", () => {
  const f = fixture();
  f.handlers.pointerdown(f.event());
  f.handlers.pointermove(f.event({ clientX: 140 }));
  f.handlers.pointercancel(f.event());
  f.handlers.pointerdown(f.event());
  f.handlers.pointerup(f.event());
  const click = f.event();
  f.handlers.click(click);
  assert.equal(click.prevented, undefined);
});
