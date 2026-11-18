/** Full-page UI navigation owns focus, background isolation and per-page cleanup. */
type Frame = { wrapper: HTMLElement; dispose: () => void };
const stacks = new WeakMap<HTMLElement, Frame[]>();
export interface ScreenOptions {
  name: string;
  replace?: boolean;
  keepHud?: boolean;
  onClose?: () => void;
  onDispose?: () => void;
}
export function focusHeading(screen: HTMLElement): void {
  const heading = Array.from(screen.querySelectorAll<HTMLElement>('h1, h2')).find(node => !node.closest('[hidden], [inert]'));
  if (heading) { heading.tabIndex = -1; heading.focus(); }
}
export function mountScreen(root: HTMLElement, content: HTMLElement, options: ScreenOptions): { close: () => void; dispose: () => void } {
  const stack = stacks.get(root) ?? [];
  stacks.set(root, stack);
  // Discard pages already removed by a route change.
  for (const frame of [...stack].reverse()) if (options.replace || frame.wrapper.parentElement !== root) frame.dispose();
  if (options.replace) root.replaceChildren();
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const previousView = root.dataset.view ?? 'experience';
  const hidden: Array<{ node: HTMLElement; hidden: boolean; inert: boolean }> = [];
  for (const node of Array.from(root.children)) {
    if (node === content || !(node instanceof HTMLElement) || (options.keepHud && node.matches('.hud'))) continue;
    hidden.push({ node, hidden: node.hidden, inert: node.inert });
    node.hidden = true;
    node.inert = true;
  }
  const wrapper = document.createElement('div');
  wrapper.className = `page-shell page-${options.name}`;
  wrapper.dataset.screen = options.name;
  wrapper.insertAdjacentHTML('beforeend', `<div class="page-masthead" aria-label="The Forest">
    <span class="forest-mark" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none"><path d="M16 5 8 17h5l-6 9h18l-6-9h5L16 5Zm0 21v4" /></svg></span>
    <span>The Forest<span class="masthead-note">An experience by Andrzej &amp; Olivia</span></span>
  </div>`);
  wrapper.append(content);
  wrapper.insertAdjacentHTML('beforeend', copyrightHtml());
  root.append(wrapper);
  root.dataset.view = options.name;
  root.removeAttribute('role');
  const heading = content.querySelector('h1, h2');
  if (heading?.tagName === 'H2') {
    const h1 = document.createElement('h1');
    h1.innerHTML = heading.innerHTML;
    h1.id = heading.id;
    heading.replaceWith(h1);
  }
  for (const a of content.querySelectorAll<HTMLAnchorElement>('a[target="_blank"]')) {
    a.rel = 'noopener noreferrer';
    const hint = document.createElement('span'); hint.className = 'sr-only'; hint.textContent = ' (opens in a new tab)'; a.append(hint);
  }
  const abort = new AbortController();
  let disposed = false;
  const frame: Frame = { wrapper, dispose: () => {
    if (disposed) return;
    disposed = true;
    abort.abort();
    options.onDispose?.();
    wrapper.remove();
    for (const item of hidden) { item.node.hidden = item.hidden; item.node.inert = item.inert; }
    const index = stack.indexOf(frame); if (index >= 0) stack.splice(index, 1);
    root.dataset.view = previousView;
    root.dispatchEvent(new Event('screenchange'));
  } };
  stack.push(frame);
  root.dispatchEvent(new Event('screenchange'));
  const close = () => {
    frame.dispose();
    options.onClose?.();
    if (previous?.isConnected && !previous.closest('[hidden], [inert]')) previous.focus();
    else focusHeading(root);
  };
  root.addEventListener('keydown', e => {
    if (stack.at(-1) !== frame) return;
    if (e.key === 'Escape') {
      e.stopPropagation(); e.preventDefault();
      if (options.onClose) close();
    }
    if (e.key !== 'Tab') return;
    const items = Array.from(root.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex="0"]'))
      .filter(node => !node.closest('[hidden], [inert]'));
    const first = items[0], last = items.at(-1);
    if (!first || !last) { e.preventDefault(); focusHeading(content); return; }
    if (e.shiftKey && (document.activeElement === first || document.activeElement?.tagName === 'H1')) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }, { signal: abort.signal });
  focusHeading(content);
  return { close, dispose: frame.dispose };
}

export function copyrightHtml(): string {
  return '<footer class="page-footer"><p>© 2026 Andrzej Marczewski. All rights reserved.</p><p>Created by Andrzej Marczewski and Olivia. Third-party materials retain their own copyrights and licences.</p></footer>';
}
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
}
