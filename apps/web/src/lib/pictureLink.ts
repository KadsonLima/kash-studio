/** the addresses in what was pasted: one or several, separated by spaces or lines */
export const linksIn = (text: string) => text.split(/\s+/).filter(t => /^(https?:\/\/|data:image\/)/i.test(t)).map(t => t.replace(/^http:/i, 'https:'));

/** "https://site.com/a/ahri%20on.png?w=300" -> "ahri on.png" */
export const linkName = (link: string) => { try { return decodeURIComponent(new URL(link).pathname.split('/').pop() ?? '') || 'imagem'; } catch { return 'imagem'; } };

/** opens a picture from another site. The server fetches it: browsers may not read pictures of most sites */
export async function openLink(link: string): Promise<File> {
  const data = /^data:(image\/[\w.+-]+);base64,(.+)$/is.exec(link);
  if (data) return new File([Uint8Array.from(atob(data[2]), c => c.charCodeAt(0))], 'imagem', { type: data[1] });
  const r = await fetch('/api/pictures/open', { method: 'POST', credentials: 'same-origin', headers: { 'x-kash': '1', 'content-type': 'application/json' }, body: JSON.stringify({ url: link }) });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? 'não consegui abrir esse link');
  const b = await r.blob();
  return new File([b], linkName(link), { type: b.type });
}
