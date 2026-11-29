// Il pulsante «Esporta profili attivi» in un browser vero, con profili inventati e Firestore finto: nessuna scrittura, nessun nome nel file.
//   node tests/profili-export-browser.js
const path = require('path'); const fs = require('fs');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const ROOT = path.join(__dirname, '..');
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log('FALLITO:', msg); } };
(async () => {
  const browser = await pw.chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  for (const [width, height] of [[1400, 1000], [390, 844]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, acceptDownloads: true });
    await ctx.route('**/*', (r) => { const u = r.request().url(); return u.startsWith('file://') && !/vendor\/firebase/.test(u) ? r.continue() : r.abort(); });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('file://' + path.join(ROOT, 'index.html'));
    await page.waitForTimeout(800);
    // profili creati con le funzioni vere dell'app
    await page.evaluate(async () => {
      for (const [name, level] of [['Gruppo inventato', 5], ['Persona Inventata', 6]]) {
        localStorage.setItem('pdm_group_name', name); recallGroupLevel();
        state.exercise = 'griglie'; state.level = level; state.griglieRowsOverride = 6; await generate();
      }
    });
    await page.waitForTimeout(400);
    // Firestore finto: un profilo solo online; ogni scrittura viene contata
    await page.evaluate(() => {
      window.__writes = 0;
      const online = { groupProgress: { 'Solo Online': { data: JSON.stringify({ u: 5, levels: { analogie: 7 }, ex: {} }) } }, materialHistory: { 'Solo Online': { usedAnalogie: ['x-y'] } } };
      const snap = (v) => ({ exists: !!v, data: () => v });
      firestoreDb = { collection: (c) => ({
        get: async () => ({ forEach: (f) => Object.keys(online[c] || {}).forEach((id) => f({ id })) }),
        doc: (id) => ({ get: async () => snap((online[c] || {})[id]), set: async () => { window.__writes++; }, delete: async () => { window.__writes++; } }),
      }) };
      firebaseConfig.apiKey = 'finta'; sharedHistoryReady = true;
    });
    const before = await page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k !== 'pdm_export_profili').sort()));
    if (width < 900) await page.click('#btnMenu');
    await page.click('#btnProfiliExport');
    await page.waitForSelector('#profiliDownload:not([disabled])');
    check(await page.locator('.profili-row').count() === 3, `${width}px: attesi 3 profili`);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-${width}.png` });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#profiliDownload')]);
    const text = fs.readFileSync(await dl.path(), 'utf8'); const data = JSON.parse(text);
    check(!/Gruppo inventato|Persona Inventata|Solo Online/.test(text), 'nel file compare un nome');
    check(data.profili.length === 3 && data.datiOnline === 'letti', 'profili o stato online errati');
    const levels = data.profili.flatMap((p) => p.esercizi.filter((e) => e.id === 'griglie').map((e) => e.ultimoLivelloImpostato));
    check(levels.includes(5) && levels.includes(6), 'livelli 5 e 6 non trovati: ' + levels);
    check(data.profili.some((p) => p.esercizi.some((e) => e.id === 'analogie' && e.ultimoLivelloImpostato === 7)), 'profilo solo online mancante');
    check(data.profili.some((p) => p.impostazioni && p.impostazioni.griglieRowsOverride === 6), 'opzioni del gruppo mancanti');
    check(data.catalogo.length === 10, 'catalogo incompleto: ' + data.catalogo.length);
    check(await page.evaluate(() => window.__writes) === 0, 'l\'esportazione ha scritto online');
    const after = await page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k !== 'pdm_export_profili').sort()));
    check(before === after, 'l\'esportazione ha cambiato i dati del browser');
    check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'scorrimento laterale');
    check(!errors.length, 'errori in pagina: ' + errors.join(' | '));
    if (process.env.SAMPLE && width > 900) fs.writeFileSync(process.env.SAMPLE, text);
    await ctx.close();
  }
  await browser.close();
  console.log(fails ? `FALLITO: ${fails} controlli` : 'OK: esportazione profili corretta su computer e telefono');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
