/** What a picture is by its first bytes; its name and type are only what the sender says. */
export function pictureType(b: Uint8Array): 'png' | 'jpg' | 'webp' | null {
  const at = (i: number, text: string) => [...text].every((c, j) => b[i + j] === c.charCodeAt(0));
  if (b[0] === 0x89 && at(1, 'PNG')) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  return at(0, 'RIFF') && at(8, 'WEBP') ? 'webp' : null;
}
