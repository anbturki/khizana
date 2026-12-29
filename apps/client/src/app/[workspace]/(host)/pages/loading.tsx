// The Pages layout draws every pages screen and its own loading state. This boundary sits below
// it, so a page-to-page navigation commits at once (the shell switches pages immediately) instead
// of waiting on the server or falling back to the host's full-area spinner.
export default function Loading() {
  return null;
}
