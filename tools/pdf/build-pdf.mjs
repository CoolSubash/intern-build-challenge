/**
 * Builds PDF versions of the DealDesk docs into docs/pdf/, with every Mermaid diagram drawn.
 *
 *   cd tools/pdf && npm install && npm run build
 *   (or ./scripts/build_pdf.sh from the repo root)
 *
 * How it works: Markdown -> HTML (marked) -> open in headless Chrome -> draw ```mermaid blocks with the
 * bundled mermaid.js (no internet needed) -> print to PDF. Uses the Chrome already on the machine;
 * set CHROME_PATH if it is somewhere unusual.
 */
import { existsSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Marked } from "marked";
import puppeteer from "puppeteer-core";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const outDir = path.join(root, "docs/pdf");
const mermaidJs = path.join(here, "node_modules/mermaid/dist/mermaid.min.js");

/** The documents, in the order a reviewer should read them. */
const DOCS = [
  { file: "README.md", slug: "readme", title: "README", pdf: "DealDesk-README.pdf" },
  { file: "docs/DESIGN.md", slug: "design", title: "Design (architecture, math, sequence diagrams)", pdf: "DealDesk-Design.pdf" },
  { file: "docs/DATABASE.md", slug: "database", title: "Database design (ER diagram, normalization)", pdf: "DealDesk-Database.pdf" },
  // onePage: printed compactly, because the challenge asks for these two logs on one page.
  { file: "DECISION_LOG.md", slug: "decisions", title: "Decision log", pdf: "DealDesk-Decision-Log.pdf", onePage: true },
  { file: "AI_LOG.md", slug: "ai-log", title: "AI log", pdf: "DealDesk-AI-Log.pdf", onePage: true },
  { file: "docs/appendix/DECISION_LOG_FULL.md", slug: "decisions-full", title: "Appendix A: decision log, full version", pdf: "DealDesk-Appendix-Decision-Log-Full.pdf" },
  { file: "docs/appendix/AI_LOG_FULL.md", slug: "ai-log-full", title: "Appendix B: AI log, full version", pdf: "DealDesk-Appendix-AI-Log-Full.pdf" },
];
const COMBINED = "DealDesk-Documentation.pdf";

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  ].filter(Boolean);
  const found = candidates.find((p) => existsSync(p));
  if (!found) {
    console.error("Could not find Chrome or Chromium. Install it, or set CHROME_PATH to its executable, e.g.\n  CHROME_PATH=/usr/bin/chromium npm run build");
    process.exit(1);
  }
  return found;
}

const escapeHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Markdown -> HTML. Mermaid blocks become <pre class="mermaid">; links to other docs in the set become in-PDF links. */
function toHtml(markdown, doc, { combined }) {
  const docByFile = new Map(DOCS.map((d) => [path.resolve(root, d.file), d]));
  const marked = new Marked({
    gfm: true,
    renderer: {
      code({ text, lang }) {
        // Not class="mermaid": mermaid.js would draw that on its own as soon as it loads, before we can check it.
        if (lang === "mermaid") return `<div class="diagram"><pre class="diagram-src">${escapeHtml(text)}</pre></div>`;
        return `<pre class="code"><code>${escapeHtml(text)}</code></pre>`;
      },
      link({ href, tokens }) {
        const label = this.parser.parseInline(tokens);
        if (/^(https?:|mailto:)/.test(href)) return `<a href="${href}">${label}</a>`;
        if (href.startsWith("#")) return label;
        // A link to another file in the repo: point at that section of the combined PDF, or just show the text.
        const target = docByFile.get(path.resolve(root, path.dirname(doc.file), href.split("#")[0]));
        if (combined && target) return `<a href="#doc-${target.slug}">${label}</a>`;
        return `<span class="ref">${label}</span>`;
      },
    },
  });
  return marked.parse(markdown);
}

const CSS = `
  @page { size: A4; margin: 18mm 16mm 20mm; }
  * { box-sizing: border-box; }
  body { font: 10.5pt/1.5 -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #0f172a; }
  h1 { font-size: 22pt; margin: 0 0 6pt; color: #1e3a8a; }
  h2 { font-size: 15pt; margin: 18pt 0 6pt; padding-bottom: 3pt; border-bottom: 1px solid #e2e8f0; color: #1e3a8a; break-after: avoid; }
  h3 { font-size: 12pt; margin: 14pt 0 4pt; break-after: avoid; }
  h4 { font-size: 10.5pt; margin: 10pt 0 4pt; break-after: avoid; }
  p, li { orphans: 3; widows: 3; }
  a { color: #1d4ed8; text-decoration: none; }
  .ref { color: #1d4ed8; }
  code { font: 9pt/1.4 ui-monospace, Menlo, Consolas, monospace; background: #f1f5f9; padding: 0 3px; border-radius: 3px; }
  pre.code { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 10px; white-space: pre-wrap; word-break: break-word; break-inside: avoid; }
  pre.code code { background: none; padding: 0; }
  .diagram { text-align: center; margin: 10pt 0; break-inside: avoid; }
  .diagram svg { max-width: 100% !important; height: auto; }
  .diagram-src { display: none; }
  .keep { break-inside: avoid; }
  section.one-page { font-size: 9.2pt; line-height: 1.36; }
  section.one-page h1 { font-size: 16pt; margin-bottom: 2pt; }
  section.one-page h2 { font-size: 11pt; margin: 7pt 0 2pt; padding-bottom: 1pt; }
  section.one-page p { margin: 2pt 0; }
  section.one-page ul, section.one-page ol { margin: 2pt 0; padding-left: 16pt; }
  section.one-page li { margin: 0 0 1pt; }
  table { border-collapse: collapse; width: 100%; margin: 8pt 0; font-size: 9pt; }
  th, td { border: 1px solid #e2e8f0; padding: 4px 6px; text-align: left; vertical-align: top; }
  th { background: #f1f5f9; }
  tr { break-inside: avoid; }
  blockquote { margin: 8pt 0; padding: 6px 12px; border-left: 3px solid #93c5fd; background: #eff6ff; color: #1e3a8a; }
  hr { border: 0; border-top: 1px solid #e2e8f0; margin: 14pt 0; }
  section.doc + section.doc { break-before: page; }
  .cover { height: 250mm; display: flex; flex-direction: column; justify-content: center; break-after: page; }
  .cover h1 { font-size: 34pt; }
  .cover p { font-size: 12pt; color: #475569; }
  .cover ol { font-size: 12pt; line-height: 2; }
`;

function page(body, title) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${CSS}</style></head><body>${body}</body></html>`;
}

async function render(browser, html, outFile, footerTitle) {
  const tab = await browser.newPage();
  await tab.setContent(html, { waitUntil: "load" });
  await tab.addScriptTag({ path: mermaidJs });
  const errors = await tab.evaluate(async () => {
    const problems = [];
    window.mermaid.initialize({
      startOnLoad: false,
      theme: "neutral",
      securityLevel: "strict",
      // No repeated actor boxes at the bottom: shorter diagrams print larger.
      sequence: { mirrorActors: false, actorMargin: 40 },
    });
    const blocks = [...document.querySelectorAll(".diagram")];
    for (const [i, box] of blocks.entries()) {
      const src = box.querySelector(".diagram-src").textContent;
      try {
        const { svg } = await window.mermaid.render(`diagram-${i}`, src);
        box.insertAdjacentHTML("beforeend", svg);
        // Fit the page in both directions so no diagram is ever split across two pages.
        const el = box.querySelector("svg");
        el.removeAttribute("height");
        el.style.width = "auto";
        el.style.height = "auto";
        el.style.maxWidth = "100%";
        el.style.maxHeight = "235mm";
      } catch (e) {
        problems.push(`diagram ${i + 1}: ${String(e.message || e).split("\n").slice(0, 3).join(" ")}`);
        box.insertAdjacentHTML("beforeend", `<pre class="code">${src.replace(/</g, "&lt;")}</pre>`);
      }
    }
    // Keep a heading (and a short lead-in like "The fully normalized design:") on the same page as the
    // diagram, code or table that follows it, instead of leaving the heading alone at the bottom of a page.
    const isBlock = (el) => el && (el.matches(".diagram, pre, table") || false);
    for (const h of [...document.querySelectorAll("h2, h3, h4, p")]) {
      const parts = [h];
      let next = h.nextElementSibling;
      if (h.tagName !== "P" && next && next.tagName === "P" && next.textContent.length < 300) {
        parts.push(next);
        next = next.nextElementSibling;
      }
      if (h.tagName === "P" && !h.textContent.trim().endsWith(":")) continue;
      if (!isBlock(next) && h.tagName === "P") continue;
      if (isBlock(next)) parts.push(next);
      else if (next && parts.length === 1) parts.push(next); // heading + first paragraph or list
      if (parts.length < 2 || h.parentElement.classList.contains("keep")) continue;
      const keep = document.createElement("div");
      keep.className = "keep";
      h.before(keep);
      for (const el of parts) keep.append(el);
    }
    return problems;
  });
  await tab.pdf({
    path: outFile,
    format: "A4",
    printBackground: true,
    displayHeaderFooter: true,
    headerTemplate: "<span></span>",
    footerTemplate: `<div style="font-size:8px;color:#64748b;width:100%;padding:0 16mm;display:flex;justify-content:space-between">
      <span>DealDesk · ${escapeHtml(footerTitle)}</span><span>page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`,
    margin: { top: "18mm", bottom: "20mm", left: "16mm", right: "16mm" },
  });
  await tab.close();
  return errors;
}

async function main() {
  if (!existsSync(mermaidJs)) {
    console.error("Dependencies missing. Run `npm install` in tools/pdf first.");
    process.exit(1);
  }
  await mkdir(outDir, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: findChrome(), headless: true });
  let failed = false;
  const sections = [];

  for (const doc of DOCS) {
    const md = await readFile(path.join(root, doc.file), "utf8");
    const single = await render(browser, page(`<section class="doc${doc.onePage ? " one-page" : ""}">${toHtml(md, doc, { combined: false })}</section>`, doc.title), path.join(outDir, doc.pdf), doc.title);
    for (const e of single) console.error(`  ✗ ${doc.file}: ${e}`);
    failed ||= single.length > 0;
    console.log(`${single.length ? "✗" : "✓"} docs/pdf/${doc.pdf}`);
    sections.push(`<section class="doc${doc.onePage ? " one-page" : ""}" id="doc-${doc.slug}">${toHtml(md, doc, { combined: true })}</section>`);
  }

  const cover = `<div class="cover">
    <h1>DealDesk</h1>
    <p>Track 1: Investor Marketplace. Helps Maya pick the 3 listings worth a closer look, and see why.</p>
    <h2>Contents</h2>
    <ol>${DOCS.map((d) => `<li><a href="#doc-${d.slug}">${escapeHtml(d.title)}</a></li>`).join("")}</ol>
    <p style="font-size:9pt">Generated from the Markdown files in the repository by tools/pdf/build-pdf.mjs.</p>
  </div>`;
  const errors = await render(browser, page(cover + sections.join(""), "DealDesk documentation"), path.join(outDir, COMBINED), "Documentation");
  failed ||= errors.length > 0;
  console.log(`${errors.length ? "✗" : "✓"} docs/pdf/${COMBINED} (all of the above in one file)`);

  await browser.close();
  if (failed) {
    console.error("\nSome diagrams could not be drawn (see ✗ above). Fix the Mermaid code in the .md file and run again.");
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
