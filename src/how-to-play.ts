/** Seconds that it stays once play has begun, to be read again with the maze ball already moving. */
const STAYS = 5;

/** Says how to play until play begins, and a little longer. */
export function createHowToPlay(handheld: boolean) {
  const text = document.createElement("div");
  text.className = "how";
  const how = handheld ? "Tilt your phone or drag with your finger" : "Drag the ball with your mouse";
  for (const line of [how, "to roll the marble along the numbers"]) {
    const row = document.createElement("div");
    row.textContent = line;
    text.append(row);
  }
  let begun = false;
  return {
    text,
    /** Play has begun. Only the first call counts. */
    begin() {
      if (begun) return;
      begun = true;
      setTimeout(() => {
        text.classList.add("gone");
        setTimeout(() => text.remove(), 1000);
      }, STAYS * 1000);
    },
  };
}
