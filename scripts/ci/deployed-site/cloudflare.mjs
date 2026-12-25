/**
 * The one script that Cloudflare puts into the HTML answers of a zone with JavaScript detections.
 * It stands directly before `</body>`, and only the id of the request (`ray`, twice the same) and
 * the time differ from answer to answer, so two answers with the same shell are never equal.
 *
 * The text is compared whole. When Cloudflare changes it, the check of the site fails, and a person
 * looks at the new text before it goes in here.
 */
const SCRIPT = [
  "<script>(function(){function c(){var b=a.contentDocument||(a.contentWindow&&a.contentWindow.document);if(b){var d=b.createElement('script');",
  "d.innerHTML=\"window.__CF$cv$params={r:'{ray}',t:'{time}'};var l=window.parent.location,o;",
  "try{o=new URL(l.origin).origin}catch(e){try{o=new URL(new URL(l.href).origin).origin}catch(e){o=''}}",
  "var u='/cdn-cgi/challenge-platform/scripts/jsd/main.js?ray={ray}',a=document.createElement('script');",
  "a.src=o?new URL(u,o).href:u;document.getElementsByTagName('head')[0].appendChild(a);\";",
  "b.getElementsByTagName('head')[0].appendChild(d)}}",
  "if(document.body){var a=document.createElement('iframe');a.height=1;a.width=1;a.style.position='absolute';",
  "a.style.top=0;a.style.left=0;a.style.border='none';a.style.visibility='hidden';document.body.appendChild(a);",
  "if('loading'!==document.readyState)c();else if(window.addEventListener)document.addEventListener('DOMContentLoaded',c);",
  'else{var e=document.onreadystatechange||function(){};document.onreadystatechange=function(b){e(b);',
  "'loading'!==document.readyState&&(document.onreadystatechange=e,c())}}}})();</script>",
].join('');

const escaped = SCRIPT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pattern = escaped
  .replace('\\{ray\\}', '(?<ray>[0-9a-f]{16})')
  .replace('\\{ray\\}', '\\k<ray>')
  .replace('\\{time\\}', '[A-Za-z0-9+/]{8,24}={0,2}');
const INJECTED = new RegExp(`${pattern}(?=</body>)`);

/** The document without that script, or unchanged. Only the first one goes: a second is a problem. */
export const withoutCloudflareScript = (html) => html.replace(INJECTED, '');
