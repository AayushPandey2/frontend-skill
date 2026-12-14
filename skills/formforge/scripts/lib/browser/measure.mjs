/**
 * In-page DOM, CSSOM, typography, geometry, accessibility, and performance snapshot.
 * Incorporates clipped-heading, split-identifier, and accessible-label checks migrated
 * from legacy skills/formforge/scripts/inspect.js and V4 dom.mjs.
 */
export async function measureDomSnapshot() {
  await document.fonts.ready;
  const root = document.documentElement;
  const width = root.clientWidth;
  const controlSelector =
    "button,a[href],input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab],[role=switch],[role=link],[onclick]";
  const all = [...document.body.querySelectorAll("*")];

  const pathOf = (e) => {
    if (!e || e === document.body) return "body";
    if (e.id) return "#" + CSS.escape(e.id);
    const parent = e.parentElement;
    if (!parent) return e.localName;
    const pos = [...parent.children].indexOf(e) + 1;
    return pathOf(parent) + " > :nth-child(" + pos + ")";
  };

  const visible = (e) =>
    Boolean(e) &&
    e.getClientRects().length > 0 &&
    getComputedStyle(e).visibility === "visible" &&
    e.getBoundingClientRect().width > 0 &&
    e.getBoundingClientRect().height > 0;

  // Applicable rounded surfaces inspection (physical + logical + percentage radii)
  const surfaces = [];
  for (const e of all.filter(visible)) {
    const cs = getComputedStyle(e);
    const rect = e.getBoundingClientRect();
    const painted =
      cs.backgroundColor !== "rgba(0, 0, 0, 0)" ||
      cs.boxShadow !== "none" ||
      cs.backgroundImage !== "none" ||
      ["Top", "Right", "Bottom", "Left"].every((k) => parseFloat(cs["border" + k + "Width"]) > 0);
    if (!painted || e.namespaceURI !== "http://www.w3.org/1999/xhtml") continue;
    if (e.matches("hr,br,img,video,canvas,[role=separator],svg,path")) continue;
    if (e.closest("[data-ff-joined-group]") && e.hasAttribute("data-ff-joined-item")) continue;

    const isControl = e.matches(controlSelector);
    const kind = isControl ? "control" : e.matches("dialog,[role=dialog]") ? "dialog" : "card";
    if (kind === "card" && rect.width >= innerWidth && e.matches("header,footer,main,section,body>div")) continue;
    if (kind === "card" && !e.matches("div,form,aside,article,section,figure,fieldset,nav,li,details,[data-surface]")) continue;
    // Skip unboxed layout wrappers that have no border and match body background
    if (kind === "card" && !e.hasAttribute("data-surface") && cs.boxShadow === "none" && parseFloat(cs.borderTopWidth) === 0 && cs.backgroundColor === getComputedStyle(document.body).backgroundColor) {
      continue;
    }

    const radii = ["TopLeft", "TopRight", "BottomLeft", "BottomRight"].map((corner) => {
      const parts = cs["border" + corner + "Radius"].split(" ");
      const pair = parts.length === 1 ? [parts[0], parts[0]] : [parts[0], parts[1]];
      return pair.map((v, i) => (v.endsWith("%") ? (parseFloat(v) * (i ? rect.height : rect.width)) / 100 : parseFloat(v)));
    });

    let effectiveRadii = radii.flat();
    if (isControl) {
      const group = e.closest('[role="group"]');
      if (group && /flex/.test(getComputedStyle(group).display)) {
        const groupBtns = [...group.querySelectorAll(':scope > button, :scope > a[href], :scope > [role="button"]')].filter(visible);
        const gIdx = groupBtns.indexOf(e);
        if (groupBtns.length >= 2 && gIdx >= 0) {
          if (gIdx === 0) effectiveRadii = [...radii[0], ...radii[2]];
          else if (gIdx === groupBtns.length - 1) effectiveRadii = [...radii[1], ...radii[3]];
          else continue;
        }
      }
    }

    surfaces.push({
      selector: pathOf(e),
      kind,
      radii,
      minRadiusPx: Math.min(...effectiveRadii, rect.width / 2, rect.height / 2),
    });
  }

  // Migrated from inspect.js: heading clipping, heading hierarchy, split identifiers, label mismatch
  const inspectIssues = [];
  const normalize = (v) => String(v || "").toLowerCase().replace(/\s+/g, " ").trim();
  const clippedHeading = (heading) => {
    const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (walker.nextNode()) {
      const text = walker.currentNode;
      const parent = text.parentElement;
      if (!text.data.trim() || !visible(parent) || parent.closest("[aria-hidden=true],svg")) continue;
      range.selectNodeContents(text);
      const rects = [...range.getClientRects()];
      for (let box = parent; box && box !== root; box = box.parentElement) {
        const mode = getComputedStyle(box).overflowX;
        if (mode === "auto" || mode === "scroll") break;
        if (mode !== "hidden" && mode !== "clip") continue;
        const b = box.getBoundingClientRect();
        if (b.width > 1 && rects.some((r) => r.width > 0 && (r.left < b.left - 1 || r.right > b.right + 1))) {
          return true;
        }
      }
    }
    return false;
  };

  let headingLevel = 0;
  for (const el of all.filter(visible)) {
    if (el.matches("h1,h2,h3,h4,h5,h6") && !el.closest("[aria-hidden=true]")) {
      const lvl = Number(el.localName[1]);
      if (headingLevel && lvl > headingLevel + 1) {
        inspectIssues.push({ selector: pathOf(el), issue: "heading-level-skipped" });
      }
      if (clippedHeading(el)) {
        inspectIssues.push({ selector: pathOf(el), issue: "clipped-heading" });
      }
      headingLevel = lvl;
    }
    if (el.matches("th,td,button,[role=button]") && el.childElementCount === 0 && /^[A-Za-z0-9]{2,16}$/.test(el.textContent.trim())) {
      const range = document.createRange();
      range.selectNodeContents(el);
      const lines = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top)));
      if (lines.size > 1) {
        inspectIssues.push({ selector: pathOf(el), issue: "split-identifier" });
      }
    }
    if (el.matches("button,a[href],[role=button],[role=link]")) {
      const cs = getComputedStyle(el);
      if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0 && ["clip", "hidden"].includes(cs.overflowX)) {
        inspectIssues.push({ selector: pathOf(el), issue: "clipped-control" });
      }
      const aria = el.getAttribute("aria-label");
      if (aria && !el.hasAttribute("aria-labelledby")) {
        const vis = normalize(el.innerText);
        if (/[\p{Letter}\p{Number}]/u.test(vis) && !normalize(aria).includes(vis)) {
          inspectIssues.push({ selector: pathOf(el), issue: "accessible-name-mismatch" });
        }
      }
    }
  }

  const missingLabel = (sel) =>
    all
      .filter((e) => e.matches(sel) && visible(e) && !e.getAttribute("aria-label") && !e.querySelector("title") && e.getAttribute("aria-hidden") !== "true")
      .map(pathOf);

  const count = (sel) => all.filter((e) => e.matches(sel) && visible(e)).length;

  const parseRgba = (str) => {
    const m = String(str || "").match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i);
    if (!m) return null;
    return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
  };
  const relLum = ([r, g, b]) => {
    const f = (c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const effectiveBg = (el) => {
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const c = parseRgba(getComputedStyle(cur).backgroundColor);
      if (c && c[3] > 0.2) return c;
      cur = cur.parentElement;
    }
    return [255, 255, 255, 1];
  };
  const contrastSamples = [];
  for (const el of all.filter((e) => e.matches("h1,h2,h3,h4,p,button,a[href],figcaption") && visible(e))) {
    const txt = (el.innerText || "").trim();
    if (!txt) continue;
    const cs = getComputedStyle(el);
    const fg = parseRgba(cs.color);
    if (!fg || fg[3] === 0) continue;
    const bg = effectiveBg(el);
    const l1 = relLum(fg);
    const l2 = relLum(bg);
    const ratio = Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
    const fsPx = parseFloat(cs.fontSize) || 16;
    const isLarge = fsPx >= 24 || (fsPx >= 18.66 && Number(cs.fontWeight) >= 700);
    contrastSamples.push({ selector: pathOf(el), ratio, required: isLarge ? 3.0 : 4.5, fg: cs.color, bg: `rgb(${bg[0]}, ${bg[1]}, ${bg[2]})` });
  }

  return {
    width,
    overflow: root.scrollWidth - innerWidth,
    mainCount: count("main"),
    headings: all.filter((e) => e.matches("h1,h2,h3") && visible(e)).map((e) => e.innerText.trim()),
    bodyText: document.body.innerText,
    bodyFont: getComputedStyle(document.body).fontFamily,
    fonts: [...document.fonts].map((f) => ({ family: f.family, status: f.status, weight: f.weight })),
    surfaces,
    contrastSamples,
    inspectIssues,
    controls: all
      .filter((e) => e.matches(controlSelector))
      .map((e) => {
        const labelText = (e.labels && e.labels[0]?.innerText) || e.closest("label")?.innerText || "";
        const labelledBy = (e.getAttribute("aria-labelledby") || "")
          .split(/\s+/)
          .map((id) => document.getElementById(id)?.innerText || "")
          .join(" ");
        return {
          selector: pathOf(e),
          tag: e.localName,
          visible: visible(e),
          text: (e.innerText || "").trim(),
          accessibleName:
            e.getAttribute("aria-label") ||
            labelledBy.trim() ||
            labelText.trim() ||
            (e.innerText || "").trim() ||
            e.getAttribute("title") ||
            e.getAttribute("placeholder") ||
            "",
          ref: e.closest("[data-reference]")?.dataset.reference || null,
          bg: getComputedStyle(e).backgroundColor,
          border: getComputedStyle(e).borderWidth,
        };
      }),
    backgrounds: all
      .concat(document.body)
      .filter((e) => visible(e) && (getComputedStyle(e).backgroundImage !== "none" || /ff-bg-/.test(e.className)))
      .map((e) => ({ className: String(e.className), backgroundImage: getComputedStyle(e).backgroundImage })),
    images: [...document.images].map((img) => ({
      selector: pathOf(img),
      complete: img.complete,
      naturalWidth: img.naturalWidth,
      hasAlt: img.hasAttribute("alt"),
      hasDimensions: img.hasAttribute("width") && img.hasAttribute("height"),
    })),
    svgCount: count("svg"),
    badIcons: missingLabel("svg"),
    diagramCount: count("[data-diagram]"),
    badDiagrams: missingLabel("[data-diagram]"),
    sceneCount: count("[data-scene]"),
    canvasCount: count("canvas"),
    webglContexts: window.__ffContexts?.size || 0,
    runningAnimations: document.getAnimations().filter((a) => a.playState === "running").length,
    transferBytes: [
      ...performance.getEntriesByType("navigation"),
      ...performance.getEntriesByType("resource"),
    ].reduce((sum, x) => sum + (x.encodedBodySize || 0), 0),
    lcpMs: window.__ffLcpMs ?? null,
    cls: window.__ffCls ?? 0,
  };
}

export function trackBrowserSignalsInit() {
  const original = HTMLCanvasElement.prototype.getContext;
  window.__ffContexts = new Set();
  HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    const ctx = original.call(this, type, ...args);
    if (ctx && String(type).includes("webgl")) {
      window.__ffContexts.add(ctx);
      this.addEventListener("webglcontextlost", () => window.__ffContexts.delete(ctx), { once: true });
    }
    return ctx;
  };
  try {
    window.__ffCls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) window.__ffCls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
    new PerformanceObserver((list) => {
      const entries = list.getEntries();
      if (entries.length) window.__ffLcpMs = entries[entries.length - 1].startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
  } catch {
    // PerformanceObserver optional in constrained contexts
  }
}
