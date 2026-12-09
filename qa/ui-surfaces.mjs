// Screenshots of every main UI surface, driven by real clicks where the UI has a control for it.
//   node qa/ui-surfaces.mjs --out qa/screenshots/phase-0 [--start 73] [--city market] [--viewports desktop,mobile]
import { launch, openPage, startCity, setTime, advance, shot, saveConsole, compress, url, ready } from './capture.mjs';
import { join } from 'node:path';

const o = Object.fromEntries(process.argv.slice(2).reduce((a, v, k, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[k + 1]]] : a), []));
const out = o.out || 'qa/screenshots/ui', city = o.city || 'market';
let n = +(o.start || 1);
const captions = [];
const browser = await launch(), logs = [];

async function snap(page, name, caption, ms = 300) {
  await advance(page, ms); await page.waitForTimeout(350);   // let CSS transitions finish
  const file = join(out, `${String(n++).padStart(2, '0')}-${name}.png`);
  await shot(page, file); captions.push([file, caption]); process.stdout.write(`${file}\n`);
}
const click = (page, sel) => page.click(sel, { timeout: 5000 });
const toWorld = (page, fn) => page.evaluate(fn);

async function desktop() {
  const { page, context } = await openPage(browser, { viewport: 'desktop', logs });
  logs.push('---- desktop start screen');
  await page.goto(url()); await ready(page);
  await snap(page, 'start-screen', 'Start screen as a first-time visitor sees it.');
  await click(page, '#setup summary');
  await snap(page, 'start-city-options', 'City options expanded: map, nearby cities, night lights, start, era, money, growth.');
  await page.evaluate(() => { document.getElementById('setupGrid').scrollTop = 9999; });
  await snap(page, 'start-city-options-lower', 'City options scrolled: traffic, land value, interface, camera, weather and graphics.');
  for (const era of ['1906', '1960', '1999', 'today']) {
    await page.evaluate(() => { document.getElementById('setupGrid').scrollTop = 0; });
    await click(page, `#setupGrid [data-k="era"] [data-v="${era}"]`);
    await page.evaluate(() => { const n = document.getElementById('setupNote'); n.scrollIntoView({ block: 'center' }); });
    await snap(page, `start-era-${era}`, `Era ${era} selected; the note under the grid describes it.`);
  }
  await page.evaluate(() => { document.getElementById('setupGrid').scrollTop = 0; });
  await click(page, '#setupGrid [data-k="map"] [data-v="compact"]');
  await snap(page, 'start-map-compact', 'Compressed SF picked: the note warns the page reloads.');
  await click(page, '#setupGrid [data-k="map"] [data-v="region"]');
  await click(page, '#setup summary');
  await click(page, '#startDemo');
  await snap(page, 'start-starter-cities', 'Starter cities list, including the "Kdog\'s Project" example that loads from the cloud.');
  await click(page, '[data-ex="kdog"]'); await page.waitForTimeout(3000);
  // in Phase 0 the Supabase project was down and these two showed errors; with it back, the example loads the city
  if (await page.evaluate(() => window.game.mode === 'play')) {
    await snap(page, 'start-example-cloud', 'The cloud example loaded from the start screen.');
    await page.goto(url()); await ready(page);
  } else await snap(page, 'start-example-cloud-error', 'Opening the cloud example while the Supabase project does not resolve.');
  await click(page, '#startCloud'); await page.waitForTimeout(3000);
  await snap(page, 'start-load-saved-error', '"Load a saved city": the list for this browser (an error while the Supabase project does not resolve).');

  logs.push(`---- desktop ${city}`);
  await startCity(page, { city });
  await page.evaluate(() => { window.game.city.cfg.tips = false; });
  await setTime(page, 13, 'real');
  await snap(page, 'hud-inspect', 'In-game HUD with the Inspect tool: no options bar.');
  const tools = [
    ['road', [['roadMode', 'straight'], ['roadMode', 'curve'], ['roadMode', 'blocks'], ['roadMode', 'copy'], ['roadMode', 'upgrade']]],
    ['zone', [['zoneMode', 'brush'], ['zoneMode', 'fill'], ['zoneMode', 'rect']]],
    ['build', [['buildCat', 'park'], ['buildCat', 'service'], ['buildCat', 'landmark'], ['buildCat', 'night'], ['buildCat', 'sport'], ['buildCat', 'fill']]],
    ['transit', [['lineType', 'bus'], ['lineType', 'metro'], ['lineType', 'cable'], ['lineType', 'ferry']]],
    ['terrain', [['terraMode', 'raise'], ['terraMode', 'pier']]],
    ['bulldoze', []],
  ];
  for (const [tool, modes] of tools) {
    await click(page, `.toolbar [data-tool="${tool}"]`);
    if (!modes.length) await snap(page, `tool-${tool}`, `${tool} tool selected.`);
    for (const [act, v] of modes) {
      const sel = `#options [data-act="${act}"][data-v="${v}"]`;
      if (await page.$(sel)) await click(page, sel);
      await snap(page, `tool-${tool}-${v}`, `${tool} tool, ${v} options bar.`);
    }
  }
  await click(page, '#moreBtn');
  await snap(page, 'more-menu', 'More menu: lock, unlock, disasters.');
  await click(page, '#morePop [data-more="disaster"]');
  await snap(page, 'tool-disaster', 'Disasters options bar (fire on click, earthquake slider).');
  await page.keyboard.press('Escape'); await click(page, '.toolbar [data-tool="inspect"]');

  // City panel: every tab
  await click(page, '#cityBtn');
  for (const t of ['economy', 'hoods', 'feed', 'tech', 'night', 'sports', 'events', 'graphs', 'ach']) {
    await click(page, `#tabs [data-tab="${t}"]`);
    await snap(page, `city-panel-${t}`, `City panel, ${t} tab.`);
  }
  await click(page, '#drawerClose');

  // overlays and legend
  await click(page, '#ovBtn');
  for (const ov of ['lv', 'dens', 'traffic', 'transit', 'noise', 'svc', 'sat', 'hood']) {
    await click(page, `#ovList [data-v="${ov}"]`); await advance(page, 1700);
    await snap(page, `overlay-${ov}`, `Overlay ${ov} with its legend.`);
  }
  await click(page, '#ovList [data-v="none"]');
  // highlight view
  await click(page, '#findList [data-find="clubs"]'); await click(page, '#findList [data-find="service"]');
  await setTime(page, 22, 'real');
  await snap(page, 'highlight-view', 'Highlight view: beams over nightclubs and services at night.', 900);
  await click(page, '#findNext'); await snap(page, 'highlight-next', 'Highlight view after Next: camera flies to the first hit.', 1500);
  await click(page, '#findList [data-find="clubs"]'); await click(page, '#findList [data-find="service"]');
  await click(page, '#ovBtn');
  await setTime(page, 13, 'real');
  for (const pop of ['sunBtn', 'wxBtn']) { await click(page, `#${pop}`); await snap(page, `popover-${pop.replace('Btn', '')}`, `${pop === 'sunBtn' ? 'Time of day' : 'Weather'} pop-over.`); await click(page, `#${pop}`); }

  // building info and road details by clicking the canvas
  await page.evaluate(() => { const g = window.game; g.rig.set(g.rig.gTarget.x, g.rig.gTarget.z, 700, g.rig.gYaw, 0.75, true); });
  await advance(page, 400);
  const bxy = await toWorld(page, async () => {
    const W = await import('/js/world.js'), g = window.game; let best = null;
    for (const b of W.buildings.values()) { if (b.sp) continue; const x = W.cellX(b.i) + b.w * 4, z = W.cellZ(b.j) + b.d * 4, s = g.worldToScreen(x, z, b.baseY + b.height * 0.5); if (s[2] && s[0] > 300 && s[0] < 1100 && s[1] > 200 && s[1] < 700 && (!best || b.height > best.h)) best = { x: s[0], y: s[1], h: b.height }; }
    return best;
  });
  if (bxy) { await page.mouse.click(bxy.x, bxy.y); await snap(page, 'info-building', 'Building info panel for the tallest building on screen.'); }
  const rxy = await toWorld(page, () => {
    const g = window.game; for (const s of g.roads.segs.values()) { if (s.type !== 'avenue' && s.type !== 'boulevard') continue; const k = Math.floor(s.pts.length / 4) * 2, p = g.worldToScreen(s.pts[k], s.pts[k + 1]); if (p[2] && p[0] > 300 && p[0] < 1100 && p[1] > 200 && p[1] < 700) return { x: p[0], y: p[1] }; }
    return null;
  });
  if (rxy) { await page.keyboard.press('Escape'); await page.mouse.click(rxy.x, rxy.y); await advance(page, 2500); await snap(page, 'info-road', 'Road details panel: lanes, flow, junction controls.'); }

  // menu
  await page.keyboard.press('Escape');
  await click(page, '#menuBtn'); await page.waitForTimeout(2500);
  await snap(page, 'menu', 'Menu: cloud saves (with the save-server error), settings, city.');
  await page.evaluate(() => { for (const d of document.querySelectorAll('#menu details')) d.open = true; });
  await page.evaluate(() => { document.getElementById('syncCode').value = 'sf-sync-code-hidden-in-screenshots'; });   // never photograph a real sync code
  await snap(page, 'menu-expanded', 'Menu with "Sync code and files" and "More settings" open.');
  await page.evaluate(() => { document.querySelector('#menu .modal-card').scrollTop = 9999; });
  await snap(page, 'menu-expanded-lower', 'Menu scrolled to the bottom.');
  await click(page, '#menuClose');
  await context.close();
}

async function mobile() {
  const { page, context } = await openPage(browser, { viewport: 'mobile', logs });
  logs.push('---- mobile start screen');
  await page.goto(url()); await ready(page);
  await snap(page, 'mobile-start-screen', 'Start screen at 390 px.');
  await page.tap('#setup summary');
  await snap(page, 'mobile-start-options', 'City options at 390 px.');
  logs.push(`---- mobile ${city}`);
  await startCity(page, { city });
  await page.evaluate(() => { window.game.city.cfg.tips = false; });
  await setTime(page, 13, 'real');
  await snap(page, 'mobile-hud', 'HUD at 390 px: the Menu and City panel buttons are off the right edge.');
  await page.tap('.toolbar [data-tool="build"]');
  await snap(page, 'mobile-build', 'Build options at 390 px.');
  await page.tap('.toolbar [data-tool="zone"]');
  await snap(page, 'mobile-zone', 'Zone options at 390 px.');
  await page.tap('#ticker');
  await snap(page, 'mobile-city-panel', 'City panel at 390 px, opened from the feed ticker (its own button is off-screen).');
  await page.evaluate(() => window.game.ui.panels.toggle(false));
  await page.tap('#topMin');
  await snap(page, 'mobile-collapsed', 'Top bar collapsed at 390 px: the Menu button comes back, the City panel button stays hidden.');
  await page.tap('#menuBtn'); await page.waitForTimeout(2500);
  await snap(page, 'mobile-menu', 'Menu at 390 px.');
  await context.close();
}

const vps = (o.viewports || 'desktop,mobile').split(',');
if (vps.includes('desktop')) await desktop();
if (vps.includes('mobile')) await mobile();
await browser.close();
saveConsole(out, logs, `ui-surfaces.mjs ${process.argv.slice(2).join(' ')}`); compress(out);
console.log(JSON.stringify(captions));
