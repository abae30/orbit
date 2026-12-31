/** How many balls the row shows at a time. */
const SHOWN = 5;

/**
 * The name of the ball in play, over a row of numbers that scrolls sideways from the easiest
 * ball to the hardest. Changing loads the page afresh, so that nothing of the last ball stays
 * in memory; the row then stands where it stood.
 */
export function createBallPicker(names: readonly string[], present: number): HTMLElement {
  const box = document.createElement("nav");
  box.className = "balls";
  box.setAttribute("aria-label", "Balls, from easiest to hardest");
  const label = document.createElement("div");
  label.textContent = names[present - 1]!;

  const strip = document.createElement("div");
  strip.className = "strip";
  names.forEach((name, i) => {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.textContent = String(i + 1);
    tab.setAttribute("aria-label", `${i + 1}, ${name}`);
    tab.setAttribute("aria-pressed", String(i + 1 === present));
    tab.addEventListener("click", () => {
      if (i + 1 === present) return;
      history.replaceState({ scrolled: strip.scrollLeft }, "", `#${i + 1}`);
      location.reload();
    });
    strip.append(tab);
  });

  const page = (direction: 1 | -1) => {
    const arrow = document.createElement("button");
    arrow.type = "button";
    arrow.className = "arrow";
    arrow.setAttribute("aria-label", direction < 0 ? "Easier balls" : "Harder balls");
    arrow.innerHTML = `<svg viewBox="0 0 10 16" width="10" height="16" aria-hidden="true"><path d="${direction < 0 ? "M7 3 2.5 8 7 13" : "M3 3 7.5 8 3 13"}" /></svg>`;
    arrow.addEventListener("click", () => strip.scrollBy({ left: direction * strip.clientWidth, behavior: "smooth" }));
    return arrow;
  };
  const [back, on] = [page(-1), page(1)];
  /** Fades the ends beyond which there is more, and rests the arrow at an end that is reached. */
  function mark() {
    const left = strip.scrollLeft > 2;
    const right = strip.scrollLeft < strip.scrollWidth - strip.clientWidth - 2;
    strip.classList.toggle("more-left", left);
    strip.classList.toggle("more-right", right);
    back.disabled = !left;
    on.disabled = !right;
  }
  strip.addEventListener("scroll", mark, { passive: true });
  // Its first size, too, which it has only once it is on the page.
  new ResizeObserver(mark).observe(strip);

  const row = document.createElement("div");
  row.className = "row";
  row.append(back, strip, on);
  const hint = document.createElement("div");
  hint.className = "hint";
  hint.textContent = "Gets harder as you scroll →";
  box.append(label, row, hint);

  requestAnimationFrame(() => {
    const scrolled = (history.state as { scrolled?: unknown } | null)?.scrolled;
    const width = strip.scrollWidth / names.length;
    const middle = (present - 1 - (SHOWN - 1) / 2) * width;
    const stood = typeof scrolled === "number" ? scrolled : middle;
    // Never where the ball in play is out of sight.
    strip.scrollLeft = Math.min((present - 1) * width, Math.max((present - SHOWN) * width, stood));
    mark();
  });
  return box;
}
