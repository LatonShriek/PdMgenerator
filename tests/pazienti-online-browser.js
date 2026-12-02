// Prova nel browser delle risposte dei pazienti ONLINE (Firestore finto, nessuna rete): salvataggio della seduta,
// QR code, risposte che arrivano dal telefono, pagina risposta.html, chiusura e «Fine percorso».
//   NODE_PATH=... CHROMIUM_PATH=... node tests/pazienti-online-browser.js
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const ROOT = path.join(__dirname, '..');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'KO   ') + m); if (!c) fails++; };

// Firestore finto condiviso fra le due pagine tramite un oggetto in Node (store) esposto con exposeFunction.
const FAKE = `
(function(){
  const listeners = [];
  function call(op, a){ return window.__fs(op, JSON.stringify(a)).then(JSON.parse); }
  function notify(){ listeners.forEach(l=>l()); }
  window.__fsNotify = notify;
  function docRef(p){ return {
    id: p.split('/').pop(), path:p,
    get: async ()=>{ const r = await call('get',{p}); return { exists:r.exists, data:()=>r.data, id:p.split('/').pop() }; },
    set: async (d,o)=>{ const r = await call('set',{p,d,merge:!!(o&&o.merge)}); if(r.err) throw {code:r.err}; },
    delete: async ()=>{ const r = await call('del',{p}); if(r.err) throw {code:r.err}; },
    collection: c=>colRef(p+'/'+c),
    onSnapshot: (cb,eb)=>{ const run=async()=>{ const r=await call('get',{p}); cb({exists:r.exists,data:()=>r.data}); }; listeners.push(run); run(); return ()=>{ const i=listeners.indexOf(run); if(i>=0) listeners.splice(i,1); }; },
    ref:null
  }; }
  function colRef(p){ return {
    doc:(id)=>docRef(p+'/'+(id||('auto'+Math.random().toString(36).slice(2,12)+Math.random().toString(36).slice(2,12)).slice(0,20))),
    get: async ()=>{ const r = await call('list',{p}); const docs = r.docs.map(x=>({id:x.id,data:()=>x.data,ref:docRef(p+'/'+x.id)})); return { forEach:f=>docs.forEach(f) }; },
    where: (f,op,v)=>colRef(p+'?'+f+'='+v),
    onSnapshot:(cb)=>{ const run=async()=>{ const r=await call('list',{p}); const docs=r.docs.map(x=>({id:x.id,data:()=>x.data})); cb({forEach:f=>docs.forEach(f)}); }; listeners.push(run); run(); return ()=>{ const i=listeners.indexOf(run); if(i>=0) listeners.splice(i,1); }; }
  }; }
  window.__fakeDb = {
    collection: colRef,
    batch: ()=>{ const ops=[]; return { set:(r,d,o)=>ops.push(['set',r,d,o]), delete:r=>ops.push(['del',r]), commit: async()=>{ for(const o of ops){ if(o[0]==='set') await o[1].set(o[2],o[3]); else await o[1].delete(); } } }; }
  };
})();`;

(async () => {
  const store = {};
  const fs = (op, a) => {
    a = JSON.parse(a);
    if (op === 'get') return JSON.stringify({ exists: a.p in store, data: store[a.p] });
    if (op === 'set') { store[a.p] = Object.assign({}, a.merge ? store[a.p] : {}, a.d); return JSON.stringify({}); }
    if (op === 'del') { delete store[a.p]; return JSON.stringify({}); }
    if (op === 'list') {
      const base = a.p.split('?')[0], filt = a.p.includes('?') ? a.p.split('?')[1].split('=') : null;
      const docs = Object.keys(store).filter(k => k.startsWith(base + '/') && k.slice(base.length + 1).indexOf('/') < 0)
        .map(k => ({ id: k.slice(base.length + 1), data: store[k] }));
      return JSON.stringify({ docs: filt ? docs.filter(d => String(d.data[filt[0]]) === filt[1]) : docs });
    }
  };
  const browser = await pw.chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
  await ctx.route('**/*', (r) => (r.request().url().startsWith('file://') ? r.continue() : r.abort()));
  await ctx.exposeFunction('__fs', async (op, a) => fs(op, a));
  const op = await ctx.newPage();
  const errs = []; op.on('pageerror', (e) => errs.push(e.message)); op.on('dialog', (d) => d.accept('CANCELLA'));
  await op.goto('file://' + path.join(ROOT, 'index.html'));
  await op.waitForTimeout(500);

  await op.evaluate((FAKE) => {
    localStorage.clear(); localStorage.setItem('pdm_group_name', 'PROVA');
    eval(FAKE);
    firebaseConfig.apiKey = firebaseConfig.apiKey || 'finta';
    firestoreDb = window.__fakeDb; sharedHistoryReady = true; lastSharedHistoryError = null;
    firebase.auth = () => ({ currentUser: { uid: 'UTENTE1' } });
    window.__pazBaseHref = 'https://esempio.it/app/index.html';
    recallGroupLevel(); renderProgressPanel();
  }, FAKE);
  ok(/Salvataggio online attivo/.test(await op.textContent('#pazOnlineLine')), 'riga di stato: salvataggio online attivo');
  await op.selectOption('#pazN', '3');
  await op.click('#pazStart');
  await op.waitForTimeout(1200);
  const sedKeys = () => Object.keys(store).filter(k => /^pazientiSedute\/[^/]+$/.test(k));
  ok(sedKeys().length === 1, 'la seduta è stata salvata online');
  const sid = sedKeys()[0].split('/')[1];
  ok(store['pazientiSedute/' + sid].owner === 'UTENTE1' && store['pazientiSedute/' + sid].n === 3 && store['pazientiSedute/' + sid].closed === false, 'documento pubblico: proprietario, n=3, aperta');
  ok('pazientiDati/' + sid in store, 'i dati completi sono in pazientiDati');

  // riquadro smartphone + QR
  await op.click('#pazPhoneToggle');
  await op.waitForSelector('.pz-qr svg');
  ok((await op.textContent('#pazPhoneUrl')) === 'https://esempio.it/app/risposta.html#s=' + sid, 'indirizzo del QR corretto');
  await op.click('#pazQrBig');
  ok(await op.isVisible('#pazQrOverlay svg'), 'QR a tutto schermo');
  await op.click('#pazQrOverlay');
  ok(!(await op.isVisible('#pazQrOverlay').catch(() => false)), 'il QR a tutto schermo si chiude con un tocco');

  // pagina del telefono (altra pagina, stesso Firestore finto)
  const ph = await ctx.newPage();
  const perrs = []; ph.on('pageerror', (e) => perrs.push(e.message));
  await ph.route(/vendor\/firebase-.*\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await ph.addInitScript((FAKE) => {
    window.addEventListener('DOMContentLoaded', () => {});
    eval(FAKE);
    const real = window.firebase;
    window.firebase = { initializeApp(){}, auth: () => ({ signInAnonymously: async () => ({}) }), firestore: () => window.__fakeDb };
  }, FAKE);
  await ph.goto('file://' + path.join(ROOT, 'risposta.html') + '#s=' + sid);
  await ph.waitForSelector('.pick button');
  ok((await ph.locator('.pick button').count()) === 3, 'il telefono offre 3 numeri di paziente');
  await ph.click('.pick button:nth-child(2)');
  await ph.waitForSelector('.pad button');
  await ph.click('.pad button:nth-child(3)');
  await ph.waitForTimeout(500);
  ok(JSON.stringify(Object.keys(store).filter(k => k.includes('/risposte/'))) === JSON.stringify(['pazientiSedute/' + sid + '/risposte/0_1']), 'risposta salvata con id quesito_paziente');
  ok(store['pazientiSedute/' + sid + '/risposte/0_1'].x === '3', 'valore 3 inviato dal paziente 2');
  await op.evaluate(() => window.__fsNotify());
  await op.waitForTimeout(500);
  ok(await op.inputValue('.pz-val[data-i="1"]') === '3', 'la risposta compare nel campo del paziente 2');
  ok(/1 su 3/.test(await op.textContent('#pazPhoneCount')), 'conteggio risposte arrivate');
  await ph.click('.pad button:nth-child(4)');
  await ph.waitForTimeout(300);
  await op.evaluate(() => window.__fsNotify()); await op.waitForTimeout(400);
  ok(await op.inputValue('.pz-val[data-i="1"]') === '4', 'il paziente può cambiare risposta');

  // nuovo quesito: il telefono lo vede
  await op.click('.pz-btn[data-i="0"][data-v="ok"]');
  await op.click('#pazNew');
  await op.waitForTimeout(1000);
  await ph.evaluate(() => window.__fsNotify()); await ph.waitForTimeout(300);
  ok(/Quesito 2/.test(await ph.textContent('.q')), 'il telefono mostra il quesito 2');

  // chiusura: il telefono lo sa
  await op.click('#pazClose'); await op.waitForTimeout(800);
  ok(store['pazientiSedute/' + sid].closed === true, 'seduta chiusa online');
  await ph.evaluate(() => window.__fsNotify()); await ph.waitForTimeout(300);
  ok(/Seduta terminata/.test(await ph.textContent('h1')), 'il telefono mostra «Seduta terminata»');

  // fine percorso: cancella tutto del gruppo
  await op.click('#pazEndPath'); await op.waitForTimeout(1200);
  ok(Object.keys(store).length === 0, 'Fine percorso: nulla resta su Firebase ' + Object.keys(store).join(','));
  ok(await op.evaluate(() => localStorage.getItem('pdm_pazienti::PROVA')) === null, 'Fine percorso: nulla resta nel browser');
  ok(/Fatto/.test(await op.textContent('#pazEndMsg')), 'messaggio di conferma');

  // indirizzo non valido sul telefono
  const ph2 = await ctx.newPage();
  await ph2.route(/vendor\/firebase-.*\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await ph2.goto('file://' + path.join(ROOT, 'risposta.html') + '#s=x');
  ok(/Indirizzo non valido/.test(await ph2.textContent('h1')), 'indirizzo non valido segnalato');

  ok(errs.length === 0 && perrs.length === 0, 'nessun errore nelle pagine ' + errs.concat(perrs).join('|'));
  await browser.close();
  console.log(fails ? `FALLITO: ${fails}` : 'TUTTO OK');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
