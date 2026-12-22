// Minimap: a pre-rendered thumbnail of the current colours + the camera's view box.
// Pointer: a click jumps there; a drag that starts inside a small view box moves it; any other drag draws a box,
// and on release the main map shows that box (onBox(x0, y0, x1, y1) in map km).
const MIN_BOX_PX = 6; // a smaller drag is a click

export class Minimap {
  constructor(canvas, world, camera, onJump, onBox = null) {
    this.canvas = canvas;
    this.w = world;
    this.cam = camera;
    const W = 230;
    this.k = W / world.raw.width;
    this.cssW = W;
    this.cssH = Math.round(world.raw.height * this.k);
    const dpr = window.devicePixelRatio || 1;
    canvas.width = this.cssW * dpr;
    canvas.height = this.cssH * dpr;
    canvas.style.width = this.cssW + "px";
    canvas.style.height = this.cssH + "px";
    this.dpr = dpr;
    this.base = document.createElement("canvas");
    this.base.width = canvas.width;
    this.base.height = canvas.height;
    this.box = null; // the box being drawn, in css px of the minimap: {x0, y0, x1, y1}

    let mode = null; // "move" (dragging the view box) | "box" (drawing a box) | null
    const at = (e) => {
      const r = canvas.getBoundingClientRect();
      return [Math.max(0, Math.min(this.cssW, e.clientX - r.left)), Math.max(0, Math.min(this.cssH, e.clientY - r.top))];
    };
    const jump = (e) => {
      const [x, y] = at(e);
      onJump(x / this.k, y / this.k);
    };
    // Inside a view box that is small enough to grab (under half the minimap each way); a bigger one, such as the
    // whole of India at the start, leaves no room to draw, so a drag over it draws a box.
    const inView = (x, y) => {
      const v = this.cam.view(), k = this.k;
      const small = (v.x1 - v.x0) * k < this.cssW / 2 && (v.y1 - v.y0) * k < this.cssH / 2;
      return small && x >= v.x0 * k && x <= v.x1 * k && y >= v.y0 * k && y <= v.y1 * k;
    };
    canvas.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* a pointer the browser no longer tracks */ }
      const [x, y] = at(e);
      if (!onBox || inView(x, y)) {
        mode = "move";
        jump(e);
      } else {
        mode = "box";
        this.box = { x0: x, y0: y, x1: x, y1: y };
        this.redraw();
      }
    });
    canvas.addEventListener("pointermove", (e) => {
      if (mode === "move") jump(e);
      else if (mode === "box") {
        [this.box.x1, this.box.y1] = at(e);
        this.redraw();
      }
    });
    const end = (e, cancelled = false) => {
      if (mode === "box" && this.box) {
        const b = this.box;
        this.box = null;
        const x0 = Math.min(b.x0, b.x1), x1 = Math.max(b.x0, b.x1), y0 = Math.min(b.y0, b.y1), y1 = Math.max(b.y0, b.y1);
        if (!cancelled) {
          if (x1 - x0 >= MIN_BOX_PX || y1 - y0 >= MIN_BOX_PX) onBox(x0 / this.k, y0 / this.k, x1 / this.k, y1 / this.k);
          else jump(e);
        }
        this.redraw();
      }
      mode = null;
    };
    canvas.addEventListener("pointerup", (e) => end(e));
    canvas.addEventListener("pointercancel", (e) => end(e, true));
    // The cursor says what a drag will do: move the view box, or draw a new one.
    canvas.addEventListener("pointermove", (e) => {
      if (mode || !onBox) return;
      const [x, y] = at(e);
      canvas.style.cursor = inView(x, y) ? "move" : "crosshair";
    });
  }

  rebuild() {
    const g = this.w.grid;
    const ctx = this.base.getContext("2d");
    const k = this.k * this.dpr;
    ctx.fillStyle = "#0d2a47";
    ctx.fillRect(0, 0, this.base.width, this.base.height);
    const cw = g.W * k + 1, ch = g.H * k + 1;
    for (let i = 0; i < g.size; i++) {
      ctx.fillStyle = this.w.colors[i];
      ctx.fillRect((g.cx(i) - g.W / 2) * k, (g.cy(i) - g.H / 2) * k, cw, ch);
    }
    this.redraw();
  }

  redraw() {
    this.sig = "";
    this.draw();
  }

  // Called every map frame: repaints only when the view box moved (or rebuild() changed the thumbnail).
  draw() {
    const v = this.cam.view();
    const b = this.box;
    const sig = `${v.x0},${v.y0},${v.x1},${v.y1}|${b ? `${b.x0},${b.y0},${b.x1},${b.y1}` : ""}`;
    if (sig === this.sig) return;
    this.sig = sig;
    const ctx = this.canvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.base, 0, 0);
    const k = this.k * this.dpr;
    ctx.strokeStyle = "#ffe9a8";
    ctx.lineWidth = 1.5 * this.dpr;
    ctx.strokeRect(v.x0 * k, v.y0 * k, (v.x1 - v.x0) * k, (v.y1 - v.y0) * k);
    if (b) {
      const d = this.dpr;
      const x = Math.min(b.x0, b.x1) * d, y = Math.min(b.y0, b.y1) * d;
      const bw = Math.abs(b.x1 - b.x0) * d, bh = Math.abs(b.y1 - b.y0) * d;
      ctx.fillStyle = "rgba(255,233,168,.18)";
      ctx.fillRect(x, y, bw, bh);
      ctx.setLineDash([4 * d, 3 * d]);
      ctx.strokeStyle = "#fff6d8";
      ctx.lineWidth = 1.5 * d;
      ctx.strokeRect(x, y, bw, bh);
      ctx.setLineDash([]);
    }
  }
}
