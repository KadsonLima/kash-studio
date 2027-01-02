import { EventEmitter } from 'node:events';
import { expect, it } from 'vitest';
import { fetchImage, isPublic } from '../src/fetchImage.ts';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const why = (p: Promise<unknown>) => p.then(() => 'abriu', e => `${e.status}`);
/** a site that answers each address with a status, headers and a body */
const site = (pages: Record<string, [number, object, Buffer?]>, seen: string[] = []) => ((u: URL, _o: object, cb: (r: unknown) => void) => {
  seen.push(u.href); const [statusCode, headers, body] = pages[u.href] ?? [404, {}], res = Object.assign(new EventEmitter(), { statusCode, headers, destroy() {} });
  setImmediate(() => { cb(res); setImmediate(() => { if (body) res.emit('data', body); res.emit('end'); }); });
  return new EventEmitter();
}) as never;

it('knows which addresses are on the public internet', () => {
  for (const ip of ['8.8.8.8', '104.16.1.1', '172.15.0.1', '172.32.0.1', '2606:4700::1111']) expect([ip, isPublic(ip)]).toEqual([ip, true]);
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.17.0.2', '172.31.255.1', '192.168.0.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255', '::1', '::', '::ffff:127.0.0.1', '::ffff:8.8.8.8', '64:ff9b::7f00:1', 'fe80::1', 'fd00::1', '2002:7f00:1::', '2001:db8::1', 'texto', ''])
    expect([ip, isPublic(ip)]).toEqual([ip, false]);
});

it('refuses addresses that lead inside, before asking anything', async () => {
  const seen: string[] = [], s = site({}, seen);
  for (const u of ['http://site.com/a.png', 'https://127.0.0.1/a.png', 'https://2130706433/', 'https://0x7f.1/', 'https://[::1]/', 'https://[::ffff:10.0.0.1]/', 'https://site.com:8443/a.png', 'https://u:p@site.com/a.png', 'file:///etc/passwd', 'ftp://site.com/a', 'nada']) expect([u, await why(fetchImage(u, 1e6, s))]).toEqual([u, '400']);
  expect(seen).toEqual([]);
});

it('a name that points inside is refused when connecting, for real', async () => {
  expect(await why(fetchImage('https://localhost/a.png', 1e6))).toBe('400');
});

it('follows a redirect, but not to the inside nor forever', async () => {
  const s = site({ 'https://a.com/x': [302, { location: '/y' }], 'https://a.com/y': [200, {}, png], 'https://a.com/in': [302, { location: 'https://169.254.169.254/latest' }], 'https://a.com/down': [301, { location: 'http://a.com/y' }], 'https://a.com/loop': [302, { location: '/loop' }] });
  expect((await fetchImage('https://a.com/x', 1e6, s)).mime).toBe('image/png');
  expect([await why(fetchImage('https://a.com/in', 1e6, s)), await why(fetchImage('https://a.com/down', 1e6, s)), await why(fetchImage('https://a.com/loop', 1e6, s))]).toEqual(['400', '400', '422']);
});

it('hands over only real pictures of a fair size, whatever the site says they are', async () => {
  const huge = Buffer.from(png); huge.writeUInt32BE(9000, 16); huge.writeUInt32BE(9000, 20);
  const s = site({ 'https://a.com/page': [200, { 'content-type': 'image/png' }, Buffer.from('<html><script>1</script></html>')], 'https://a.com/big': [200, { 'content-length': '5000000' }], 'https://a.com/liar': [200, {}, Buffer.concat([png, Buffer.alloc(2000)])], 'https://a.com/bomb': [200, {}, huge] });
  expect([await why(fetchImage('https://a.com/page', 1e6, s)), await why(fetchImage('https://a.com/big', 1e6, s)), await why(fetchImage('https://a.com/liar', 1000, s)), await why(fetchImage('https://a.com/bomb', 1e6, s)), await why(fetchImage('https://a.com/none', 1e6, s))]).toEqual(['415', '413', '413', '413', '422']);
});
