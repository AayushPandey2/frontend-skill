// Runs in the page. Inspect computed physical corners after logical-property resolution.
export async function snapshot() {
  await document.fonts.ready;
  const controls =
    "button,a[href],input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab],[role=switch],[onclick]";
  const all = [...document.body.querySelectorAll("*")];
  const selector = (e) =>
    e.id
      ? "#" + CSS.escape(e.id)
      : e === document.body
        ? "body"
        : selector(e.parentElement) +
          " > :nth-child(" +
          ([...e.parentElement.children].indexOf(e) + 1) +
          ")";
  const visible = (e) =>
    e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
    e.getBoundingClientRect().width > 0 &&
    e.getBoundingClientRect().height > 0;
  const surfaces = [];
  for (const e of all.filter(visible)) {
    const style = getComputedStyle(e),
      rect = e.getBoundingClientRect();
    const painted =
      style.backgroundColor !== "rgba(0, 0, 0, 0)" ||
      style.boxShadow !== "none" ||
      style.backgroundImage !== "none" ||
      ["Top", "Right", "Bottom", "Left"].every(
        (k) => parseFloat(style["border" + k + "Width"]) > 0,
      );
    if (
      !painted ||
      e.namespaceURI !== "http://www.w3.org/1999/xhtml" ||
      e.matches("hr,br,img,video,canvas,[role=separator]")
    )
      continue;
    const kind = e.matches(controls)
      ? "control"
      : e.matches("dialog,[role=dialog]")
        ? "dialog"
        : "card";
    if (
      kind === "card" &&
      rect.width >= innerWidth &&
      e.matches("header,footer,main,section,body>div")
    )
      continue;
    if (
      kind === "card" &&
      !e.matches(
        "div,form,aside,article,section,figure,fieldset,nav,li,details,[data-surface]",
      )
    )
      continue;
    const radii = ["TopLeft", "TopRight", "BottomLeft", "BottomRight"].map(
      (k) =>
        style["border" + k + "Radius"]
          .split(" ")
          .flatMap((v, i, list) => (list.length === 1 ? [v, v] : [v]))
          .map((v, i) =>
            v.endsWith("%")
              ? (parseFloat(v) * (i ? rect.height : rect.width)) / 100
              : parseFloat(v),
          ),
    );
    surfaces.push({
      selector: selector(e),
      kind,
      radii,
      min: Math.min(...radii.flat(), rect.width / 2, rect.height / 2),
    });
  }
  const count = (s) => all.filter((e) => e.matches(s) && visible(e)).length;
  const missing = (s) =>
    all
      .filter(
        (e) =>
          e.matches(s) &&
          visible(e) &&
          !e.getAttribute("aria-label") &&
          !e.querySelector("title") &&
          e.getAttribute("aria-hidden") !== "true",
      )
      .map(selector);
  return {
    surfaces,
    controls: all
      .filter((e) => e.matches(controls))
      .map((e) => ({
        selector: selector(e),
        visible: visible(e),
        text: e.innerText,
        ref: e.closest("[data-reference]")?.dataset.reference,
      })),
    declarations: [...document.styleSheets].flatMap((sheet) => {
      try {
        return [...sheet.cssRules]
          .filter((r) => /radius/.test(r.cssText))
          .map((r) => r.cssText);
      } catch {
        return ["unavailable"];
      }
    }),
    headings: all
      .filter((e) => e.matches("h1,h2,h3") && visible(e))
      .map((e) => e.innerText.trim()),
    content: document.body.innerText,
    overflow: document.documentElement.scrollWidth - innerWidth,
    fonts: [...document.fonts].map((f) => [f.family, f.status]),
    bodyFont: getComputedStyle(document.body).fontFamily,
    main: count("main"),
    backgrounds: all
      .concat(document.body)
      .filter(
        (e) => visible(e) && getComputedStyle(e).backgroundImage !== "none",
      )
      .map((e) => [e.className, getComputedStyle(e).backgroundImage]),
    images: [...document.images].map((e) => ({
      selector: selector(e),
      ok:
        e.naturalWidth > 0 &&
        e.hasAttribute("alt") &&
        e.hasAttribute("width") &&
        e.hasAttribute("height"),
    })),
    icons: count("svg"),
    badIcons: missing("svg"),
    diagrams: count("[data-diagram]"),
    badDiagrams: missing("[data-diagram]"),
    scenes: count("[data-scene]"),
    contexts: window.__ffContexts?.size || 0,
    canvas: count("canvas"),
    animations: document
      .getAnimations()
      .filter((a) => a.playState === "running").length,
    bytes: [
      ...performance.getEntriesByType("navigation"),
      ...performance.getEntriesByType("resource"),
    ].reduce((s, x) => s + x.encodedBodySize, 0),
    structure: all
      .filter((e) => e.matches("header,main,article,section,h1,h2,button,img"))
      .map((e) => e.tagName),
  };
}
export function trackGPU() {
  const original = HTMLCanvasElement.prototype.getContext;
  window.__ffContexts = new Set();
  HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    const context = original.call(this, type, ...args);
    if (context && type.includes("webgl")) {
      window.__ffContexts.add(context);
      this.addEventListener(
        "webglcontextlost",
        () => window.__ffContexts.delete(context),
        { once: true },
      );
    }
    return context;
  };
}
