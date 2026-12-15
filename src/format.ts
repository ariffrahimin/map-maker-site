export function formatSize(bytes: number): string {
  return Math.round(bytes / 1048576) + ' MB';
}
