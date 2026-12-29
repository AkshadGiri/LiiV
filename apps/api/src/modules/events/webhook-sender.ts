import { type LookupAddress, lookup } from 'node:dns';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';

const TIMEOUT_MS = 10_000;

/** A message that is safe to show to the user. */
export class WebhookSendError extends Error {}

const blocked = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 3],
] as const) {
  blocked.addSubnet(network, prefix, 'ipv4');
}
// Teredo, documentation and 6to4 addresses can stand for private IPv4 ones.
blocked.addSubnet('2001::', 23, 'ipv6');
blocked.addSubnet('2001:db8::', 32, 'ipv6');
blocked.addSubnet('2002::', 16, 'ipv6');
const globalIpv6 = new BlockList();
globalIpv6.addSubnet('2000::', 3, 'ipv6');

/** Only addresses on the public internet. Everything else could be a server's own network. */
export function isPublicAddress(address: string): boolean {
  if (isIP(address) === 4) return !blocked.check(address, 'ipv4');
  return globalIpv6.check(address, 'ipv6') && !blocked.check(address, 'ipv6');
}

const REFUSED = 'The address does not lead to a public server.';

/** Checks the address that is really connected to, so DNS cannot change its answer in between. */
const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses: LookupAddress[]) => {
    if (error) return callback(error, '');
    if (addresses.length === 0 || !addresses.every(({ address }) => isPublicAddress(address))) {
      return callback(new WebhookSendError(REFUSED), '');
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0]!.address, addresses[0]!.family);
  });
};

/** Why an address can never be used, or null. */
export function refusalOf(address: string, allowLocal: boolean): string | null {
  if (allowLocal) return null;
  const { protocol, hostname } = new URL(address);
  if (protocol !== 'https:') return 'Webhooks need an https address.';
  // Literal addresses are never looked up, so they are checked here.
  const literal = hostname.replace(/^\[|\]$/g, '');
  return isIP(literal) && !isPublicAddress(literal) ? REFUSED : null;
}

/** Sends one request and returns the status. The response body is never read. */
export function postWebhook(
  address: string,
  headers: Record<string, string>,
  body: string,
  allowLocal: boolean,
): Promise<number> {
  const refusal = refusalOf(address, allowLocal);
  if (refusal) return Promise.reject(new WebhookSendError(refusal));
  const send = address.startsWith('https:') ? httpsRequest : httpRequest;
  return new Promise((resolve, reject) => {
    const req = send(
      address,
      {
        method: 'POST',
        headers: { ...headers, 'content-length': Buffer.byteLength(body) },
        // A pooled connection could skip the check of the address.
        agent: false,
        lookup: allowLocal ? undefined : publicLookup,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
      (res) => {
        res.destroy();
        // Redirects are not followed: they are an answer like any other.
        resolve(res.statusCode ?? 0);
      },
    );
    req.on('error', (error) => {
      if (error instanceof WebhookSendError) return reject(error);
      reject(
        new WebhookSendError(
          error.name === 'AbortError' || error.name === 'TimeoutError'
            ? 'No answer within 10 seconds.'
            : 'Could not connect to the address.',
        ),
      );
    });
    req.end(body);
  });
}
