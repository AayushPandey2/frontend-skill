import { limits } from "../engine/core.mjs";
export function system(selected) {
  const get = (k) => selected.find((x) => x.family === k);
  const t = get("typography"),
    layout = get("layouts"),
    bg = get("backgrounds"),
    m = get("motion");
  const tokens = {
    ...get("palettes").tokens,
    disp: t.heading_family,
    body: t.body_family,
    mono: t.mono_family,
    ...t.scale,
    bodySize: t.scale.body,
    weight: 400,
    strong: 700,
    leading: t.body_line_height,
    displayLeading: t.h1_line_height,
    tracking: t.h1_tracking,
    space: "clamp(1rem,3vw,3rem)",
    unit: "0.5rem",
    max: layout.max_width,
    grid: "repeat(12,minmax(0,1fr))",
    radius: limits.control_range[0] + "px",
    card: limits.card_range[0] + "px",
    shadow: "0 6px 20px #0001",
    duration: m.duration,
    ease: m.easing,
    overlay: 10,
  };
  tokens.body = t.body_family;
  return (
    ":root{" +
    Object.entries(tokens)
      .map(([k, v]) => "--ff-" + k.replaceAll("_", "-") + ":" + v)
      .join(";") +
    "}\n" +
    bg.css +
    `
 *{box-sizing:border-box} body{margin:0;color:var(--ff-text);background-color:var(--ff-bg);font:var(--ff-bodySize)/var(--ff-leading) var(--ff-body);overflow-wrap:anywhere}
 main{max-width:var(--ff-max);margin:auto;padding:var(--ff-space)}
 h1{font:var(--ff-strong) var(--ff-h1)/var(--ff-displayLeading) var(--ff-disp);letter-spacing:var(--ff-tracking)}
 button,input,select,textarea{border-radius:var(--ff-radius)}
 button{cursor:pointer;transition:transform var(--ff-duration) var(--ff-ease)}
 button:active{transform:translateY(1px)}
 :focus-visible{outline:3px solid var(--ff-focus);outline-offset:4px}
 @media(prefers-reduced-motion:reduce){*,*:before,*:after{transition:none!important;animation:none!important;scroll-behavior:auto!important}}
 `
  );
}
