/**
 * Credits. The two people who made it come first (owner's decision: credit both), then everything borrowed.
 * Reachable from the title screen and from aftercare. Keep in step with CREDITS.md: CC0 needs no credit, but we give it.
 */
export function showCredits(root: HTMLElement, onClose: () => void): void {
  const screen = document.createElement("section");
  screen.className = "panel credits";
  screen.setAttribute("role", "dialog");
  screen.setAttribute("aria-labelledby", "credits-title");
  screen.innerHTML = `
    <h2 id="credits-title">Credits</h2>
    <p><strong>Created by Andrzej Marczewski and Olivia.</strong></p>
    <p>It comes from lived experience of anxiety and intrusive thoughts, and from the people who helped along the way.</p>
    <h3>Thank you to</h3>
    <ul>
      <li><strong>CDmir</strong> for the deer model (CC0).</li>
      <li><strong>reodesuxz</strong> for the Low Poly Nature Pack, the source of the meadow flowers.</li>
      <li><strong>PixelMannen</strong> for the fox model (CC0), and <strong>tomkranis</strong> for its rigging and animation (CC BY 4.0).</li>
      <li><strong>Čestmír Dammer</strong> (kelgar.org) for the rabbit (CC0).</li>
      <li><strong>Poly Haven</strong> and the photographers and artists Rob Tuytel, Dimitrios Savva and others, for the ground and bark textures (CC0).</li>
      <li><strong>OpenGameArt</strong> contributors for the recorded sounds (CC0): Independent.nu, bart, AntumDeluge and Department64, IgnasD, and TinyWorlds.</li>
      <li><strong>Alex-Productions</strong> for the music in the meadow, "Good Times" (Creative Commons, credited as the artist asks).</li>
      <li>The <strong>Kokoro</strong> voice model, <strong>eSpeak NG</strong>, <strong>Babylon.js</strong> and the other free software this stands on.</li>
    </ul>
    <p class="small">Every file, its author and its licence are listed in the project's CREDITS file.</p>
    <div class="actions"><button type="button" id="credits-close">Close</button></div>`;
  root.appendChild(screen);
  const close = screen.querySelector<HTMLButtonElement>("#credits-close")!;
  close.addEventListener("click", () => {
    screen.remove();
    onClose();
  });
  close.focus();
}
