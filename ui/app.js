import { layout, draw } from "./chart.js";
const $ = (id) => document.getElementById(id);
const code = $("code"),
  canvas = $("canvas"),
  scope = $("scope"),
  surface = $("surface");
const icons = {
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  down: "M6 9l6 6 6-6",
  close: "M6 6l12 12M18 6L6 18",
  folder: "M3 18V5h7l2 3h9v3M3 19l2-8h17l-2 8H3Z",
  save: "M4 3h12l5 5v13H4V3ZM8 3v7h8V3M8 21v-7h9v7",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  copy: "M8 8h12v13H8ZM4 16V3h11",
  code: "M7 6l-5 6 5 6M17 6l5 6-5 6M14 3l-4 18",
  flow: "M9 3h6v5H9ZM3 16h6v5H3ZM15 16h6v5h-6ZM12 8v4M6 16v-4h12v4",
  play: "M6 4l13 8-13 8Z",
  expand: "M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5",
  fit: "M3 8V4h4m10 0h4v4m0 8v4h-4M7 20H3v-4M7 8h10v8H7Z",
  photo: "M3 4h18v16H3ZM3 17l5-5 4 4 4-5 5 6M8 8h1",
  layers: "M2 8l10-5 10 5-10 5ZM2 12l10 5 10-5M2 16l10 5 10-5",
  printer: "M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6Z",
  back: "M20 12H4m7-7-7 7 7 7",
};
document.querySelectorAll("[data-icon]").forEach((el) => {
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("width", 16);
  icon.setAttribute("height", 16);
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  icon.innerHTML =
    '<path d="' +
    icons[el.dataset.icon] +
    '" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/>';
  el.prepend(icon);
});
const samples = [
  [
    "Delivery charges",
    "delivery.py",
    `# Calculate the delivery charge
subtotal = 650

if subtotal >= 500:
    shipping = 0
else:
    shipping = 40

total = subtotal + shipping
print(f"Total: {total}")`,
  ],
  [
    "Even or odd",
    "parity.py",
    `n = int(input("Enter a number: "))

if n % 2 == 0:
    print("Even")
else:
    print("Odd")`,
  ],
  [
    "Loop with a running total",
    "total.py",
    `prices = [120, 80, 50]
total = 0

for price in prices:
    total += price

print(total)`,
  ],
  [
    "Break and continue",
    "search.py",
    `numbers = [0, 3, 8, 9]

for n in numbers:
    if n == 0:
        continue
    if n % 2 == 0:
        print(n)
        break
else:
    print("No match")`,
  ],
  [
    "Function and returns",
    "grade.py",
    `def grade(marks):
    if marks >= 80:
        return "A"
    elif marks >= 60:
        return "B"
    return "C"

print(grade(76))`,
    "grade  (L1)",
  ],
  [
    "Input validation",
    "validate.py",
    `try:
    age = int(input("Age: "))
except ValueError:
    print("Enter a number")
else:
    print(age)`,
  ],
  [
    "While loop",
    "countdown.py",
    `count = 5

while count > 0:
    print(count)
    count -= 1

print("Go!")`,
  ],
];
let name = "untitled.py",
  baseline = "",
  graph = null,
  zoom = 1,
  tx = 0,
  ty = 0,
  autoFit = true;
let timer,
  revision = 0,
  errorLine = 0,
  noticeTimer,
  history = [],
  active = null,
  sourceScope = "Module";
const dirty = () => code.value !== baseline;
function info(message) {
  $("toast").textContent = message;
  $("toast").hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => ($("toast").hidden = true), 3200);
}
function setStatus(value, warn = false) {
  $("status").textContent = value;
  $("status").classList.toggle("warn", warn);
}
function title() {
  $("name").textContent = name;
  $("name").title = name;
  $("dirty").hidden = !dirty();
  document.title = (dirty() ? "* " : "") + name + " · Flowline";
}
function replace(source, fileName, selected = "Module") {
  if (dirty() && !confirm("Discard your unsaved edits to " + name + "?")) return;
  name = fileName;
  code.value = source;
  baseline = code.value;
  sourceScope = selected;
  code.setSelectionRange(0, 0);
  code.scrollTop = code.scrollLeft = 0;
  document.body.classList.remove("full");
  update(0);
  code.focus();
}
window.addEventListener("beforeunload", (e) => {
  if (dirty()) {
    e.preventDefault();
    e.returnValue = "";
  }
});
$("new").onclick = () => replace("", "untitled.py");
$("open").onclick = () => $("file").click();
async function openFile(file) {
  if (!file) return;
  if (file.size > 262144) return info("Choose a Python file up to 256 KiB.");
  try {
    const source = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    if (source.includes("\0")) throw Error();
    replace(source, file.name);
  } catch {
    info("Could not open this file. Choose a UTF-8 Python text file.");
  }
}
$("file").onchange = (e) => {
  openFile(e.target.files[0]);
  e.target.value = "";
};
window.ondragover = (e) => {
  e.preventDefault();
  document.body.classList.add("drag");
};
window.ondragleave = (e) => {
  if (!e.relatedTarget) document.body.classList.remove("drag");
};
window.ondrop = (e) => {
  e.preventDefault();
  document.body.classList.remove("drag");
  openFile(e.dataTransfer.files[0]);
};
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(code.value);
    info("Code copied.");
  } catch {
    code.focus();
    code.select();
    info("Press Ctrl+C to copy the selection.");
  }
};
function menuClose() {
  document.querySelectorAll("[aria-controls]").forEach((b) => {
    b.setAttribute("aria-expanded", "false");
    $(b.getAttribute("aria-controls")).hidden = true;
  });
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[aria-controls]"),
    open = b?.getAttribute("aria-expanded") === "true";
  menuClose();
  if (b && !open) {
    b.setAttribute("aria-expanded", "true");
    $(b.getAttribute("aria-controls")).hidden = false;
  }
});
for (const [text, file, src, sel] of samples) {
  const b = document.createElement("button");
  b.textContent = text;
  b.onclick = () => replace(src, file, sel);
  $("samples").append(b);
}

// The textarea owns editing, selection and undo. The layer under it is display-only.
const token =
  /("""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|(#.*)|(\b(?:True|False|None|and|as|assert|async|await|break|case|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|match|nonlocal|not|or|pass|raise|return|try|while|with|yield)\b)|(\b\d+(?:\.\d+)?\b)|(\b\w+(?=\())|([=+\-*/%><!&|^~:]+)/g;
function highlight() {
  const src = code.value,
    frag = document.createDocumentFragment();
  let i = 0;
  if (src.length < 80000)
    for (const m of src.matchAll(token)) {
      frag.append(src.slice(i, m.index));
      const span = document.createElement("span");
      span.className = ["str", "comment", "kw", "num", "func", "op"][
        m.slice(1).findIndex((v) => v !== undefined)
      ];
      span.textContent = m[0];
      frag.append(span);
      i = m.index + m[0].length;
    }
  frag.append(src.slice(i) + "\n");
  $("paint").replaceChildren(frag);
  const lines = Math.min(6000, src.split("\n").length);
  if ($("numbers").childElementCount !== lines) {
    const gutter = document.createDocumentFragment();
    for (let j = 1; j <= lines; j++) {
      const d = document.createElement("div");
      d.textContent = j;
      gutter.append(d);
    }
    $("numbers").replaceChildren(gutter);
  }
  cursor();
  sync();
}
function caret() {
  const at = code.selectionDirection === "backward" ? code.selectionStart : code.selectionEnd;
  const prefix = code.value.slice(0, at);
  return [prefix.split("\n").length, at - prefix.lastIndexOf("\n")];
}
function cursor() {
  const [line, col] = caret();
  $("cursor").textContent = "Ln " + line + ", Col " + col;
  $("numbers").querySelector(".active")?.classList.remove("active");
  $("numbers").children[line - 1]?.classList.add("active");
  $("current").classList.toggle("bad", line === errorLine);
  $("current").style.top = 19 + (line - 1) * 26 - code.scrollTop + "px";
}
function sync() {
  $("paint").scrollLeft = code.scrollLeft;
  $("paint").scrollTop = code.scrollTop;
  $("numbers").style.transform = "translateY(" + -code.scrollTop + "px)";
  cursor();
}
code.onscroll = sync;
document.addEventListener("selectionchange", () => {
  if (document.activeElement === code) cursor();
});
code.onclick = () => {
  if (active || !graph || $("walk").disabled) return;
  const [line] = caret();
  mark(graph.nodes.find((n) => n.line === line));
};
function go(line, focus = true) {
  if (!line) return;
  const lines = code.value.split("\n"),
    start = lines.slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0);
  if (focus) code.focus({ preventScroll: true });
  code.setSelectionRange(start, start);
  const pos = (line - 1) * 26 + 19;
  if (pos < code.scrollTop || pos + 26 > code.scrollTop + code.clientHeight)
    code.scrollTop = pos - code.clientHeight / 3;
  code.scrollLeft = 0;
  sync();
}
$("jump").onclick = () => go(errorLine);
$("numbers").onmousedown = (e) => {
  e.preventDefault();
  const line = Number(e.target.textContent);
  if (!line || e.target === $("numbers")) return;
  go(line);
  const n = graph?.nodes.find((n) => n.line === line);
  if (n && !$("walk").disabled) {
    endWalk();
    mark(n, true);
  }
};
code.onkeydown = (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const a = code.selectionStart,
    b = code.selectionEnd,
    s = code.value;
  const begin = s.lastIndexOf("\n", a - 1) + 1;
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    const line = s.slice(begin, a);
    insert("\n" + line.match(/^[ \t]*/)[0] + (/:\s*(#.*)?$/.test(line) ? "    " : ""));
  } else if (e.key === "Tab") {
    e.preventDefault();
    if (a === b && !e.shiftKey) return insert(" ".repeat(4 - ((a - begin) % 4)));
    const end = b > a && s[b - 1] === "\n" ? b - 1 : b;
    const segment = s.slice(begin, end);
    const value = e.shiftKey ? segment.replace(/^( {1,4}|\t)/gm, "") : segment.replace(/^/gm, "    ");
    if (value === segment) return;
    code.setSelectionRange(begin, end);
    insert(value);
    if (a !== b) code.setSelectionRange(begin, begin + value.length);
  }
};
function insert(value) {
  if (!document.execCommand("insertText", false, value)) {
    code.setRangeText(value, code.selectionStart, code.selectionEnd, "end");
    update();
  }
}
function update(delay = 300) {
  revision++;
  clearTimeout(timer);
  endWalk();
  title();
  errorLine = 0;
  $("numbers").querySelector(".bad")?.classList.remove("bad");
  highlight();
  $("notice").hidden = $("notes").hidden = true;
  $("export").disabled = $("walk").disabled = true;
  menuClose();
  setStatus("Updating…", true);
  timer = setTimeout(() => analyze(revision), delay);
}
code.oninput = () => update();
scope.onchange = () => {
  sourceScope = scope.value;
  update(0);
};
async function analyze(id) {
  try {
    const res = await fetch("analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source: code.value, scope: sourceScope }),
    });
    const data = await res.json();
    if (id !== revision) return;
    if (data.scopes) {
      scope.replaceChildren(...data.scopes.map((s) => new Option(s, s)));
      sourceScope = data.selected || "Module";
      scope.value = sourceScope;
      scope.disabled = data.scopes.length < 2;
    }
    if (data.error || data.empty) return failure(data);
    graph = layout(data);
    const drawing = draw(graph, name + " · " + sourceScope);
    $("error").hidden = $("empty").hidden = true;
    canvas.replaceChildren(drawing);
    $("zoom").hidden = false;
    $("export").disabled = $("walk").disabled = false;
    if (graph.shortened) data.notes.push("Long labels end in … Click a node to read its source.");
    $("notes").hidden = !data.notes.length;
    $("notes").textContent = data.notes.length + " note" + (data.notes.length === 1 ? "" : "s");
    $("notice").textContent = data.notes.join("\n\n");
    const decisions = graph.nodes.filter((n) => n.kind === "if" || n.kind === "loop").length;
    $("count").textContent =
      data.count +
      " statement" +
      (data.count === 1 ? "" : "s") +
      "  ·  " +
      decisions +
      " decision" +
      (decisions === 1 ? "" : "s");
    setStatus("Live preview");
    fit();
  } catch (err) {
    if (id === revision)
      failure({
        error:
          "Preview unavailable. Check that the Flowline terminal is open, then edit the code to retry.",
      });
    console.error(err);
  }
}
function failure(data) {
  graph = null;
  canvas.replaceChildren();
  $("count").textContent = "";
  $("zoom").hidden = true;
  $("empty").hidden = !data.empty;
  $("error").hidden = !!data.empty;
  errorLine = data.line || 0;
  $("problem").textContent = errorLine
    ? "Line " + errorLine + (data.column > 0 ? ", column " + data.column : "")
    : "Cannot draw this chart";
  $("detail").textContent = data.error || "";
  $("jump").hidden = !errorLine;
  $("numbers").children[errorLine - 1]?.classList.add("bad");
  cursor();
  setStatus(data.empty ? "Waiting for code" : "Preview paused", true);
}
$("notes").onclick = () => ($("notice").hidden = !$("notice").hidden);
function transform() {
  if (!graph) return;
  canvas.firstChild.style.transform = "translate(" + tx + "px," + ty + "px) scale(" + zoom + ")";
  $("scale").textContent = (zoom < 0.1 ? (zoom * 100).toFixed(1) : Math.round(zoom * 100)) + "%";
}
function fit() {
  if (!graph) return;
  autoFit = true;
  const w = surface.clientWidth,
    h = Math.max(70, surface.clientHeight - 45);
  zoom = Math.min(1.25, w / graph.width, h / graph.height);
  tx = (w - graph.width * zoom) / 2;
  ty = (h - graph.height * zoom) / 2 + 3;
  transform();
}
function scaleTo(z, x = canvas.clientWidth / 2, y = canvas.clientHeight / 2) {
  if (!graph) return;
  autoFit = false;
  const next = Math.max(Math.min(0.05, zoom), Math.min(4, z));
  tx = x - ((x - tx) * next) / zoom;
  ty = y - ((y - ty) * next) / zoom;
  zoom = next;
  transform();
}
$("plus").onclick = () => scaleTo(zoom * 1.25);
$("minus").onclick = () => scaleTo(zoom / 1.25);
$("scale").onclick = () => scaleTo(1);
$("fit").onclick = fit;
$("expand").onclick = () => {
  document.body.classList.toggle("full");
  requestAnimationFrame(fit);
};
new ResizeObserver(() => {
  if (autoFit) fit();
}).observe(surface);
canvas.onwheel = (e) => {
  e.preventDefault();
  const r = canvas.getBoundingClientRect();
  scaleTo(zoom * (e.deltaY > 0 ? 0.88 : 1 / 0.88), e.clientX - r.left, e.clientY - r.top);
};
let drag = null;
canvas.onpointerdown = (e) => {
  if (e.button !== 0) return;
  $("notice").hidden = true;
  drag = { x: e.clientX, y: e.clientY, tx, ty, node: e.target.closest("g")?.dataset.node };
  canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove = (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 3 || drag.moved) {
    drag.moved = true;
    autoFit = false;
    tx = drag.tx + dx;
    ty = drag.ty + dy;
    transform();
  }
};
canvas.onpointerup = () => {
  if (drag && !drag.moved && drag.node !== undefined && graph && !$("walk").disabled) {
    endWalk();
    const n = graph.nodes[drag.node];
    if (n) {
      go(n.line);
      mark(n);
    }
  }
  drag = null;
};
canvas.onpointercancel = () => (drag = null);
$("split").onpointerdown = (e) => $("split").setPointerCapture(e.pointerId);
function resize(width) {
  document.documentElement.style.setProperty("--side", Math.max(28, Math.min(60, width)) + "%");
}
$("split").onpointermove = (e) => {
  if ($("split").hasPointerCapture(e.pointerId)) resize((e.clientX / innerWidth) * 100);
};
$("split").onkeydown = (e) => {
  if (["ArrowLeft", "ArrowRight"].includes(e.key))
    resize(($("editor").clientWidth / innerWidth) * 100 + (e.key === "ArrowLeft" ? -2 : 2));
};

function mark(n, center = false) {
  canvas.querySelector(".focus")?.classList.remove("focus");
  if (!n) return;
  canvas.querySelector('[data-node="' + n.id + '"]')?.classList.add("focus");
  if (center) {
    if (zoom < 0.77) scaleTo(1);
    const x = tx + n.x * zoom,
      y = ty + n.y * zoom;
    if (
      x - (n.w * zoom) / 2 < 5 ||
      x + (n.w * zoom) / 2 > canvas.clientWidth - 5 ||
      y - (n.h * zoom) / 2 < 10 ||
      y + (n.h * zoom) / 2 > canvas.clientHeight - 58
    ) {
      autoFit = false;
      tx = canvas.clientWidth / 2 - n.x * zoom;
      ty = (canvas.clientHeight - 48) / 2 - n.y * zoom;
      transform();
    }
  }
}
function endWalk() {
  active = null;
  history = [];
  mark(null);
  $("steps").hidden = true;
  $("walk").textContent = "Walk through";
  $("walk").prepend(playIcon);
}
const playIcon = $("walk").querySelector("svg");
function step(n) {
  while (n.kind === "join") n = n.out[0].b;
  active = n;
  mark(n, true);
  go(n.line, false);
  $("back").disabled = !history.length;
  $("step").textContent = "Step " + (history.length + 1) + (n.line ? " · Line " + n.line : " · " + n.text);
  $("choices").replaceChildren();
  for (const edge of n.out) {
    const b = document.createElement("button");
    b.textContent = n.out.length > 1 ? edge.label : "Next";
    b.onclick = () => {
      history.push(n);
      step(edge.b);
    };
    $("choices").append(b);
  }
  if (!n.out.length) {
    const b = document.createElement("button");
    b.textContent = "Restart";
    b.onclick = () => {
      history = [];
      step(graph.nodes[0]);
    };
    $("choices").append(b);
  }
}
$("walk").onclick = () => {
  if (active) {
    endWalk();
    fit();
    return;
  }
  $("walk").textContent = "Stop";
  $("steps").hidden = false;
  step(graph.nodes[0]);
  info("Choose each branch yourself. Python code stays inactive.");
};
$("back").onclick = () => step(history.pop());
$("stop").onclick = () => {
  endWalk();
  fit();
};

// Export the entire drawing at its natural dimensions, independent of the viewport.
function download(blob, filename) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function stem() {
  return name.replace(/\.(pyw?|txt)$/i, "");
}
$("save").onclick = async () => {
  const contents = code.value;
  const suggested = stem() + ".py";
  try {
    if (window.showSaveFilePicker) {
      const handle = await window.showSaveFilePicker({
        suggestedName: suggested,
        types: [{ description: "Python source", accept: { "text/plain": [".py"] } }],
      });
      const file = await handle.createWritable();
      await file.write(contents);
      await file.close();
      name = handle.name;
      baseline = contents;
      title();
      info("Saved " + name);
    } else {
      download(new Blob([contents], { type: "text/plain;charset=utf-8" }), suggested);
      info("Download requested. Check your Downloads folder.");
    }
  } catch (e) {
    if (e.name !== "AbortError") {
      download(new Blob([contents]), suggested);
      info("Save dialog unavailable. Check your Downloads folder.");
    }
  }
};
function cleanSVG() {
  const copy = canvas.firstChild.cloneNode(true);
  copy.removeAttribute("style");
  copy.querySelectorAll(".focus").forEach((g) => g.removeAttribute("class"));
  return copy;
}
function svgBlob() {
  return new Blob([new XMLSerializer().serializeToString(cleanSVG())], {
    type: "image/svg+xml;charset=utf-8",
  });
}
$("svg").onclick = () => download(svgBlob(), stem() + ".svg");
$("print").onclick = () => {
  $("paper").replaceChildren(cleanSVG());
  window.print();
};
window.onafterprint = () => $("paper").replaceChildren();
$("png").onclick = async () => {
  const url = URL.createObjectURL(svgBlob()),
    filename = stem() + ".png";
  try {
    const img = new Image(),
      out = document.createElement("canvas");
    const { width, height } = graph;
    const factor = Math.min(2, 12000 / Math.max(width, height), Math.sqrt(24000000 / (width * height)));
    out.width = Math.ceil(width * factor);
    out.height = Math.ceil(height * factor);
    img.src = url;
    await img.decode();
    const ctx = out.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(img, 0, 0, out.width, out.height);
    const blob = await new Promise((resolve) => out.toBlob(resolve, "image/png"));
    if (!blob) throw Error();
    download(blob, filename);
    if (factor < 1) info("Large chart scaled down. SVG preserves the detail.");
  } catch {
    info("PNG export failed. Try SVG for this chart.");
  } finally {
    URL.revokeObjectURL(url);
  }
};
window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if (e.key === "Escape") {
    menuClose();
    $("notice").hidden = true;
    if (active) {
      endWalk();
      fit();
    } else if (document.body.classList.contains("full")) $("expand").click();
  }
  if (e.ctrlKey || e.metaKey) {
    if (key === "s" || key === "o") {
      e.preventDefault();
      $(key === "s" ? "save" : "open").click();
    }
    if (key === "p" && graph && !$("export").disabled) {
      e.preventDefault();
      $("print").click();
    }
  } else if (e.altKey && key === "n") {
    e.preventDefault();
    $("new").click();
  }
});
async function start() {
  try {
    const init = await (await fetch("initial")).json();
    if (init.name) replace(init.source, init.name);
    else replace(samples[0][2], samples[0][1]);
  } catch {
    failure({ error: "Cannot connect. Restart Flowline and open the new local link." });
  }
}
start();
