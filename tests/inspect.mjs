import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--window-size=1440,900'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game);
await page.waitForTimeout(1500);
const out = await page.evaluate(() => {
  const g = window.game;
  const counts = { Mesh: 0, Instanced: 0, Line: 0, Sprite: 0, Points: 0, Groups: 0, castShadow: 0, visibleMeshes: 0 };
  g.scene.traverse((o) => {
    if (o.isInstancedMesh) counts.Instanced++;
    else if (o.isMesh) counts.Mesh++;
    else if (o.isLine) counts.Line++;
    else if (o.isSprite) counts.Sprite++;
    else if (o.isPoints) counts.Points++;
    if (o.isGroup) counts.Groups++;
    if (o.isMesh) {
      if (o.castShadow) counts.castShadow++;
      let vis = true;
      let p = o;
      while (p) { if (!p.visible) vis = false; p = p.parent; }
      if (vis) counts.visibleMeshes++;
    }
  });
  const cats = {};
  const addCat = (k, v) => { cats[k] = cats[k] || { meshes: 0, cast: 0, tris: 0 }; cats[k].meshes += v.meshes; cats[k].cast += v.cast; cats[k].tris += v.tris; };
  const stat = (root) => { let meshes = 0, cast = 0, tris = 0; root.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && o.geometry) { meshes++; if (o.castShadow) cast++; const t = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position?.count || 0) / 3; tris += t * (o.isInstancedMesh ? o.count : 1); } }); return { meshes, cast, tris: Math.round(tris) }; };
  addCat('houses', { meshes: 0, cast: 0, tris: 0 });
  for (const ch of g.world.group.children) {
    const s = stat(ch);
    if (ch.name.startsWith('house-')) addCat('houses', s);
    else if (ch.name === 'dom-kultury') addCat('club', s);
    else if (ch.name.startsWith('speaker-station')) addCat('speakers', s);
    else if (ch.name === 'football-goal') addCat('goal', s);
    else if (ch.type === 'Line') addCat('lines', { meshes: 1, cast: 0, tris: 0 });
    else if (ch.isMesh) addCat('worldMeshes', s);
    else if (ch.isGroup && !['bike-station','board-station','lego-station','hq-station'].includes(ch.name)) addCat('otherGroups:' + (ch.name || ch.id), s);
    else addCat(ch.name || 'other', s);
  }
  addCat('characters', stat({ traverse: (fn) => g.characters.forEach((c) => c.root.traverse(fn)) }));
  addCat('keeper', stat(g.world.keeper));
  addCat('pickups', stat({ traverse: (fn) => g.world.pickups.forEach((p) => p.root.traverse(fn)) }));
  addCat('sky', stat(g.world.sky));
  const top = Object.entries(cats).sort((a, b) => b[1].meshes - a[1].meshes).slice(0, 25);
  return { counts, top };
});
console.log(JSON.stringify(out, null, 2));
await browser.close();
