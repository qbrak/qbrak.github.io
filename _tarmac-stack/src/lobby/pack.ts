/** Baked light as text: bytes in base64, one channel after another. */
export function pack(a: Uint8Array) { const n = a.length / 3, out = new Uint8Array(a.length); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) out[k * n + i] = a[i * 3 + k]; let s = ''; for (let i = 0; i < out.length; i += 3000) s += String.fromCharCode(...out.subarray(i, i + 3000)); return btoa(s); }
export function unpack(t: string) { const s = atob(t), n = s.length / 3, out = new Uint8Array(s.length); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = s.charCodeAt(k * n + i); return out; }
