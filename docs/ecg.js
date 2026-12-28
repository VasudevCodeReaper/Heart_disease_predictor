/*
 * Draws the ECG strip: at rest on the left, at peak exercise on the right.
 *
 * It is to scale, like on real ECG paper: 25 mm for a second and 10 mm for a millivolt.
 * The shape of a beat is made of a few smooth bumps, and the patient's values bend it.
 */

const bump = (t, middle, width, height) => height * Math.exp(-((t - middle) ** 2) / (2 * width ** 2));
const between = (t, from, to) => { const x = Math.min(1, Math.max(0, (t - from) / (to - from))); return x * x * (3 - 2 * x); };

/*
 * The voltage t seconds after the big spike, in mV.
 *   gap      seconds between two beats
 *   thick    0 to 1, a thick heart muscle (LVH) makes the spikes tall
 *   changed  0 to 1, ST-T changes turn the last wave over
 *   sag      how far the piece after the spike is pressed down, in mV
 *   up, down 0 to 1, how much that piece climbs or falls
 */
function voltage(t, { gap, thick, changed, sag = 0, up = 0, down = 0 }) {
  const fast = Math.sqrt(gap);                         // a fast heart shortens the waves
  const last = 0.05 + 0.25 * fast, width = 0.052 * fast;
  const wave = 0.27 * (1 - 1.6 * changed) * (1 - 0.7 * thick) * (1 - 0.5 * down * Math.min(1, sag * 8));

  let mv = bump(t, -0.03 - 0.13 * fast, 0.021, 0.11);  // P, the atria
  mv += bump(t, -0.026, 0.008, -0.07);                 // Q
  mv += bump(t, 0, 0.0105, 1.1 + 0.8 * thick);       // R, the big spike
  mv += bump(t, 0.027, 0.0095, -0.24 - 0.3 * thick);   // S
  mv += bump(t, last, width, wave);                    // T, the heart relaxes

  // the ST piece: 70 ms after the spike ends it is exactly as deep as the patient's value
  const start = 0.04, measured = start + 0.07;
  const tilt = 1 + (t - measured) / 0.07 * (0.45 * down - 0.55 * up);
  const inside = between(t, start - 0.012, start + 0.008) * (1 - between(t, last - width, last + width * 1.4));
  return mv - (sag + 0.05 * changed) * Math.max(0, tilt) * inside;
}

class Strip {
  constructor(canvas) {
    this.canvas = canvas;
    this.pen = 0;
    this.now = { rate: 70, sag: 0, thick: 0, changed: 0, up: 0, down: 0 };
    this.wanted = { ...this.now };
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    if (!width) return;
    const dots = this.dots = Math.min(3, devicePixelRatio || 1);
    this.canvas.width = Math.round(width * dots);
    this.canvas.height = Math.round(height * dots);
    this.width = width;
    this.height = height;
    this.mm = width < 700 ? 5 : 8;                     // pixels for a millimetre
    this.zero = Math.round(height * 0.66 / this.mm / 5) * this.mm * 5;
    this.border = Math.round(width * 0.3 / this.mm / 5) * this.mm * 5;
    this.canvas.parentElement.style.setProperty("--border", `${this.border}px`);
    this.paper = this.printPaper();
    this.draw();
  }

  printPaper() {
    const paper = document.createElement("canvas");
    paper.width = this.canvas.width;
    paper.height = this.canvas.height;
    const pen = paper.getContext("2d");
    pen.scale(this.dots, this.dots);
    pen.fillStyle = "#fff3ef";
    pen.fillRect(0, 0, this.width, this.height);
    for (const [step, colour] of [[1, "#fbe0da"], [5, "#f1b9ae"]]) {
      pen.fillStyle = colour;
      for (let x = 0; x < this.width; x += this.mm * step) pen.fillRect(x, 0, 1, this.height);
      for (let y = 0; y < this.height; y += this.mm * step) pen.fillRect(0, y, this.width, 1);
    }
    return paper;
  }

  /* The height of the trace at one spot of the paper. */
  at(x) {
    const { rate, sag, thick, changed, up, down } = this.now;
    const resting = x < this.border;
    const heart = resting ? { gap: 60 / 70, thick, changed } : { gap: 60 / rate, thick, changed, sag, up, down };
    const seconds = (x - (resting ? 0 : this.border)) / this.mm / 25 - 0.3;
    const beat = Math.max(0, Math.round(seconds / heart.gap));
    let mv = 0;
    for (const near of [beat - 1, beat, beat + 1]) if (near >= 0) mv += voltage(seconds - near * heart.gap, heart);
    return this.zero - mv * 10 * this.mm;
  }

  /* Moves towards the wanted heart and moves the pen on. */
  step(seconds) {
    const part = 1 - Math.exp(-seconds / 0.12);
    for (const key in this.now) this.now[key] += (this.wanted[key] - this.now[key]) * part;
    this.pen = (this.pen + seconds * 25 * this.mm) % this.width;    // the speed of real ECG paper
    this.draw();
  }

  draw() {
    const pen = this.canvas.getContext("2d");
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.drawImage(this.paper, 0, 0);
    pen.scale(this.dots, this.dots);
    pen.lineJoin = "round";

    // where the line would be without any sag
    pen.strokeStyle = "#1d121680";
    pen.lineWidth = 1;
    pen.setLineDash([5, 5]);
    pen.beginPath();
    pen.moveTo(this.border + 10, this.zero + 0.5);
    pen.lineTo(this.width, this.zero + 0.5);
    pen.stroke();
    pen.setLineDash([]);

    // the older the ink, the paler
    const old = this.pen / this.width;
    const ink = pen.createLinearGradient(0, 0, this.width, 0);
    const shade = age => `rgba(29, 18, 22, ${1 - 0.62 * age})`;
    ink.addColorStop(0, shade(old));
    ink.addColorStop(old, shade(0));
    ink.addColorStop(Math.min(1, old + 0.0001), shade(1));
    ink.addColorStop(1, shade(old));
    pen.strokeStyle = ink;
    pen.lineWidth = this.mm < 8 ? 1.9 : 2.4;
    for (const [from, to] of [[0, this.border - 10], [this.border + 10, this.width]]) {
      pen.beginPath();
      for (let x = from; x <= to; x += 0.5) pen.lineTo(x, this.at(x));
      pen.stroke();
    }

    // the pen: fresh paper in front of it and a red dot
    if (!this.still) {
      const fresh = this.mm * 3, x = this.pen * this.dots;
      pen.setTransform(1, 0, 0, 1, 0, 0);
      const wide = Math.min(fresh * this.dots, this.canvas.width - x);
      if (wide > 1) pen.drawImage(this.paper, x, 0, wide, this.canvas.height, x, 0, wide, this.canvas.height);
      pen.scale(this.dots, this.dots);
      if (Math.abs(this.pen - this.border) > 10) {
        const y = this.at(this.pen);
        for (const [size, colour] of [[13, "#d7263d26"], [5.5, "#d7263d"]]) {
          pen.fillStyle = colour;
          pen.beginPath();
          pen.arc(this.pen, y, size, 0, 7);
          pen.fill();
        }
      }
    }
    this.measure(pen);
  }

  /* Shows how deep the ST piece of the second beat is. */
  measure(pen) {
    if (this.now.sag < 0.03) return;
    const second = 25 * this.mm, gap = 60 / this.now.rate * second, spike = this.border + 0.3 * second + gap;
    const x = spike + 0.11 * second, y = this.zero + this.now.sag * 10 * this.mm;
    pen.strokeStyle = pen.fillStyle = "#d7263d";
    pen.lineWidth = 2;
    pen.beginPath();
    pen.moveTo(x, this.zero);
    pen.lineTo(x, y);
    for (const end of [this.zero, y]) {
      pen.moveTo(x - 5, end);
      pen.lineTo(x + 5, end);
    }
    pen.stroke();

    // the label stands above the line, between this spike and the next
    pen.font = `500 ${this.mm < 8 ? 12 : 14}px "Plex Mono", monospace`;
    pen.textAlign = "center";
    const depth = (this.now.sag * 10).toFixed(1), full = `${depth} mm`;
    pen.fillText(pen.measureText(full).width < gap - 2 ? full : depth, Math.min(x + this.mm * 1.6, spike + gap / 2), this.zero - this.mm * 4.6);
  }
}
