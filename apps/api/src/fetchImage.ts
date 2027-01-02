import { lookup as dns, type LookupAddress } from 'node:dns';
import { get as httpsGet } from 'node:https';
import { BlockList, isIP, isIPv6, type LookupFunction } from 'node:net';
import { imageSize } from 'image-size';
import { HttpError } from './auth.ts';
import { sniffImage } from './routes/assets.ts';

// Opens a picture somebody else hosts. The address comes from a user, so it may only lead to the public internet:
// https on the normal port, and never to this server, its containers or its network, not even through a redirect or a DNS name.
const TIMEOUT_MS = 10_000, MAX_HOPS = 4, MAX_SIDE = 10_000, MAX_PIXELS = 50_000_000;
const closed = new BlockList();
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]] as const) closed.addSubnet(net, bits, 'ipv4');
const open6 = new BlockList(); open6.addSubnet('2000::', 3, 'ipv6');  // the only public part of IPv6…
const closed6 = new BlockList(); for (const [net, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as const) closed6.addSubnet(net, bits, 'ipv6');  // …without tunnels and examples
export const isPublic = (ip: string) => (isIPv6(ip) ? open6.check(ip, 'ipv6') && !closed6.check(ip, 'ipv6') : isIP(ip) === 4 && !closed.check(ip, 'ipv4'));

const NO_ADDRESS = 'esse link não pode ser usado: copie o endereço de uma imagem pública, que comece com https://';
/** the address is checked at the moment of connecting, so the name cannot point somewhere else after the check */
const publicOnly: LookupFunction = (host, o, done) => dns(host, { ...o, all: true }, (e, found) => {
  const list = found as LookupAddress[] | undefined;
  if (e || !list?.length) return done(e ?? new Error('no address'), '', 0);
  if (!list.every(a => isPublic(a.address))) return done(new HttpError(400, NO_ADDRESS), '', 0);
  if (o.all) return done(null, list);
  done(null, list[0].address, list[0].family);
});

function check(raw: string, base?: string): URL {
  const u = URL.canParse(raw, base) ? new URL(raw, base) : null, host = u?.hostname.replace(/^\[|\]$/g, '') ?? '';
  if (!u || u.protocol !== 'https:' || u.port || u.username || u.password || (isIP(host) && !isPublic(host))) throw new HttpError(400, NO_ADDRESS);
  return u;
}

type Answer = { to: string } | { body: Buffer };
function ask(u: URL, maxBytes: number, signal: AbortSignal, get: typeof httpsGet): Promise<Answer> {
  return new Promise((ok, no) => {
    const req = get(u, { lookup: publicOnly, agent: false, signal, headers: { accept: 'image/png,image/jpeg,image/webp,image/gif', 'user-agent': 'Mozilla/5.0 (compatible; image-fetch)' } }, res => {
      const stop = (e: Error) => { res.destroy(); no(e); }, code = res.statusCode ?? 0;
      if (code >= 300 && code < 400 && res.headers.location) { res.destroy(); return ok({ to: res.headers.location }); }
      if (code !== 200) return stop(new HttpError(422, 'o site da imagem recusou ou não achou esse link. Baixe a imagem e envie o arquivo'));
      const tooBig = () => stop(new HttpError(413, `a imagem do link é maior que ${Math.round(maxBytes / 1048576)} MB`));
      if (Number(res.headers['content-length']) > maxBytes) return tooBig();
      const parts: Buffer[] = []; let size = 0;
      res.on('data', (b: Buffer) => { size += b.length; if (size > maxBytes) tooBig(); else parts.push(b); });
      res.on('end', () => ok({ body: Buffer.concat(parts) })); res.on('error', no);
    });
    req.on('error', no);
  });
}

export async function fetchImage(link: string, maxBytes: number, get: typeof httpsGet = httpsGet): Promise<{ body: Buffer; mime: string }> {
  let u = check(link);
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    for (let hop = 0; hop < MAX_HOPS; hop++) {
      const r = await ask(u, maxBytes, signal, get);
      if ('to' in r) { u = check(r.to, u.href); continue; }
      const kind = sniffImage(r.body);
      if (!kind) throw new HttpError(415, 'esse link abre uma página, não uma imagem. Clique com o botão direito na imagem e use "Copiar endereço da imagem"');
      let dim: { width?: number; height?: number } = {};
      try { dim = imageSize(r.body); } catch { /* handled below */ }
      if (!dim.width || !dim.height) throw new HttpError(415, 'a imagem do link está corrompida');
      if (Math.max(dim.width, dim.height) > MAX_SIDE || dim.width * dim.height > MAX_PIXELS) throw new HttpError(413, 'a imagem do link é grande demais: use uma menor');
      return { body: r.body, mime: kind.mime };
    }
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(422, 'não consegui abrir esse link. Confira o endereço, ou baixe a imagem e envie o arquivo');
  }
  throw new HttpError(422, 'esse link redireciona vezes demais');
}
