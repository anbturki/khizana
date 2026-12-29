const NEW_WINDOW_FEATURES = "popup,noopener,width=1180,height=820";

export function openInNewTab(href: string): void {
  window.open(href, "_blank", "noopener");
}

export function openInNewWindow(href: string): void {
  window.open(href, "_blank", NEW_WINDOW_FEATURES);
}
