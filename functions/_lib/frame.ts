import { Refusal } from './answers';

/** A call's body of two parts: one line of JSON that says what it is, then the file's bytes. */
export async function readFrame(request: Request, maxLabel: number, maxFile: number): Promise<{ label: Record<string, unknown>; file: Uint8Array }> {
  if (Number(request.headers.get('Content-Length')) > maxLabel + 1 + maxFile) throw new Refusal('large');
  const all = new Uint8Array(await request.arrayBuffer()), end = all.subarray(0, maxLabel + 1).indexOf(10);
  if (end < 0) throw new Refusal('bad');
  let label: unknown;
  try {
    label = JSON.parse(new TextDecoder().decode(all.subarray(0, end)));
  } catch {
    throw new Refusal('bad');
  }
  if (!label || typeof label !== 'object' || Array.isArray(label)) throw new Refusal('bad');
  const file = all.subarray(end + 1);
  if (file.length > maxFile) throw new Refusal('large');
  return { label: label as Record<string, unknown>, file };
}
