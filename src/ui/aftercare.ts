/** Calm aftercare and country help, independent of the forest scene. */
import helplines from "./helplines.json";
import { detectCountry } from "./country";
import { showCredits } from "./credits";
import { mountScreen, escapeHtml } from "./screen";
import { loadSettings, motionReduced, type KeyValueStore } from "./settings";

type Contact = { name: string; phone?: string; text?: string; url?: string };
type Country = { name: string; lastVerified: string; emergency: string; talkNow: Contact[]; youth: Contact[] };
function contactLine(h: Contact): string {
  const parts: string[] = [];
  if (h.phone) parts.push(`call <a href="tel:${h.phone.replace(/[^+\d]/g, '')}">${escapeHtml(h.phone)}</a>`);
  if (h.text) parts.push(`text <strong>${escapeHtml(h.text)}</strong>`);
  const name = h.url ? `<a href="${escapeHtml(h.url)}" target="_blank" rel="noopener">${escapeHtml(h.name)}<span class="sr-only"> (opens in a new tab)</span></a>` : escapeHtml(h.name);
  return `<li>${name}: ${parts.join(" or ")}</li>`;
}
export function helpHtml(code: string, under18: boolean): string {
  const c = (helplines.countries as unknown as Record<string, Country>)[code];
  if (!c) return `<p>Find support near you with <a href="${helplines.fallback.url}" target="_blank" rel="noopener">${helplines.fallback.name}<span class="sr-only"> (opens in a new tab)</span></a>. If there is immediate danger, contact your local emergency service.</p>`;
  const emergency = c.emergency.split(' or ').map(number => `<a href="tel:${number.replace(/\D/g,'')}">${escapeHtml(number)}</a>`).join(' or ');
  return `<p>If there is immediate danger, call ${emergency} or go to your nearest emergency department.</p>
    ${under18 ? `<h3>Support for young people</h3><ul>${c.youth.map(contactLine).join('')}</ul><h3>Other support</h3>` : ''}
    <ul>${c.talkNow.map(contactLine).join('')}</ul>
    <p class="small">Contact details checked ${c.lastVerified}. Links open the service's own website; availability and services can change.</p>`;
}
export interface AftercareOptions {
  onContinue?: () => void;
  onCredits?: () => void;
  onStartAgain?: () => void;
  anxietyOnly?: boolean;
  helpOnly?: boolean;
}
const ANIMALS_NOTE = `<h2>What the animals represent</h2>
  <p>In the forest, the animals stand for different kinds of support:</p>
  <ul><li><strong>The fox:</strong> friends, family and medical support — reaching out and letting someone know how you feel.</li>
  <li><strong>The rabbit:</strong> medication, when prescribed.</li>
  <li><strong>The deer:</strong> talking therapy, such as cognitive behavioural therapy (CBT) or exposure and response prevention (ERP).</li></ul>
  <p>Different people need different kinds of help. You do not need to follow a particular combination. Decisions about medication belong with you and a qualified prescriber.</p>
  <p>The quiet meadow represents relief. Outside this experience, recovery can mean thoughts become less distressing, rather than disappearing altogether.</p>`;
const ANXIETY_ONLY_NOTE = `<h2>What this showed</h2><p>You experienced the anxiety without the part about finding support. This is one illustration; anxiety and intrusive thoughts feel different for different people.</p><p>Support is available. If any of this felt familiar, you could start by talking with someone you trust or a healthcare professional.</p>`;
function storage(): KeyValueStore | null { try { return window.localStorage; } catch { return null; } }
export function showAftercare(root: HTMLElement, options: AftercareOptions = {}): void {
  const store = storage();
  const known = helplines.countries as unknown as Record<string, Country>;
  let remembered: string | null = null;
  try { remembered = store?.getItem('the-forest.help-country') ?? null; } catch { /* storage unavailable */ }
  let code = remembered !== null && (remembered === '' || known[remembered]) ? remembered : detectCountry(navigator.languages ?? [navigator.language], Intl.DateTimeFormat().resolvedOptions().timeZone, known) ?? '';
  let under18 = false;
  let timer: number | undefined;
  const screen = document.createElement('section');
  screen.className = 'aftercare';
  screen.setAttribute('aria-labelledby','aftercare-title');
  screen.innerHTML = `<div class="panel aftercare-layout">
    <header class="aftercare-arrival">
    <p class="eyebrow">${options.helpOnly ? 'Someone to talk to' : 'A space to pause'}</p>
    <h1 id="aftercare-title">${options.helpOnly ? 'Find support' : options.onContinue ? 'Welcome back. Take a moment.' : 'Take a moment.'}</h1>
    ${options.helpOnly ? '<p class="page-lead">You do not need to start the experience to find support.</p>' : `<p class="page-lead">This was a short illustration of feelings some people live with every day. It cannot represent everyone's experience. If it felt familiar, you are not alone.</p>
    <div class="breathing-card">
    <p>If it feels comfortable, you can follow a gentle breathing rhythm. There is no need to change your breathing if you would rather not.</p>
    <div class="breathe" id="breathe" hidden><div class="breathe-circle" aria-hidden="true"></div><p id="breathe-text" role="status">Breathe in gently…</p></div>
    <div class="actions"><button class="button-primary" type="button" id="breathe-btn">Breathe with me for a minute</button><button type="button" id="breathe-stop" hidden>Stop breathing guide</button></div></div>`}
    </header>
    <section class="support-panel" aria-labelledby="help-title"><p class="eyebrow">You don't have to do this alone</p><h2 id="help-title">Support near you</h2>
    <p class="small">The suggested country comes from your device's time zone or language. Please check it is right for you.</p>
    <div class="help-controls"><label class="row" for="help-country"><span>Country</span><select id="help-country">${Object.entries(known).map(([k,v]) => `<option value="${k}"${k === code ? ' selected' : ''}>${v.name}</option>`).join('')}<option value=""${code === '' ? ' selected' : ''}>Somewhere else</option></select></label>
    <label class="row check" for="help-under18"><input type="checkbox" id="help-under18"/><span>Show support for under-18s first</span></label></div>
    <div id="help-body" aria-live="polite" aria-atomic="true"></div>
    <p class="small">Anywhere in the world: <a href="${helplines.fallback.url}" target="_blank">${helplines.fallback.name}</a>.</p></section>
    ${options.helpOnly ? '' : `<div class="aftercare-reflection"><section class="reflection-card">${options.anxietyOnly ? ANXIETY_ONLY_NOTE : ANIMALS_NOTE}</section>
    <section class="reflection-card"><h2>If you are supporting someone</h2><ul><li><strong>Listen without judging.</strong> Let them set the pace.</li><li><strong>Ask what would help.</strong> You do not need to have all the answers.</li><li><strong>Offer practical support.</strong> If they want it, help them contact someone they trust or a healthcare professional.</li></ul>
    <p class="small">This experience is not a diagnosis, treatment or a substitute for professional support.</p></section></div>`}
    <div class="aftercare-navigation">
    ${options.onContinue ? '<p>If you would like to carry on from where you stopped, you can. There is no need to do so.</p><button type="button" id="continue-btn">Carry on from where I was</button>' : ''}
    <div class="actions"><button type="button" id="again-btn">Back to the start</button><button class="button-quiet" type="button" id="aftercare-credits">Credits and copyright</button></div></div></div>`;
  const page = mountScreen(root,screen,{ name:'aftercare',replace:true,onDispose: () => { if (timer !== undefined) window.clearInterval(timer); } });
  const body = screen.querySelector<HTMLElement>('#help-body')!;
  const draw = () => { body.innerHTML = helpHtml(code,under18); };
  draw();
  screen.querySelector('#help-country')!.addEventListener('change',e => {
    code = (e.target as HTMLSelectElement).value;
    try { store?.setItem('the-forest.help-country',code); } catch { /* storage unavailable */ }
    draw();
  });
  screen.querySelector('#help-under18')!.addEventListener('change',e => { under18 = (e.target as HTMLInputElement).checked; draw(); });
  const button = screen.querySelector<HTMLButtonElement>('#breathe-btn');
  const stopButton = screen.querySelector<HTMLButtonElement>('#breathe-stop');
  const box = screen.querySelector<HTMLElement>('#breathe');
  const stop = () => {
    if (timer !== undefined) window.clearInterval(timer);
    timer = undefined;
    if (box) box.hidden = true;
    if (button) button.hidden = false;
    if (stopButton) stopButton.hidden = true;
  };
  button?.addEventListener('click',() => {
    if (timer !== undefined || !box || !stopButton) return;
    box.dataset.reduced = String(motionReduced(loadSettings(store),window.matchMedia('(prefers-reduced-motion: reduce)').matches));
    box.hidden = false; button.hidden = true; stopButton.hidden = false; stopButton.focus();
    const text = screen.querySelector<HTMLElement>('#breathe-text')!;
    let seconds = 0;
    const tick = () => {
      if (seconds >= 60) { stop(); button.textContent = 'Breathe with me again'; button.focus(); return; }
      const phase = seconds % 10 < 4 ? 'in' : 'out';
      const words = phase === 'in' ? 'Breathe in gently…' : 'Breathe out gently…';
      if (text.textContent !== words) text.textContent = words;
      box.dataset.phase = phase; seconds++;
    };
    tick(); timer = window.setInterval(tick,1000);
  });
  stopButton?.addEventListener('click',() => { stop(); button?.focus(); });
  screen.querySelector('#continue-btn')?.addEventListener('click',() => { page.dispose(); options.onContinue?.(); });
  screen.querySelector('#again-btn')!.addEventListener('click',() => { page.dispose(); (options.onStartAgain ?? (() => location.reload()))(); });
  screen.querySelector('#aftercare-credits')!.addEventListener('click',() => { stop(); if (options.onCredits) options.onCredits(); else showCredits(root,() => undefined); });
}
