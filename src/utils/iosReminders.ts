/**
 * Utilities for exporting the shopping list to Apple Reminders on iPhone
 * via iOS Shortcuts URL scheme, plus clipboard & Web Share API fallbacks.
 */

export function formatShoppingText(items: { name: string; quantity?: string }[]): string {
  return items
    .map((item) => {
      const name = item.name.trim();
      const qty = item.quantity?.trim();
      return qty ? `${name} (${qty})` : name;
    })
    .filter(Boolean)
    .join('\n');
}

export function buildIosShortcutUrl(shortcutName: string, itemsText: string): string {
  const encodedName = encodeURIComponent(shortcutName.trim() || 'Añadir a Lista Compra');
  const encodedText = encodeURIComponent(itemsText);
  return `shortcuts://run-shortcut?name=${encodedName}&input=text&text=${encodedText}`;
}

export function triggerIosRemindersShortcut(shortcutName: string, items: { name: string; quantity?: string }[]): string {
  const text = formatShoppingText(items);
  const url = buildIosShortcutUrl(shortcutName, text);
  window.location.href = url;
  return url;
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
