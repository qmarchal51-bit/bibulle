// Parcours complet contre un faux Google Drive. Prérequis : python3 tests/fixtures.py && npm run build
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { preview } from 'vite';

const OUT = 'tests/out/';
const books = readdirSync(OUT).filter((f) => /\.(cb.|pdf)$/.test(f)).map((name, i) => ({ id: `b${i}`, name, data: readFileSync(OUT + name) }));
const app = new Map(); // espace privé
const stats = { bytes: {}, logins: [], writes: 0 };
let expired = false;

async function mock(ctx, origin) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await ctx.route(/^https:/, async (r) => {
    const q = r.request(); const u = new URL(q.url()); const s = u.searchParams;
    const send = (body, status = 200, headers = {}) => r.fulfill({ status, headers: { ...cors, ...headers }, body: Buffer.isBuffer(body) ? body : JSON.stringify(body) });
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (u.host === 'accounts.google.com') {
      stats.logins.push(Object.fromEntries(s)); expired = false;
      const h = new URLSearchParams({ state: s.get('state'), access_token: 'TOK', expires_in: '3600', scope: s.get('scope') });
      return r.fulfill({ contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(`${s.get('redirect_uri')}#${h}`)})</script>` });
    }
    if (u.host === 'graphql.anilist.co') return send({ data: { Page: { media: [{ title: { romaji: 'Le Phare' }, synonyms: [], description: 'Une île,<br>un <i>gardien</i>.', genres: ['Mystère'], countryOfOrigin: 'FR', startDate: { year: 2019 }, siteUrl: 'https://anilist.co/1', staff: { edges: [{ role: 'Story & Art', node: { name: { full: 'J. Morvan' } } }] } }] } } });
    if (u.pathname.startsWith('/books/')) return send({}, 429);
    if (u.host !== 'www.googleapis.com') return r.abort();
    assert.equal(q.headers().authorization, 'Bearer TOK');
    if (expired) return send({ error: 'expired' }, 401);
    if (u.pathname.endsWith('/about')) return send({ user: { emailAddress: 'test@example.com' } });
    const id = u.pathname.match(/files\/(\w+)/)?.[1];
    if (u.pathname.startsWith('/upload/')) {
      stats.writes++;
      let key = id;
      if (id) app.get(id).data = JSON.parse(q.postData());
      else { const [m, d] = q.postData().split(/--b[\w-]+(?:\r\n|--)/).filter(Boolean).map((x) => JSON.parse(x.split('\r\n\r\n')[1])); key = `a${app.size}`; app.set(key, { name: m.name, data: d }); }
      app.get(key).v = String(stats.writes);
      return send({ id: key, modifiedTime: app.get(key).v });
    }
    if (id) {
      if (app.has(id)) { stats.reads = (stats.reads ?? 0) + 1; return send(app.get(id).data); }
      const b = books.find((x) => x.id === id);
      const m = q.headers().range?.match(/bytes=(\d+)-(\d+)/);
      const part = m ? b.data.subarray(+m[1], +m[2] + 1) : b.data;
      stats.bytes[b.name] = (stats.bytes[b.name] ?? 0) + part.length;
      return send(part, m ? 206 : 200);
    }
    const query = s.get('q');
    if (s.get('spaces')) return send({ files: [...app].filter(([, f]) => query.includes(`'${f.name}'`)).map(([i, f]) => ({ id: i, modifiedTime: f.v })) });
    const folder = (i, name) => ({ id: i, name, mimeType: 'application/vnd.google-apps.folder' });
    if (query.includes("'root'")) return send({ files: [folder('lib', 'Livres')] });
    if (query.includes("mimeType=")) return send({ files: [] });
    if (query.includes("'lib'")) return send({ files: [folder('sub', 'Suite'), ...books.slice(0, 4).map(file)] });
    return send({ files: books.slice(4).map(file) });
  });
  const file = (b, i) => ({ id: b.id, name: b.name, size: String(b.data.length), mimeType: 'x', createdTime: `2026-01-${10 + i}` });
}

// « telephone », « tablette » ou les deux ; chaque partie peut tourner en parallèle.
const part = process.argv[2] ?? 'tout';
const port = part === 'tablette' ? 4598 : 4599;
const server = await preview({ preview: { port } });
const url = `http://localhost:${port}/`;
const browser = await chromium.launch();
const errors = [];
async function device(viewport, opts = {}) {
  const ctx = await browser.newContext({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2, serviceWorkers: 'block', locale: 'fr-FR', ...opts });
  ctx.setDefaultTimeout(8000);
  await mock(ctx);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(url);
  return p;
}
const shot = (p, n) => p.screenshot({ path: `${OUT}${n}.png` });
const step = (s) => console.log('✓', s);
const shown = (p) => p.locator('.now img').evaluateAll((l) => l.map((i) => i.alt)).catch(() => []); // page en cours de rechargement
const expectShown = async (p, want) => {
  for (let i = 0; i < 60; i++) { if (JSON.stringify(await shown(p)) === JSON.stringify(want)) return; await p.waitForTimeout(100); }
  assert.deepEqual(await shown(p), want);
};
const toLibrary = (p) => p.locator('.nav').getByRole('button', { name: 'Bibliothèque' }).click();
const card = (p, t) => p.locator('.grid .card', { hasText: t }).first();

try {
  if (part !== 'tablette') {
  const phone = await device({ width: 412, height: 860 });
  await shot(phone, '1-configuration');
  await phone.getByLabel('ID client').fill('123-abc.apps.googleusercontent.com');
  await phone.getByRole('button', { name: 'Continuer' }).click();
  await phone.getByRole('button', { name: 'Se connecter' }).click();
  await phone.getByRole('button', { name: 'Livres' }).click();
  await phone.getByRole('button', { name: /Choisir/ }).click();
  await phone.locator('.resume').waitFor(); await phone.waitForFunction(() => document.querySelectorAll('.home .cover img').length >= 4);
  await shot(phone, '2a-accueil-vide'); await toLibrary(phone);
  await card(phone, 'Kitsune no Mori').waitFor();
  await phone.waitForFunction(() => document.querySelectorAll('.grid .cover img').length >= 9);
  assert(!phone.url().includes('access_token'));
  step('connexion, choix du dossier, couvertures et ComicInfo');
  assert.equal(await phone.locator('.grid .card').count(), 10);
  assert.equal(await card(phone, 'Phare').locator('.badge').textContent(), '3');
  step('séries regroupées malgré les noms en vrac');
  await shot(phone, '2-bibliotheque');

  await card(phone, 'Phare').click(); await phone.waitForTimeout(400); await shot(phone, '2c-serie');
  await phone.getByRole('button', { name: /^Lire/ }).click();
  await expectShown(phone, ['Page 1']);
  await phone.waitForTimeout(300); await shot(phone, '2b-aide'); await phone.locator('.help').click();
  for (const n of [2, 3]) { await phone.touchscreen.tap(390, 400); await expectShown(phone, [`Page ${n}`]); await phone.waitForTimeout(50); }
  await phone.touchscreen.tap(20, 400); await expectShown(phone, ['Page 2']);
  await phone.touchscreen.tap(206, 400);
  await phone.locator('.controls').waitFor();
  await shot(phone, '3-lecteur');
  await phone.touchscreen.tap(206, 300); await phone.locator('.controls').waitFor({ state: 'detached' });
  await phone.touchscreen.tap(206, 400); await phone.waitForTimeout(80); await phone.touchscreen.tap(206, 400);
  await phone.waitForFunction(() => document.querySelector('.now').style.transform.includes('scale(2.5)'));
  step('CBZ : pages, menu, zoom');
  await phone.waitForTimeout(4500);
  const progress = () => [...app.values()].find((f) => f.name === 'progression.json')?.data;
  assert.equal(Object.values(progress())[0].page, 1);
  step('progression envoyée dans Drive');

  // Le jeton expire en pleine lecture : renouvellement et retour à la même page, sans intervention.
  await phone.touchscreen.tap(206, 400); await phone.waitForTimeout(80); await phone.touchscreen.tap(206, 400);
  await phone.waitForFunction(() => !document.querySelector('.now').style.transform);
  const before = stats.logins.length; expired = true;
  await phone.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await phone.waitForFunction(() => performance.getEntriesByType('navigation')[0].startTime === 0 && performance.now() < 4000);
  await expectShown(phone, ['Page 2']);
  assert.equal(stats.logins.length, before + 1); assert.equal(stats.logins.at(-1).prompt, 'none');
  assert.equal(await phone.locator('.banner').count(), 0); step('session renouvelée en pleine lecture');
  // Touches rapides pendant l'animation : aucune ne se perd.
  await phone.waitForTimeout(300);
  for (let i = 0; i < 4; i++) { await phone.touchscreen.tap(390, 400); await phone.waitForTimeout(60); }
  await expectShown(phone, ['Page 6']); step('touches rapides toutes prises en compte');
  // Seconde expiration rapprochée : pas de boucle, on demande.
  expired = true; await phone.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await phone.locator('.banner').click(); await expectShown(phone, ['Page 6']); step('pas de boucle de connexion');

  await phone.goto(`${url}#/dossier`); await phone.getByRole('button', { name: 'Livres' }).click(); await phone.getByRole('button', { name: /Choisir/ }).click();
  await phone.locator('.resume').waitFor(); step('même dossier choisi à nouveau');
  await phone.locator('.nav').getByRole('button', { name: 'Réglages' }).click();
  await phone.getByRole('button', { name: 'Se déconnecter' }).click();
  await phone.getByRole('button', { name: 'Se connecter' }).waitFor();
  assert.deepEqual(await phone.evaluate(async () => {
    const n = await new Promise((ok) => { const r = indexedDB.open('keyval-store'); r.onsuccess = () => { const q = r.result.transaction('keyval').objectStore('keyval').count(); q.onsuccess = () => ok(q.result); }; });
    return [n, localStorage.getItem('token'), localStorage.getItem('email')];
  }), [0, null, null]);
  assert.equal(Object.values(progress())[0].page, 5); step('déconnexion : appareil vidé, progression gardée dans Drive');
  }

  if (part !== 'telephone') {
  // Tablette : retrouve dossier et progression sans rien choisir.
  if (part === 'tablette') {
    app.set('a0', { name: 'preferences.json', v: '1', data: { folder: { value: { id: 'lib', name: 'Livres' }, t: 1 } } });
    app.set('a1', { name: 'progression.json', v: '1', data: { [books.find((b) => b.name.includes('T01')).id]: { page: 1, total: 12, done: false, t: 1 } } });
  }
  const tab = await device({ width: 1280, height: 800 });
  await tab.getByLabel('ID client').fill('123-abc.apps.googleusercontent.com');
  await tab.getByRole('button', { name: 'Continuer' }).click();
  await tab.getByRole('button', { name: 'Se connecter' }).click();
  await tab.getByRole('button', { name: 'Reprendre' }).waitFor(); await tab.locator('.nav').waitFor();
  await tab.waitForFunction(() => document.querySelectorAll('.home .cover img').length >= 4);
  await tab.evaluate(() => localStorage.setItem('aideVue', '1')); await tab.waitForTimeout(300);
  await shot(tab, '4-tablette');
  await tab.getByRole('button', { name: 'Reprendre' }).click();
  const from = part === 'tablette' ? 2 : 6;
  await expectShown(tab, [`Page ${from}`]);
  step('reprise sur un autre appareil, une seule page affichée en paysage');
  await shot(tab, '5-page-unique');
  for (const [k, n] of [['ArrowRight', from + 1], ['ArrowRight', from + 2], ['ArrowLeft', from + 1]]) { await tab.keyboard.press(k); await expectShown(tab, [`Page ${n}`]); }
  step('avance et recule d’une page à la fois');
  await tab.keyboard.press('Escape'); await toLibrary(tab);

  await card(tab, 'Kitsune').click(); await tab.getByRole('button', { name: /^Lire/ }).click(); await expectShown(tab, ['Page 1']);
  await tab.touchscreen.tap(30, 400); await expectShown(tab, ['Page 2']); step('manga : droite à gauche');
  await tab.keyboard.press('Escape'); await tab.locator('.hero').waitFor(); await tab.getByLabel('Retour').click();

  await card(tab, 'Captain Orbit').click();
  for (const i of [0, 1]) {
    await tab.locator('.grid .card').nth(i).click(); await expectShown(tab, ['Page 1']);
    for (let n = 2; n <= 6; n++) { await tab.keyboard.press('ArrowRight'); await expectShown(tab, [`Page ${n}`]); }
    await tab.keyboard.press('ArrowRight'); await tab.locator('.end').waitFor();
    await tab.waitForTimeout(300); if (i === 0) await shot(tab, '5b-fin');
    if (i === 0) await tab.getByRole('button', { name: 'Quitter' }).click();
    else await tab.keyboard.press('Escape');
    await tab.locator('.hero').waitFor();
  }
  await tab.waitForFunction(() => document.querySelectorAll('.grid .done').length === 2);
  await tab.getByLabel('Actions pour Tome 1').click(); await tab.waitForTimeout(300); await shot(tab, '5c-actions');
  await tab.getByRole('button', { name: 'Marquer non lu' }).last().click(); await tab.waitForFunction(() => document.querySelectorAll('.grid .done').length === 1);
  await tab.getByRole('button', { name: 'Annuler' }).click(); await tab.waitForFunction(() => document.querySelectorAll('.grid .done').length === 2); step('actions par livre et annulation');
  step('CBR normal et solide, fin de livre, état « lu »');
  await tab.getByLabel('Retour').click();

  await card(tab, 'Carnets').click(); await tab.getByRole('button', { name: /^Lire/ }).click(); await expectShown(tab, ['Page 1']);
  await tab.keyboard.press('ArrowRight'); await expectShown(tab, ['Page 2']); step('PDF');
  await tab.keyboard.press('Escape'); await tab.locator('.hero').waitFor(); await tab.getByLabel('Retour').click();
  await card(tab, 'Abîmé').click(); await tab.getByRole('button', { name: /^Lire/ }).click();
  await tab.getByText('illisible ou endommagée').waitFor(); step('fichier abîmé : message clair');
  await tab.getByLabel('Fermer').click(); await tab.locator('.hero').waitFor(); await tab.getByLabel('Retour').click();

  await tab.waitForFunction(() => [...document.querySelectorAll('.grid .card')].some((c) => c.textContent.includes('J. Morvan')), null, { timeout: 25000 });
  step('informations complétées automatiquement');
  await card(tab, 'Phare').click(); await tab.waitForTimeout(400); await shot(tab, '6-serie');
  await tab.getByRole('button', { name: 'Classement' }).click();
  await tab.getByLabel('Nom de la série').fill('Le Grand Phare');
  await tab.getByRole('button', { name: 'Enregistrer' }).click();
  await tab.locator('h1', { hasText: 'Le Grand Phare' }).waitFor();
  assert.equal(await tab.locator('.grid .card').count(), 3);
  assert((await tab.locator('.authors').textContent()).includes('J. Morvan')); step('renommage de série');

  await tab.getByLabel('Retour').click(); await tab.locator('.nav').getByRole('button', { name: 'Réglages' }).click(); await tab.getByRole('button', { name: 'Sombre' }).click(); assert.equal(await tab.evaluate(() => document.documentElement.dataset.theme), 'sombre'); await tab.waitForTimeout(300); await shot(tab, '7-reglages');
  await toLibrary(tab); await tab.waitForTimeout(500); await shot(tab, '8-bibliotheque-sombre');
  step('réglages et thème sombre');
  }

  assert.deepEqual(errors, []);
  console.log('Tout est bon.');
} catch (e) {
  for (const [i, c] of browser.contexts().entries()) for (const p of c.pages()) await shot(p, `echec-${part}-${i}`);
  console.error(errors); throw e;
} finally { await browser.close(); await server.close(); }
