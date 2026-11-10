// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import axe from 'axe-core';
import { showTitle } from './title';
import { showAftercare } from './aftercare';
import { showSettings } from './settingsScreen';
import { showCredits } from './credits';
import { showIntro } from './intro';
import { createHud } from './hud';
import { DEFAULT_SETTINGS } from './settings';
import { DEFAULT_CUSTOM } from '../state/intensity';
import { InputSources } from '../player/input';
import tuning from '../state/tuning.json';
import { watchOrientation } from './orientation';

let root: HTMLElement;
const click = (selector: string) => root.querySelector<HTMLButtonElement>(selector)!.click();
const escape = () => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
beforeEach(() => { document.body.replaceChildren(); document.documentElement.lang='en'; document.title='The Forest'; root=document.createElement('main'); root.id='ui'; document.body.append(root); localStorage.clear(); });
afterEach(() => { showAftercare(root,{helpOnly:true}); vi.useRealTimers(); document.body.replaceChildren(); });
const title = () => showTitle(root,{onBegin:vi.fn(),onSettings:vi.fn(),onCredits:vi.fn()},DEFAULT_CUSTOM,vi.fn());

describe('static pages',() => {
  it.each(['title','settings','credits','aftercare','help','intro'])('%s has labelled controls and no axe structural violations',async name => {
    if (name==='title') title();
    if (name==='settings') showSettings(root,DEFAULT_SETTINGS,null,{onChange:vi.fn(),onClose:vi.fn()});
    if (name==='credits') showCredits(root,vi.fn());
    if (name==='aftercare' || name==='help') showAftercare(root,{helpOnly:name==='help'});
    if (name==='intro') showIntro(root,'gentle',false,false,vi.fn());
    const result=await axe.run(root,{rules:{'color-contrast':{enabled:false}}}); // DOM environment has no layout/canvas contrast engine.
    expect(result.violations.map(v => ({id:v.id,nodes:v.nodes.map(n => n.html)}))).toEqual([]);
    expect(root.querySelector('.page-shell')).not.toBeNull();
    expect(root.textContent).toContain('© 2026 Andrzej Marczewski');
    expect(document.activeElement?.tagName).toBe('H1');
  });
  it('Not today offers country help without claiming animals were seen',() => {
    title(); click('#not-today');
    expect(root.dataset.view).toBe('aftercare');
    expect(root.textContent).toContain('You do not need to start');
    expect(root.textContent).not.toContain('What the animals represent');
    expect(root.querySelector('#help-country')).not.toBeNull();
  });
  it('aftercare credits work without a supplied callback and restore focus on close',() => {
    showAftercare(root);
    const credits=root.querySelector<HTMLButtonElement>('#aftercare-credits')!;
    credits.focus(); credits.click();
    expect(root.dataset.view).toBe('credits');
    click('#credits-close');
    expect(root.dataset.view).toBe('aftercare');
    expect(document.activeElement).toBe(credits);
    expect(root.querySelector('.page-aftercare')!.hasAttribute('hidden')).toBe(false);
  });
  it('breathing can be stopped and its timer does not survive a page change',() => {
    vi.useFakeTimers(); showAftercare(root);
    click('#breathe-btn'); expect(vi.getTimerCount()).toBe(1);
    click('#breathe-stop'); expect(vi.getTimerCount()).toBe(0);
    click('#breathe-btn'); click('#aftercare-credits');
    expect(vi.getTimerCount()).toBe(0);
    click('#credits-close'); click('#breathe-btn'); title();
    expect(vi.getTimerCount()).toBe(0);
  });
  it('remembers an explicit country choice and puts youth services first',() => {
    showAftercare(root);
    const country=root.querySelector<HTMLSelectElement>('#help-country')!;
    country.value='GB';country.dispatchEvent(new Event('change'));
    const youth=root.querySelector<HTMLInputElement>('#help-under18')!;
    youth.checked=true;youth.dispatchEvent(new Event('change'));
    const body=root.querySelector('#help-body')!.textContent!;
    expect(body.indexOf('Childline')).toBeLessThan(body.indexOf('Samaritans'));
    showAftercare(root);
    expect(root.querySelector<HTMLSelectElement>('#help-country')!.value).toBe('GB');
  });
  it('offers an exit on every introductory card',() => {
    const cancel=vi.fn();showIntro(root,'full',true,false,vi.fn(),cancel);
    click('#intro-next'); click('#intro-cancel');
    expect(cancel).toHaveBeenCalledOnce();
    expect(root.querySelector('.intro')).toBeNull();
  });
});

it('Escape closes Settings to Pause without resuming; eject removes old controls and notices',() => {
  root.dataset.view='experience';
  const resumed=vi.fn();
  const hud=createHud(root,{onPause:vi.fn(),onResume:resumed,onEject:vi.fn(),onFinish:vi.fn(),onSettings:()=>showSettings(root,DEFAULT_SETTINGS,null,{onChange:vi.fn(),onClose:()=>hud.showMenu()}),onIntensity:vi.fn(),currentIntensity:()=> 'gentle',currentCustom:()=>DEFAULT_CUSTOM,onCustom:vi.fn(),onGoToLight:vi.fn(),onStay:vi.fn(),aftercare:()=>({})});
  root.insertAdjacentHTML('beforeend','<div class="subtitles">old whisper</div><div class="rotate-card">old rotation card</div>');
  hud.showCheckIn(); click('#pause-btn'); click('#menu-settings-btn');
  escape();
  expect(root.dataset.view).toBe('pause'); expect(resumed).not.toHaveBeenCalled();
  escape(); expect(resumed).toHaveBeenCalledOnce();
  click('#eject-btn');
  expect(root.querySelector('.hud,.pause-menu,.end-card,.subtitles,.rotate-card,.check-in')).toBeNull();
  expect(root.textContent).not.toContain('old whisper');
  root.dataset.view='experience';window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
  expect(root.querySelector('.pause-menu')).toBeNull();
});

it('game keyboard listeners leave static-page navigation alone and can be disposed',() => {
  const canvas=document.createElement('canvas');document.body.append(canvas);
  const input=new InputSources(canvas,tuning);
  title(); const down=new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true});
  root.querySelector('button')!.dispatchEvent(down);
  expect(down.defaultPrevented).toBe(false);expect(input.read().input.forward).toBe(0);
  root.dataset.view='experience';window.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp'}));
  expect(input.read().input.forward).toBe(1);
  input.dispose();window.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp'}));
  expect(input.read().input.forward).toBe(0);
});

it('rechecks phone orientation when returning from a static page',() => {
  const media=vi.spyOn(window,'matchMedia').mockImplementation(query => ({matches:query==='(pointer: coarse)'} as MediaQueryList));
  const width=window.innerWidth, height=window.innerHeight;
  const landscape=vi.fn();
  let dispose=()=>{};
  try {
    window.innerWidth=400;window.innerHeight=800;root.dataset.view='experience';
    dispose=watchOrientation(root,{onPortrait:vi.fn(),onLandscape:landscape});
    showSettings(root,DEFAULT_SETTINGS,null,{onChange:vi.fn(),onClose:vi.fn()});
    window.innerWidth=800;window.innerHeight=400;window.dispatchEvent(new Event('resize'));
    expect(landscape).not.toHaveBeenCalled();
    click('#s-done');
    expect(landscape).toHaveBeenCalledOnce();
    expect(root.querySelector<HTMLElement>('.rotate-card')!.hidden).toBe(true);
  } finally { dispose();media.mockRestore();window.innerWidth=width;window.innerHeight=height; }
});
