/** The page's only visible control: a small pale arrow curling back on itself. */
export function createResetIcon(): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "reset";
  button.setAttribute("aria-label", "Reset. Hold to go back to the very start.");
  button.setAttribute("aria-keyshortcuts", "R Shift+R");
  button.innerHTML = `
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path d="M3.2 5.2A5.5 5.5 0 1 1 2.5 8.6M3 2v3.4h3.4" />
    </svg>`;
  return button;
}
