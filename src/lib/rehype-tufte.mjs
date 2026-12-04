// Build-time typography for blog posts, in the spirit of Edward Tufte's margin notes and
// Matthew Butterick's Practical Typography. Both plugins work on the HTML tree (hast) that
// Markdown/MDX produce, so posts keep using plain Markdown.

/** Walk the tree depth-first; `visit` may return false to skip a node's children. */
function walk(node, visit, parent = null) {
  if (visit(node, parent) === false) return;
  if (node.children) {
    for (const child of [...node.children]) walk(child, visit, node);
  }
}

function classList(node) {
  const value = node.properties?.className;
  if (Array.isArray(value)) return value.map(String);
  return typeof value === "string" ? value.split(/\s+/) : [];
}

const text = (value) => ({ type: "text", value });
const el = (tagName, properties, children = []) => ({ type: "element", tagName, properties, children });

/**
 * Markdown footnotes -> margin notes.
 *
 * `text[^1]` + `[^1]: note` normally renders as a superscript link and a list at the end of
 * the page. This moves each note next to the sentence that references it:
 *
 *   <span class="sidenote-anchor">
 *     <label class="sidenote-ref" for="sn-1">1</label>
 *     <input class="sidenote-toggle" type="checkbox" id="sn-1">
 *     <span class="sidenote" role="note"><span class="sidenote-num">1</span> note</span>
 *   </span>
 *
 * CSS floats the note into the right margin on wide screens; on narrow screens the
 * number becomes a tap target that shows the note inline (no JavaScript needed).
 */
export function rehypeSidenotes() {
  return (tree) => {
    // 1. Collect note bodies from the footnotes section GFM appends.
    const notes = new Map();
    let section = null;
    let sectionParent = null;
    walk(tree, (node, parent) => {
      if (node.type === "element" && node.tagName === "section" && node.properties?.dataFootnotes !== undefined) {
        section = node;
        sectionParent = parent;
        walk(node, (li) => {
          if (li.type !== "element" || li.tagName !== "li" || !li.properties?.id) return;
          const inline = [];
          for (const block of li.children) {
            if (block.type !== "element") continue;
            if (inline.length) inline.push(el("br", {}));
            // Paragraph contents become inline content; drop the "back to text" arrow link.
            const parts = block.tagName === "p" ? block.children : [block];
            inline.push(
              ...parts.filter((c) => !(c.type === "element" && c.properties?.dataFootnoteBackref !== undefined))
            );
          }
          notes.set(String(li.properties.id), inline);
          return false;
        });
        return false;
      }
    });
    if (!section || notes.size === 0) return;

    // 2. Replace each footnote reference with an inline margin note.
    let count = 0;
    walk(tree, (node, parent) => {
      if (node.type !== "element" || node.tagName !== "sup" || !parent) return;
      const link = node.children.find((c) => c.type === "element" && c.properties?.dataFootnoteRef !== undefined);
      if (!link) return;
      const targetId = String(link.properties.href ?? "").replace(/^#/, "");
      const body = notes.get(targetId);
      if (!body) return;
      const number = link.children.map((c) => c.value ?? "").join("") || "*";
      const id = `sn-${number}-${++count}`; // unique even if a note is referenced twice
      const anchor = el("span", { className: ["sidenote-anchor"] }, [
        el("label", { className: ["sidenote-ref"], htmlFor: id, ariaLabel: `Note ${number}` }, [text(number)]),
        el("input", { className: ["sidenote-toggle"], type: "checkbox", id }),
        el("span", { className: ["sidenote"], role: "note" }, [
          el("span", { className: ["sidenote-num"] }, [text(number)]),
          text(" "),
          ...body,
        ]),
      ]);
      parent.children.splice(parent.children.indexOf(node), 1, anchor);
      return false;
    });

    // 3. The end-of-page list is no longer needed.
    sectionParent.children.splice(sectionParent.children.indexOf(section), 1);
  };
}

const SKIP_TAGS = new Set(["code", "pre", "kbd", "samp", "script", "style", "svg", "h1", "h2", "h3", "h4", "h5", "h6", "label", "sup", "sub"]);
const ACRONYM = /\b[A-Z][A-Z0-9]*[A-Z]\b/g; // "CPU", "GMP", "MB", "IOCP" (2+ capitals, digits allowed inside)

/** Sets runs of capitals (CPU, GMP, OS) in small caps so they don't shout in body text. */
export function rehypeSmallCaps() {
  return (tree) => {
    walk(tree, (node, parent) => {
      if (node.type === "element") {
        if (SKIP_TAGS.has(node.tagName)) return false;
        const classes = classList(node);
        if (classes.includes("math") || classes.includes("caps") || classes.includes("MathJax")) return false;
        return;
      }
      if (node.type !== "text" || !parent || !ACRONYM.test(node.value)) return;
      ACRONYM.lastIndex = 0;
      const pieces = [];
      let last = 0;
      for (const match of node.value.matchAll(ACRONYM)) {
        if (match.index > last) pieces.push(text(node.value.slice(last, match.index)));
        pieces.push(el("abbr", { className: ["caps"] }, [text(match[0])]));
        last = match.index + match[0].length;
      }
      if (last < node.value.length) pieces.push(text(node.value.slice(last)));
      parent.children.splice(parent.children.indexOf(node), 1, ...pieces);
    });
  };
}
