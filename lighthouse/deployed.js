/**
 * The Lighthouse audits on a deployed site (S18.7; docs/serving.md). The floors, the settings and
 * the number of runs are those of the given config; nothing here changes an assertion.
 */
const TEST_SITE = 'https://app.vilnacrmtest.com';
// The published image answers an unknown address with status 404 (ADR-007), and Lighthouse refuses
// to audit a page with an error status. The image of `make lighthouse-desktop` answers 200.
const NOT_FOUND = '/definitely-not-a-route';
// These pages redeem the token of their link as soon as they load, which is a mutation at the API.
// Without a token they send nothing and show the message for a broken link.
const REDEEM_ON_LOAD = ['/confirm-email', '/email-change/confirm', '/email-change/cancel'];

function deployedConfig({ ci }) {
  const siteUrl = process.env.DEPLOYED_SITE_URL;

  if (!siteUrl) throw new Error('DEPLOYED_SITE_URL is empty: start this with make');

  // constants.js has read its own address by now, so only the paths are taken from it.
  const paths = ci.collect.url
    .map((page) => new URL(page, siteUrl))
    .map(({ pathname, search }) =>
      REDEEM_ON_LOAD.includes(pathname) ? pathname : pathname + search
    );
  const url = paths.filter((path) => path !== NOT_FOUND).map((path) => new URL(path, siteUrl).href);
  // The test site must not be indexed, and check-deployed-content demands the header that says so.
  // This one audit of the category SEO asks for the opposite there. Production keeps it.
  const skipAudits = siteUrl === TEST_SITE ? { skipAudits: ['is-crawlable'] } : {};

  return {
    ci: {
      ...ci,
      collect: { ...ci.collect, url, settings: { ...ci.collect.settings, ...skipAudits } },
      upload: { ...ci.upload, outputDir: process.env.DEPLOYED_REPORTS || ci.upload.outputDir },
    },
  };
}

module.exports = { deployedConfig };
