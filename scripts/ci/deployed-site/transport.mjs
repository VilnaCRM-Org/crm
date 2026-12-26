/** What only a public https address has: the redirect, the TLS versions, the certificate, compression. */
import { get } from 'node:http';
import { isIP } from 'node:net';
import { connect } from 'node:tls';

import { header, statusOf } from './http.mjs';

const DAY = 24 * 60 * 60 * 1000;
/**
 * Cloudflare issues certificates for 90 days and renews them about 30 days before the end. With less
 * than 14 days left the renewal has failed for two weeks, and two weeks remain to act.
 */
const LEAST_DAYS = 14;
/** The alert with which a server refuses a TLS version. */
const REFUSED = 'ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION';
/** A path with a query, because a redirect can lose either of them. */
const PROBE = '/sign-in?probe=1';
const ENCODINGS = ['br', 'gzip'];

/** The status and the target that a plain http request gets. */
function askPlain({ origin, httpPort, timeout }) {
  const { hostname } = new URL(origin);

  return new Promise((done) => {
    const request = get(
      new URL(PROBE, `http://${hostname}:${httpPort}`),
      { headers: { 'user-agent': 'crm-deployed-site-check' } },
      (response) => {
        done({ status: response.statusCode, location: response.headers.location });
        // The body is not read, and one without an end would keep the check running.
        response.destroy();
      }
    );

    request.setTimeout(timeout, () => request.destroy(new Error('no answer in time')));
    request.on('error', (error) => done({ status: String(error.message) }));
  });
}

/** Opens a TLS connection, sends nothing, and returns the certificate or the error. */
function handshake({ origin, timeout }, settings) {
  const { hostname, port } = new URL(origin);
  // A URL has an IPv6 address in brackets, and a socket takes it without them.
  const host = hostname.replace(/^\[|\]$/g, '');
  // The name for SNI, which may not be an address.
  const name = isIP(host) ? {} : { servername: host };

  return new Promise((done) => {
    const socket = connect({ host, port: Number(port) || 443, ...name, ...settings }, () => {
      done({ protocol: socket.getProtocol(), certificate: socket.getPeerCertificate() });
      socket.destroy();
    });

    socket.setTimeout(timeout, () => socket.destroy(new Error('no answer in time')));
    socket.on('error', (error) => done({ error: error.code ?? error.message }));
  });
}

async function checkRedirect({ options, report }) {
  const { status, location } = await askPlain(options);

  report.expect(
    [301, 308].includes(status) && location === `${options.origin}${PROBE}`,
    'plain http redirects for good to the same address on https',
    `plain http answers ${status} to "${location ?? ''}", expected 301 or 308 to ${options.origin}${PROBE}`
  );
}

/**
 * OpenSSL refuses TLS 1.1 on the side of the client at its normal security level, which would prove
 * nothing about the server. So the level is lowered here, and only the alert of the server counts.
 * The alert comes before any certificate, so the certificate is verified here too.
 */
async function checkOldTls({ options, report }) {
  const { protocol, error } = await handshake(options, {
    minVersion: 'TLSv1',
    maxVersion: 'TLSv1.1',
    ciphers: 'DEFAULT:@SECLEVEL=0',
  });

  report.expect(
    error === REFUSED,
    'a client that knows only TLS 1.1 is refused',
    protocol
      ? `the site accepts ${protocol}, but TLS 1.2 is the least`
      : `the TLS 1.1 refusal is not proven: ${error}`
  );
}

/** Node verifies the chain and the name itself and reports either as an error. */
async function checkCertificate({ options, report }) {
  const { certificate, error } = await handshake(options, {});

  if (error) return report.fail(`the certificate is not valid for this name: ${error}`);

  const days = Math.floor((Date.parse(certificate.valid_to) - Date.now()) / DAY);

  return report.expect(
    days >= LEAST_DAYS,
    `the certificate matches the name and is valid for ${days} more days`,
    `the certificate ends in ${days} day(s), fewer than ${LEAST_DAYS}: its renewal has failed`
  );
}

async function checkCompression({ request, report }, files) {
  const script = files.find((file) => /^\/static\/.*\.js$/.test(file));

  for (const path of ['/', script].filter(Boolean)) {
    for (const encoding of ENCODINGS) {
      const response = await request('GET', path, { 'accept-encoding': encoding });
      const answered = header(response, 'content-encoding');

      report.expect(
        response.status === 200 && answered === encoding,
        `${path} answers ${encoding} to a client that asks for it`,
        `${path}: asked for ${encoding}, got status ${statusOf(response)} with encoding "${answered}"`
      );
    }
  }
}

export async function checkTransport(site, files) {
  await checkRedirect(site);
  await checkOldTls(site);
  await checkCertificate(site);
  await checkCompression(site, files);
}
