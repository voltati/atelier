export function localPreview(input) {
  let url;
  try { url = new URL(input); } catch {}
  if (!url || !['http:','https:'].includes(url.protocol) || url.username || url.password ||
      !['localhost','127.0.0.1','[::1]'].includes(url.hostname))
    throw Error('--url needs a local HTTP(S) preview on localhost, 127.0.0.1 or [::1] without credentials');
  return url;
}
