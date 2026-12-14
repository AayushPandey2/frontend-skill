import { sourceText } from "../engine/catalog.mjs";
import { write } from "../engine/core.mjs";
import { system } from "./system.mjs";
const escape = (v) =>
  v.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
export function compose(p, content, dir) {
  if (p.escalation.length) throw Error("External research required");
  const btn = p.selected.find((x) => x.family === "buttons");
  const bg = p.selected.find((x) => x.family === "backgrounds");
  const layout = p.selected.find((x) => x.family === "layouts");
  const [html, css, js] = btn.adapted_files.map(sourceText);
  const cta = html
    .replace(
      /(<button[^>]*>)(?:<span>)?[^<]+/,
      (_, start) => start + escape(content.action),
    )
    .replace("</span><span", "<span");
  const variant = layout.slug;
  const columns =
    variant === "documentation"
      ? "1fr 3fr"
      : variant === "editorial-asymmetric"
        ? "5fr 6fr"
        : variant === "modular-dashboard"
          ? "1fr 2fr"
          : variant === "product-led-split"
            ? "repeat(2,minmax(0,1fr))"
            : "1fr";
  write(dir + "/design-tokens.css", system(p.selected));
  write(dir + "/" + btn.id + ".css", css);
  write(dir + "/" + btn.id + ".js", js);
  write(
    dir + "/NOTICE.txt",
    [
      btn.license_notice,
      sourceText("LICENSE"),
      sourceText("catalog/licenses/uiverse-galaxy-MIT-LICENSE.txt"),
    ].join("\n"),
  );
  write(
    dir + "/index.html",
    `<!doctype html><html lang="en"><head><title>${escape(content.title)}</title><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="${btn.id}.css"><link rel="stylesheet" href="design-tokens.css"><style>
 header,footer{display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap;margin:auto;max-width:var(--ff-max);padding:1.35rem var(--ff-space);font:600 .8rem/1.5 var(--ff-mono);letter-spacing:.04em;text-transform:uppercase}
 header{border-bottom:1px solid var(--ff-border)}footer{border-top:1px solid var(--ff-border)}
 main{display:grid;align-items:center;gap:var(--ff-space);min-height:75svh;grid-template-columns:${columns}}
 main>*{min-width:0}section,figure{background:var(--ff-surface);padding:var(--ff-space);border-radius:var(--ff-card);margin:0}
 section{padding:0;background:transparent}
 section p{max-width:40ch;margin:1rem 0 2rem}
 section p:first-child,figcaption{font:500 .8rem/1.5 var(--ff-mono);color:var(--ff-muted);text-transform:uppercase;letter-spacing:.06em}
 h1{margin:0;max-width:12ch;font-size:clamp(2.5rem,6vw,6rem)}
 .editorial-asymmetric figure{background:transparent;border:1px solid var(--ff-border)}
 .editorial-asymmetric h1{font-weight:400;font-size:clamp(3.4rem,8vw,8rem);max-width:7ch}
 .product-led-split figure{background:var(--ff-text);color:var(--ff-bg)}
 .product-led-split figcaption{color:inherit}
 .product-led-split svg{stroke:var(--ff-bg)}
 .product-led-split [data-result]{color:#a3f7ce;stroke:currentColor}
 svg text{font:600 18px var(--ff-mono);fill:currentColor;stroke:none}
 [data-result]{visibility:hidden;opacity:0;transition:opacity .25s var(--ff-ease)}
 main:has([aria-expanded=true]) [data-result]{visibility:visible;opacity:1}
 main:has([aria-expanded=true]) [data-route]{animation:route .42s var(--ff-ease) both;stroke-dasharray:1}
 @keyframes route{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
 main button[data-ff-trigger]::before{border-radius:var(--ff-radius)}
 main button[data-ff-trigger]{font:inherit;border-radius:var(--ff-radius);max-width:100%;white-space:normal}
 svg{width:100%;display:block} output{display:block;margin-top:1rem;font-weight:var(--ff-strong);text-wrap:balance}output[hidden]{display:block;visibility:hidden}
 @media(max-width:760px){main{grid-template-columns:1fr}}
 </style></head><body class="ff-bg-${bg.slug}"><header><span>${escape(content.name)}</span><span>${escape(content.series)}</span></header><main class="${variant}">
 <section><p>${escape(content.label)}</p><h1>${escape(content.title)}</h1><p>${escape(content.detail)}</p>
 <div data-reference="${btn.id}">${cta}</div><output id="result" hidden>${escape(content.result)}</output></section>
 <figure><svg role="img" aria-label="${escape(content.alt)}" viewBox="0 0 400 360" stroke="var(--ff-accent)" fill="none"><g>${content.drawing}</g></svg><figcaption>${escape(content.caption)}</figcaption></figure></main><footer><span>${escape(content.footer)}</span></footer>
 <script src="${btn.id}.js"></script><script>
 const trigger=document.querySelector('[data-ff-trigger]'),result=document.querySelector('output')
 const label=trigger.firstChild,initial=label.textContent
 trigger.setAttribute('aria-controls','result')
 trigger.setAttribute('aria-expanded','false')
 trigger.addEventListener('click',()=>{result.hidden=!result.hidden;label.textContent=result.hidden?initial:'Reset';trigger.setAttribute('aria-expanded',String(!result.hidden))})
 </script></body></html>`,
  );
}
