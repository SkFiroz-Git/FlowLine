// Structured layout. Parallel branches share rows so jumps can use the gaps
// between rows. Coordinates are relative to the entry point of each block.
const NS = "http://www.w3.org/2000/svg";
function svg(tag, attrs, text) {
  const el = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  if (text !== undefined) el.textContent = text;
  return el;
}
const ink = "#24334d",
  wire = "#64748b",
  green = "#08795e",
  red = "#bd4354";
const colors = {
  start: [ink, ink, "white"],
  end: [ink, ink, "white"],
  process: ["#f1f4ff", "#778bd4", "#233662"],
  if: ["#fff4d9", "#d39a31", "#74440c"],
  loop: ["#fff4d9", "#d39a31", "#74440c"],
  input: ["#e1f7f3", "#39a68e", "#085344"],
  output: ["#e1f7f3", "#39a68e", "#085344"],
  return: ["#e1f7f3", "#39a68e", "#085344"],
  raise: ["#fff0f0", "#d86d76", "#993547"],
  definition: ["#f1edff", "#9582d5", "#533990"],
  summary: ["#f6f6fa", "#9298aa", "#384461"],
  break: ["#fff0f0", "#d86d76", "#993547"],
  continue: ["#f1edff", "#9582d5", "#533990"],
};
const mono = "Consolas, 'Liberation Mono', 'DejaVu Sans Mono', monospace";
const sans = "Segoe UI, Arial, sans-serif";
const ctx = document.createElement("canvas").getContext("2d");
ctx.font = "14px " + mono;
function measure(raw, kind) {
  const decision = kind === "if" || kind === "loop";
  const lines = [];
  const chars = Array.from(raw.length > 500 ? raw.slice(0, 500) + "…" : raw);
  let line = "",
    trimmed = false;
  const max = decision ? 210 : 276;
  for (const ch of chars) {
    if (ch === "\n" || ctx.measureText(line + ch).width > max) {
      lines.push(line);
      line = "";
      if (lines.length === 4) {
        trimmed = true;
        break;
      }
      if (ch === "\n") continue;
    }
    line += ch;
  }
  if (trimmed) lines[3] += "…";
  else lines.push(line);
  const w = Math.ceil(Math.max(...lines.map((s) => ctx.measureText(s).width)));
  if (decision) return { lines, w: Math.max(166, w * 1.62 + 56), h: 78 + (lines.length - 1) * 36, trimmed };
  if (["start", "end"].includes(kind)) return { lines, w: 108, h: 36 };
  const extra = ["input", "output"].includes(kind) ? 68 : 40;
  return { lines, w: Math.max(132, w + extra), h: 44 + (lines.length - 1) * 19, trimmed };
}

export function layout(data) {
  const heights = [],
    gaps = [],
    nodes = [],
    edges = [];
  let shortened = false;
  function row(r, h, gap = 39) {
    heights[r] = Math.max(heights[r] || 0, h);
    gaps[r] = Math.max(gaps[r] || 0, gap);
  }
  function plan(items, r) {
    const b = { items, l: 0, r: 0 };
    for (const n of items) {
      Object.assign(n, measure(n.text, n.kind), { row: r });
      shortened ||= !!n.trimmed;
      row(r++, n.h, n.kind === "if" ? 54 : n.kind === "loop" ? 46 : 39);
      let l = n.w / 2,
        right = l;
      if (n.kind === "if") {
        n.yes = plan(n.body, r);
        n.no = plan(n.other, r);
        const gap = Math.max(220, n.yes.r + n.no.l + 62);
        n.yesX = Math.max(70, Math.min(gap - 70, (gap + n.yes.r - n.no.l) / 2));
        n.noX = gap - n.yesX;
        l = Math.max(l, n.yesX + n.yes.l);
        right = Math.max(right, n.noX + n.no.r);
        r = Math.max(n.yes.next, n.no.next);
        if (n.falls) {
          n.join = r;
          row(r++, 0, 32);
        }
      } else if (n.kind === "loop") {
        n.inside = plan(n.body, r);
        n.left = -(Math.max(l, n.inside.l) + 43);
        n.right = Math.max(right, n.inside.r) + 56;
        l = -n.left;
        right = n.right;
        r = n.inside.next;
        n.back = r;
        row(r++, 0, 32);
        if (!n.infinite && (n.other.length || n.breaks)) {
          n.after = plan(n.other, r);
          r = n.after.next;
          l = Math.max(l, n.after.l);
          right = Math.max(right, n.after.r);
        }
        n.bypass = right + (n.other.length ? 42 : 0);
        if (n.breaks) right = n.bypass;
        if (n.falls) {
          n.join = r;
          row(r++, 0, 32);
        }
      } else if (n.kind === "context") {
        n.inside = plan(n.body, r);
        r = n.inside.next;
        l = Math.max(l, n.inside.l);
        right = Math.max(right, n.inside.r);
      }
      b.l = Math.max(b.l, l);
      b.r = Math.max(b.r, right);
    }
    b.next = r;
    return b;
  }
  const items = [{ kind: "start", text: "Start", line: data.start }, ...data.body];
  if (data.falls) items.push({ kind: "end", text: "End", line: 0 });
  const root = plan(items, 0);
  const top = [];
  let y = 26;
  for (let i = 0; i < heights.length; i++) {
    top.push(y);
    y += heights[i] + gaps[i];
  }
  const height = y - gaps.at(-1) + 26;
  const width = root.l + root.r + 72;
  function place(n, x, y) {
    Object.assign(n, { id: nodes.length, x, y, bottom: y + n.h / 2, top: y - n.h / 2, out: [] });
    nodes.push(n);
    return n;
  }
  function join(x, r) {
    return place({ kind: "join", h: 0, w: 0 }, x, top[r] + heights[r] / 2);
  }
  function link(a, b, via = [], label = "", color = wire, caption = null, ends = null) {
    const points = [[a.x, a.bottom], ...via, ends || [b.x, b.top]];
    const edge = { a, b, points, label, color, caption, id: edges.length };
    edges.push(edge);
    a.out.push(edge);
  }
  // A port represents the pending connection to the next statement.
  function outgoing(a) {
    if (!a) return null;
    return (dest, repeat, turn) => {
      if (repeat) repeat(a, turn);
      else link(a, dest, a.x !== dest.x ? [[a.x, dest.y]] : []);
    };
  }
  function emit(block, x, port, loop) {
    for (const n of block.items) {
      place(n, x, top[n.row] + heights[n.row] / 2);
      port(n);
      port = outgoing(n);
      if (n.kind === "if") {
        const forkY = top[n.row] + heights[n.row] + 19;
        const merge = n.falls ? join(x, n.join) : null;
        for (const sign of [-1, 1]) {
          const branchX = sign < 0 ? x - n.yesX : x + n.noX;
          const branch = sign < 0 ? n.yes : n.no;
          const start = (dest) => {
            const via = [
              [x, forkY],
              [branchX, forkY],
            ];
            if (dest === merge) via.push([branchX, merge.y]);
            link(n, dest, via, sign < 0 ? "Yes" : "No", sign < 0 ? green : red, [branchX, forkY + 15]);
          };
          const tail = emit(branch, branchX, start, loop);
          if (tail && merge) tail(merge);
        }
        port = outgoing(merge);
      } else if (n.kind === "loop") {
        const merge = n.falls ? join(x, n.join) : null;
        const left = x + n.left,
          right = x + n.right;
        const backY = top[n.back] + heights[n.back] / 2;
        function repeat(a, turn) {
          link(
            a,
            n,
            [
              [a.x, turn],
              [left, turn],
              [left, n.y],
            ],
            "",
            wire,
            null,
            [x - n.w / 2, n.y],
          );
        }
        const tail = emit(
          n.inside,
          x,
          (dest) => link(n, dest, [], n.iteration ? "Next" : "Yes", green, [x, n.bottom + 19]),
          { merge, repeat, exit: x + n.bypass },
        );
        if (tail) tail(null, repeat, backY);
        if (!n.infinite) {
          const leave = (dest) => {
            const turn = n.after?.items.length ? backY + 14 : (merge?.y ?? backY);
            link(
              n,
              dest,
              [
                [right, turn],
                [x, turn],
              ],
              n.iteration ? "Done" : "No",
              red,
              [right, n.y + 22],
            );
            edges.at(-1).points[0] = [x + n.w / 2, n.y];
            edges.at(-1).points.splice(1, 0, [right, n.y]);
          };
          const end = n.after?.items.length ? emit(n.after, x, leave, loop) : leave;
          if (end && merge) end(merge);
        }
        port = outgoing(merge);
      } else if (n.kind === "context") {
        port = emit(n.inside, x, port, loop);
      } else if (n.kind === "break" || n.kind === "continue") {
        const turn = top[n.row] + heights[n.row] + 16;
        if (n.kind === "continue") loop.repeat(n, turn);
        else
          link(n, loop.merge, [
            [x, turn],
            [loop.exit, turn],
            [loop.exit, loop.merge.y],
          ]);
        port = null;
      } else if (n.kind === "return" || n.kind === "raise") port = null;
    }
    return port;
  }
  emit(root, root.l + 36, () => {}, null);
  return { nodes, edges, width, height, shortened };
}

function pathData(points) {
  const pts = points.filter(([x, y], i) => !i || x !== points[i - 1][0] || y !== points[i - 1][1]);
  let path = "M" + pts[0].join(" ");
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i],
      prev = pts[i - 1],
      next = pts[i + 1];
    const radius = Math.min(
      7,
      Math.hypot(x - prev[0], y - prev[1]) / 2,
      Math.hypot(x - next[0], y - next[1]) / 2,
    );
    const near = (p) => [x + Math.sign(p[0] - x) * radius, y + Math.sign(p[1] - y) * radius].join(" ");
    path += " L" + near(prev) + " Q" + x + " " + y + " " + near(next);
  }
  return path + " L" + pts.at(-1).join(" ");
}

export function draw(graph, title) {
  const { width, height, nodes, edges } = graph;
  const s = svg("svg", { xmlns: NS, width, height, viewBox: "0 0 " + width + " " + height, role: "img" });
  s.append(svg("title", {}, title));
  const defs = svg("defs", {});
  s.append(defs);
  for (const color of [wire, green, red]) {
    const marker = svg("marker", {
      id: "arrow" + color.slice(1),
      viewBox: "0 0 10 10",
      refX: 9,
      refY: 5,
      markerWidth: 6,
      markerHeight: 6,
      orient: "auto-start-reverse",
    });
    marker.append(svg("path", { d: "M0 0L10 5L0 10Z", fill: color }));
    defs.append(marker);
  }
  for (const e of edges) {
    const a = {
      d: pathData(e.points),
      fill: "none",
      stroke: e.color,
      "stroke-width": 1.65,
      "stroke-linejoin": "round",
    };
    if (e.b.kind !== "join") a["marker-end"] = "url(#arrow" + e.color.slice(1) + ")";
    s.append(svg("path", a));
  }
  for (const e of edges.filter((e) => e.caption)) {
    const [x, y] = e.caption,
      w = e.label.length * 8 + 10;
    s.append(svg("rect", { x: x - w / 2, y: y - 9, width: w, height: 18, rx: 3, fill: "#ffffff" }));
    s.append(
      svg(
        "text",
        {
          x,
          y: y + 4,
          "text-anchor": "middle",
          fill: e.color,
          "font-family": sans,
          "font-size": 12,
          "font-weight": 600,
        },
        e.label,
      ),
    );
  }
  for (const n of nodes) {
    if (n.kind === "join") {
      s.append(svg("circle", { cx: n.x, cy: n.y, r: 3.3, fill: wire }));
      continue;
    }
    const g = svg("g", { transform: "translate(" + n.x + " " + n.y + ")", "data-node": n.id });
    const [fill, stroke, color] = colors[n.kind] || colors.process;
    const base = { fill, stroke, "stroke-width": 1.5, "stroke-linejoin": "round" };
    const w = n.w / 2,
      h = n.h / 2;
    const terminal = ["start", "end", "return", "raise"].includes(n.kind);
    if (n.kind === "if" || n.kind === "loop") {
      g.append(
        svg("polygon", {
          ...base,
          points: [
            [0, -h],
            [w, 0],
            [0, h],
            [-w, 0],
          ].join(" "),
        }),
      );
    } else if (["input", "output"].includes(n.kind)) {
      g.append(
        svg("polygon", {
          ...base,
          points: [
            [-w + 17, -h],
            [w, -h],
            [w - 17, h],
            [-w, h],
          ].join(" "),
        }),
      );
    } else {
      if (n.kind === "summary") base["stroke-dasharray"] = "5 3";
      g.append(svg("rect", { ...base, x: -w, y: -h, width: n.w, height: n.h, rx: terminal ? h : 5 }));
    }
    const cap = n.kind === "start" || n.kind === "end";
    n.lines.forEach((line, i) =>
      g.append(
        svg(
          "text",
          {
            x: 0,
            y: 5 + (i - (n.lines.length - 1) / 2) * 19,
            "text-anchor": "middle",
            "font-family": cap ? sans : mono,
            "font-size": 14,
            "font-weight": cap ? 600 : 400,
            fill: color,
          },
          line,
        ),
      ),
    );
    g.append(svg("title", {}, (n.line ? "Line " + n.line + " · " : "") + n.text.slice(0, 1500)));
    s.append(g);
  }
  return s;
}
