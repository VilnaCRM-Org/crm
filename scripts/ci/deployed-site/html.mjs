/** What the HTML of the app shell holds. */

const TITLE = 'VilnaCRM';

/** The value of an attribute, quoted or not. White space before the name: `data-src` is another one. */
export function attributeOf(tag, name) {
  const value = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>"']+))`, 'i').exec(tag);

  return value?.slice(2).find((part) => part !== undefined);
}

/** Same-origin files that a shell names in script, link and icon tags, without a query or fragment. */
export function referencedFiles(html, origin) {
  const paths = [...html.matchAll(/<(script|link)\b[^>]*>/gi)]
    .map(([tag, name]) => attributeOf(tag, name.toLowerCase() === 'script' ? 'src' : 'href'))
    .filter((reference) => reference && !/^(data:|#)/.test(reference))
    // A value that is no URL is skipped here; the browser skips it too.
    .filter((reference) => URL.canParse(reference, `${origin}/`))
    .map((reference) => new URL(reference, `${origin}/`))
    .filter((url) => url.origin === origin)
    .map((url) => url.pathname);

  return [...new Set(paths)];
}

/**
 * Every tag with this id, quoted or not: a minifier may drop the quotes (`<div id=root>`).
 * An unquoted value ends at white space or `>` only: `id=root/` is the id `root/`. `data-id` is no id.
 */
export function tagsWithId(html, id, tag = '[a-z][a-z0-9]*') {
  const pattern = `<${tag}\\b[^>]*\\sid\\s*=\\s*(?:"${id}"|'${id}'|${id}(?=[\\s>]))[^>]*>`;

  return html.match(new RegExp(pattern, 'gi')) ?? [];
}

/** Why a document is not the app shell: no title, or not exactly one #root (a blank or wrong page). */
export function shellMarkerProblems(html) {
  const problems = [];
  const titles = [...html.matchAll(/<title[^>]*>([\s\S]*?)<\/title>/gi)].map((match) =>
    match[1].trim()
  );
  const roots = tagsWithId(html, 'root').length;

  if (titles.length !== 1 || titles[0] !== TITLE) {
    problems.push(
      `the title is ${titles.length ? `"${titles.join('", "')}"` : 'missing'}, expected "${TITLE}"`
    );
  }
  if (roots !== 1) problems.push(`the document has ${roots} #root element(s), expected exactly 1`);

  return problems;
}
