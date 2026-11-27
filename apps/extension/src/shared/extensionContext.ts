/** True when this content script's extension was reloaded/uninstalled. */
export function isExtensionContextValid(): boolean {
  try {
    return Boolean(chrome?.runtime?.id);
  } catch {
    return false;
  }
}

export function extensionContextError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || "");
  return (
    msg.includes("Extension context invalidated") ||
    msg.includes("context invalidated") ||
    msg.includes("Receiving end does not exist")
  );
}
