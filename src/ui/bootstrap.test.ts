// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';

const engine = vi.hoisted(() => vi.fn(function () { throw new Error('WebGL unavailable'); }));
vi.mock('@babylonjs/core/Engines/engine', () => ({ Engine: engine }));

it('information pages work without WebGL and a failed start still offers support', async () => {
  localStorage.clear();
  document.body.innerHTML = '<canvas id="scene"></canvas><main id="ui"></main>';
  await import('../main');
  expect(engine).not.toHaveBeenCalled();
  document.querySelector<HTMLButtonElement>('#credits')!.click();
  expect(document.body.textContent).toContain('Copyright');
  document.querySelector<HTMLButtonElement>('#credits-close')!.click();
  const log = vi.spyOn(console,'error').mockImplementation(() => undefined);
  try {
    document.querySelector<HTMLButtonElement>('#begin')!.click();
    await vi.waitFor(() => expect(document.querySelector('#load-help')).not.toBeNull());
    document.querySelector<HTMLButtonElement>('#load-help')!.click();
    expect(document.querySelector('#help-country')).not.toBeNull();
    expect(document.activeElement?.textContent).toBe('Find support');
  } finally { log.mockRestore(); document.body.replaceChildren(); }
});
