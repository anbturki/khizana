export function workspaces(): { a: string; b: string } {
  return { a: crypto.randomUUID(), b: crypto.randomUUID() };
}
