// Pulsante «Esporta profili attivi»: scelta dei profili, lettura (SOLO lettura) dei dati locali e online, scaricamento del file.
// La logica e il filtro dei campi stanno in profili-export.js. Qui non si scrive mai su Firestore e non si cambiano i dati dei gruppi.
const PROFILE_EXPORT_KEY = "pdm_export_profili";   // solo in questo browser: nome -> {code, include}

function profiliPrefsLoad(){
  try{ const v = JSON.parse(localStorage.getItem(PROFILE_EXPORT_KEY) || "{}"); return v && typeof v === "object" ? v : {}; }
  catch(e){ return {}; }
}

function profiliWithTimeout(promise){
  return Promise.race([promise, new Promise((_, reject)=>setTimeout(()=>reject({code:"tempo-scaduto"}), 10000))]);
}

// Elenco dei profili: quelli di questo browser + quelli che hanno una progressione online.
async function profiliList(){
  const names = new Set();
  Object.keys(localStorage).forEach(k=>{ const c = PdmBackup.classify(k); if(c && c.group) names.add(c.group); });
  if(currentGroupKey()) names.add(currentGroupKey());
  let online = "non configurati";
  if(firebaseConfig.apiKey){
    online = "non letti";
    if(sharedHistoryReady){
      try{
        const snap = await profiliWithTimeout(firestoreDb.collection("groupProgress").get({source:"server"}));
        snap.forEach(doc=>names.add(doc.id));
        online = "letti";
      } catch(e){ console.error("Esportazione profili — elenco online non letto:", e); }
    }
  }
  names.delete("_prova");
  return { names: [...names].sort((a,b)=>a.localeCompare(b,"it")), online };
}

// Raccoglie i dati di un profilo unendo browser e online, senza salvare nulla.
async function profiliRead(group){
  let progress = progressLoad(group);
  const history = {};
  const addHistory = (collection, field, list, olderFirst)=>{
    history[collection] = history[collection] || {};
    const have = history[collection][field] || [];
    const set = new Set(have);
    const extra = list.filter(x=>!set.has(x));
    history[collection][field] = olderFirst ? extra.concat(have) : have.concat(extra);
  };
  Object.keys(localStorage).forEach(k=>{
    const c = PdmBackup.classify(k);
    if(c && c.type==="hist" && c.group===group) addHistory(c.collection, c.field, localHistGet(group, c.collection, c.field));
  });
  let onlineRead = false;
  if(firebaseConfig.apiKey && sharedHistoryReady){
    try{
      const get = c => profiliWithTimeout(firestoreDb.collection(c).doc(group).get({source:"server"}));
      const doc = await get("groupProgress");
      if(doc.exists) progress = progressMerge(progress, JSON.parse(doc.data().data || "{}"));
      for(const c of HISTORY_COLLECTIONS){
        const h = await get(c);
        if(!h.exists) continue;
        Object.entries(h.data()).forEach(([field, list])=>{ if(Array.isArray(list)) addHistory(c, field, list, true); });
      }
      onlineRead = true;
    } catch(e){ console.error("Esportazione profili — dati online non letti:", e); }
  }
  let settings = progress.groupSettings || null;
  if(!settings) try{ settings = JSON.parse(localStorage.getItem(GROUP_SETTINGS_PREFIX + group) || "null"); }catch(e){}
  return { progress, settings, history, onlineRead };
}

function profiliEl(tag, text, css){
  const el = document.createElement(tag);
  if(text) el.textContent = text;
  if(css) el.style.cssText = css;
  return el;
}

async function profiliOpenPanel(){
  if(document.getElementById("profiliPanel")) return;
  const panel = profiliEl("div", "", "position:fixed;inset:0;z-index:1000;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:12px;");
  panel.id = "profiliPanel";
  const box = profiliEl("div", "", "background:#fff;color:#222;border-radius:12px;padding:18px;width:100%;max-width:520px;max-height:90vh;overflow:auto;font-size:14px;");
  panel.appendChild(box);
  box.appendChild(profiliEl("h2", "Esporta profili attivi", "font-size:18px;margin:0 0 8px;"));
  const status = profiliEl("div", "Cerco i profili…", "margin-bottom:10px;");
  status.id = "profiliStatus";
  box.appendChild(status);
  const list = profiliEl("div");
  box.appendChild(list);
  const download = profiliEl("button", "Scarica il file", "");
  download.className = "action primary"; download.id = "profiliDownload"; download.disabled = true;
  const close = profiliEl("button", "Chiudi", "");
  close.className = "action ghost";
  close.onclick = ()=>panel.remove();
  box.appendChild(download); box.appendChild(close);
  document.body.appendChild(panel);

  const { names, online } = await profiliList();
  const warning = online==="non letti" ? " ATTENZIONE: i profili online non sono stati letti, l'elenco può essere incompleto o non aggiornato." : "";
  if(!names.length){ status.textContent = "Nessun profilo trovato." + warning; return; }
  status.textContent = "Spunta i profili attivi. Nel file va solo il codice, non il nome: controlla che il codice non identifichi la persona." + warning;
  const prefs = profiliPrefsLoad();
  const used = Object.values(prefs).map(p=>p.code);
  const rows = names.map(group=>{
    let code = prefs[group] && prefs[group].code;
    if(!code){ code = PdmProfili.nextCode(used); used.push(code); }
    const row = profiliEl("div", "", "display:flex;gap:8px;align-items:center;margin-bottom:8px;");
    row.className = "profili-row";
    const check = document.createElement("input");
    check.type = "checkbox"; check.checked = !(prefs[group] && prefs[group].include===false);
    check.setAttribute("aria-label", "Includi " + group);
    const name = profiliEl("span", group, "flex:1;overflow-wrap:anywhere;");
    const input = document.createElement("input");
    input.type = "text"; input.value = code; input.maxLength = 12;
    input.setAttribute("aria-label", "Codice di " + group);
    input.style.cssText = "width:90px;padding:6px;border:1px solid #bbb;border-radius:6px;";
    row.appendChild(check); row.appendChild(name); row.appendChild(input);
    list.appendChild(row);
    return { group, check, input };
  });
  download.disabled = false;
  download.onclick = async ()=>{
    const chosen = rows.filter(r=>r.check.checked).map(r=>({ group:r.group, code:r.input.value.trim() }));
    if(!chosen.length){ status.textContent = "Spunta almeno un profilo."; return; }
    // si controllano tutti i codici scritti, anche dei profili non spuntati, perché vengono ricordati
    const problem = PdmProfili.checkCodes(rows.map(r=>({ group:r.group, code:r.input.value.trim() })));
    if(problem){ status.textContent = problem; return; }
    download.disabled = true; status.textContent = "Preparo il file…";
    try{
      rows.forEach(r=>{ prefs[r.group] = { code:r.input.value.trim(), include:r.check.checked }; });
      try{ localStorage.setItem(PROFILE_EXPORT_KEY, JSON.stringify(prefs)); }catch(e){}
      const profiles = [];
      for(const p of chosen) profiles.push(Object.assign({ code:p.code }, await profiliRead(p.group)));
      profiles.sort((a,b)=>a.code.localeCompare(b.code,"it",{numeric:true}));
      let onlineStatus = online;
      if(online==="letti" && profiles.some(p=>!p.onlineRead)) onlineStatus = "letti in parte";
      const now = new Date();
      const data = PdmProfili.buildExport(profiles, {
        exercises: EXERCISES, materials: MATERIAL_OPTIONS, defaults: GROUP_SETTING_DEFAULTS,
        settingKeys: GROUP_SETTING_KEYS, maxLevel: MAX_LEVEL
      }, now.toISOString(), onlineStatus);
      saveAs(new Blob([JSON.stringify(data, null, 1)], {type:"application/json"}), PdmProfili.fileName(now));
      status.textContent = `File scaricato con ${profiles.length} profili.` +
        ((onlineStatus==="non letti" || onlineStatus==="letti in parte") ? ` ATTENZIONE: dati online ${onlineStatus}; controlla la connessione e riprova.` : "");
    } catch(e){
      console.error(e);
      status.textContent = "Non sono riuscito a preparare il file: " + (e && e.message ? e.message : e);
    }
    download.disabled = false;
  };
}

document.getElementById("btnProfiliExport").addEventListener("click", profiliOpenPanel);
