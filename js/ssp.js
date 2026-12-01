/* ===================== SSP data tables and SSP export =====================
   - Editable tables (contacts, CUI, locations, cloud, ESPs, interconnections, revisions,
     contracts, subcontractors) stored in settings().tables.
   - One SSP model rendered to both Word (.docx) and printable HTML so the two always match. */

const YN = ["Yes","No"];
const CMMC_STATUS_OPTS = ["Final Level 1 (Self)","Conditional Level 2 (Self)","Final Level 2 (Self)","Conditional Level 2 (C3PAO)","Final Level 2 (C3PAO)"];
const SSP_TABLES = {
  contacts:{title:"Key contacts and roles",help:"Who holds each role named in the SSP. Assessors interview these people.",cols:[
    {k:"role",l:"Role",ph:"System owner"},{k:"name",l:"Name"},{k:"title",l:"Title"},{k:"email",l:"Email",type:"email"},{k:"phone",l:"Phone",type:"tel"},{k:"resp",l:"Responsibilities"}]},
  cui:{title:"CUI handled",help:"Each kind of CUI the system receives or creates, where it comes from, and where it lives.",cols:[
    {k:"category",l:"CUI category",ph:"Controlled Technical Information"},{k:"example",l:"Example"},{k:"source",l:"Source"},{k:"stored",l:"Where stored"},{k:"access",l:"Who can access"}]},
  locations:{title:"Physical locations",cols:[
    {k:"name",l:"Location"},{k:"address",l:"Address"},{k:"purpose",l:"Purpose"},{k:"cui",l:"CUI present",opts:YN}]},
  cloud:{title:"Cloud services",help:"DFARS 252.204-7012(b)(2)(ii)(D): a cloud service that stores, processes, or transmits CUI must meet the FedRAMP Moderate baseline or equivalent.",cols:[
    {k:"service",l:"Service"},{k:"provider",l:"Provider"},{k:"use",l:"Used for"},{k:"fedramp",l:"FedRAMP status",opts:["FedRAMP High","FedRAMP Moderate","FedRAMP Moderate equivalent","Not FedRAMP","Unknown"]},{k:"cui",l:"Handles CUI",opts:YN}]},
  esps:{title:"External service providers (MSP / MSSP)",cols:[
    {k:"provider",l:"Provider"},{k:"services",l:"Services provided"},{k:"reqs",l:"Requirements owned or shared"},{k:"srm",l:"Shared responsibility matrix location"}]},
  conns:{title:"System interconnections",cols:[
    {k:"system",l:"Connected system"},{k:"owner",l:"Owner"},{k:"type",l:"Connection type"},{k:"data",l:"Data exchanged"},{k:"agreement",l:"Agreement (ISA / MOU)"}]},
  revisions:{title:"SSP revision history",cols:[
    {k:"version",l:"Version"},{k:"date",l:"Date",type:"date"},{k:"author",l:"Author"},{k:"changes",l:"Description of changes"}]},
  systems:{title:"Information systems and CMMC UIDs",help:"DFARS 252.204-7025: offerors give the CMMC unique identifier (UID) for each system that will process, store, or transmit FCI or CUI. SPRS issues a UID when assessment results are entered for a system.",cols:[
    {k:"name",l:"System"},{k:"handles",l:"Handles",opts:["FCI only","FCI and CUI"]},{k:"status",l:"CMMC status",opts:CMMC_STATUS_OPTS},{k:"date",l:"Status date",type:"date"},{k:"uid",l:"CMMC UID"}]},
  contracts:{title:"Contracts",help:"List clause numbers as they appear in each contract. Older contracts cite pre-2026 numbers (7019, 7020, 52.204-21); newer ones cite 52.240-91 and 52.240-93. Both are accepted.",cols:[
    {k:"number",l:"Contract / subcontract no."},{k:"customer",l:"Agency or prime"},{k:"role",l:"Our role",opts:["Prime","Subcontractor"]},{k:"clauses",l:"Clauses",ph:"7012, 7021, 52.240-91, 52.240-93"},{k:"level",l:"CMMC level required",opts:CMMC_LEVELS()},{k:"systems",l:"Systems used",ph:"Names from the systems table"},{k:"cui",l:"CUI / CDI involved",opts:YN}]},
  subs:{title:"Our subcontractors",help:"DFARS 252.204-7012(m): flow 7012 down to subcontractors that handle covered defense information. 7021: before awarding, confirm each subcontractor has the CMMC status the flowed-down information requires.",cols:[
    {k:"name",l:"Subcontractor"},{k:"contract",l:"Under contract"},{k:"cui",l:"Receives CUI",opts:YN},{k:"flowdown",l:"7012 flowed down",opts:["Yes","No","N/A"]},{k:"cmmc",l:"CMMC status",opts:[...CMMC_STATUS_OPTS,"None / unknown"]},{k:"sprs",l:"Status verified",type:"date"}]}
};
function CMMC_LEVELS(){ return ["None","Level 1 (Self)","Level 2 (Self)","Level 2 (C3PAO)","Level 3 (DIBCAC)"]; }
const tbl = key => ((settings().tables||{})[key]||[]);

function tblRow(key,r){
  return `<tr>${SSP_TABLES[key].cols.map(c=>`<td>${c.opts
    ? `<select data-c="${c.k}" aria-label="${esc(c.l)}">${["",...c.opts].map(o=>`<option value="${esc(o)}" ${String(r[c.k]||"")===o?"selected":""}>${esc(o||"—")}</option>`).join("")}</select>`
    : `<input type="${c.type||"text"}" data-c="${c.k}" aria-label="${esc(c.l)}" value="${esc(r[c.k]||"")}" placeholder="${esc(c.ph||"")}">`}</td>`).join("")}<td style="width:34px"><button class="btn sm ghost wr" data-act="tbl-del" title="Remove row" aria-label="Remove row">✕</button></td></tr>`;
}
function tblHTML(key){
  const T=SSP_TABLES[key]; const rows=tbl(key).length?tbl(key):[{}];
  return `<div class="sect">${esc(T.title)}</div>${T.help?`<p class="muted small" style="margin:-4px 0 8px">${esc(T.help)}</p>`:""}
  <div class="tbl"><table class="dense" data-tbl="${key}"><thead><tr>${T.cols.map(c=>`<th>${esc(c.l)}</th>`).join("")}<th></th></tr></thead><tbody>${rows.map(r=>tblRow(key,r)).join("")}</tbody></table></div>
  <button class="btn sm wr" data-act="tbl-add" data-t="${key}" style="margin-top:6px">+ Add row</button>`;
}
function readTables(root){
  const out={};
  $$("table[data-tbl]",root).forEach(t=>{ out[t.dataset.tbl]=$$("tbody tr",t).map(tr=>{ const o={}; $$("[data-c]",tr).forEach(e=>o[e.dataset.c]=e.value.trim()); return o; }).filter(o=>Object.values(o).some(Boolean)); });
  return out;
}
const SSP_ORG_TABLES = ["contacts","cui","locations","cloud","esps","conns","revisions"];

/* ---------- Derived SSP content ---------- */
function sspNextReview(){ const o=settings(); return o.sspApproved ? addMonths(o.sspApproved, Number(o.reviewMonths)||12) : ""; }
/* Most recent completed review per system + scope, so accounts aren't counted twice. */
function reviewUserSummary(){
  const latest={};
  Object.values(S.reviews).filter(r=>r.status==="Completed"&&r.completedOn).forEach(r=>{ const k=(r.system||"")+"|"+(r.scope||""); if(!latest[k]||latest[k].completedOn<r.completedOn) latest[k]=r; });
  return Object.values(latest).sort((a,b)=>(a.system||"").localeCompare(b.system||"")).map(r=>{ const kept=(r.accounts||[]).filter(a=>a.decision!=="remove"); return {name:r.name||"",system:r.system||"",scope:r.scope||"",completed:r.completedOn,accounts:kept.length,priv:kept.filter(a=>a.privileged).length}; });
}
function supportingDocs(){
  return Object.values(S.policies).filter(p=>p.status!=="Retired").sort((a,b)=>(a.number||"").localeCompare(b.number||""))
    .map(p=>[`${p.number||""} ${p.title||""}`.trim(),p.version||"0.1",p.status||"Draft",p.approvedOn?fmtDate(p.approvedOn):"—",p.nextReview?fmtDate(p.nextReview):"—"]);
}

/* ---------- SSP model: a list of blocks both renderers understand ---------- */
function sspModel(){
  const o=settings(), sc=computeScore(), ot=objTotals(), B=[];
  const h1=x=>B.push({t:"h1",x}), h2=x=>B.push({t:"h2",x}), lbl=x=>B.push({t:"label",x}), paras=x=>B.push({t:"paras",x});
  const table=(w,head,rows,empty)=>B.push(rows.length?{t:"table",w,head,rows}:{t:"p",x:empty||"None recorded.",o:{italic:true,color:"595959"}});
  const T=(key,w,empty)=>{ const cols=SSP_TABLES[key].cols; table(w,cols.map(c=>c.l),tbl(key).map(r=>cols.map(c=>r[c.k]||"")),empty); };
  const contracts=tbl("contracts").filter(c=>/7012/.test(c.clauses||""));

  B.push({t:"title",x:"System Security Plan"});
  B.push({t:"p",x:`${o.org||"[Organization]"} — ${o.system||"[System name]"}`,o:{size:26,after:60}});
  B.push({t:"p",x:`NIST SP 800-171 Rev 2 · CMMC Level 2 · Version ${o.sspVersion||"[x.x]"} · Generated ${fmtDate(today())}`,o:{size:20,color:"595959",after:120}});
  B.push({t:"notice",x:"Demonstration document for educational and practice purposes only. All organization and system details are fictional."});

  h1("1. System identification");
  B.push({t:"kv",rows:[["Organization",o.org||""],["Address",o.address||""],["System / enclave",o.system||""],["CAGE / UEI",[o.cage,o.uei].filter(Boolean).join(" / ")],
    ["Contracts with DFARS 252.204-7012",contracts.map(c=>`${c.number}${c.customer?` (${c.customer})`:""}`).join("\n")||"[None listed]"],["Target CMMC level",o.targetLevel||""],["CMMC UID(s)",tbl("systems").filter(s=>s.uid).map(s=>`${s.name}: ${s.uid} (${s.status||""})`).join("\n")||"[None recorded]"],
    ["SSP version",o.sspVersion||""],["Approved",o.sspApproved?fmtDate(o.sspApproved):""],["Next scheduled review",sspNextReview()?fmtDate(sspNextReview()):""],
    ["SPRS score (DoD Assessment Methodology)",`${sc.score} / 110`],["Requirements MET",`${sc.met} / 110`],["SP 800-171A objectives met",`${ot.met} / ${ot.total}`]]});

  h1("2. Key contacts and roles");
  T("contacts",[1500,1500,1400,1700,1160,2100],"[Add contacts on the Organization page.]");

  h1("3. System description and assessment boundary");
  paras(o.scope||"[Describe the system, its purpose, and the assessment boundary.]");
  lbl("CUI handled"); T("cui",[1900,1800,1800,1960,1900]);
  lbl("CUI data flow"); paras(o.dataflow||"[Describe how CUI enters, moves through, and leaves the system.]");
  lbl("Diagrams"); paras(o.diagrams||"[Reference the network and data flow diagrams by name, version, and date.]");

  h1("4. Environment of operation");
  paras(o.env||"[Describe the environment: networks, segmentation, and remote access.]");
  lbl("Physical locations"); T("locations",[2200,3000,2760,1400]);
  lbl("Users (from the latest completed access reviews)");
  const us=reviewUserSummary();
  table([2700,2160,1500,1500,1500],["Review","System / scope","Completed","Accounts kept","Privileged"],us.map(u=>[u.name,[u.system,u.scope].filter(Boolean).join(" · "),fmtDate(u.completed),String(u.accounts),String(u.priv)]),"No completed access reviews yet.");
  if(us.length) B.push({t:"p",x:`Total across these reviews: ${us.reduce((a,u)=>a+u.accounts,0)} accounts, ${us.reduce((a,u)=>a+u.priv,0)} privileged. Accounts that appear in more than one system are counted once per system.`,o:{size:18,color:"595959"}});

  h1("5. Asset inventory summary");
  const assets=Object.values(S.assets).filter(a=>(a.status||"Active")!=="Retired"); const cnt=k=>assets.filter(a=>(a.category||"")===k).length;
  table([4680,1560,3120],["CMMC asset category","Active assets","Treatment"],ASSET_CATS.filter(c=>c.k).map(c=>[c.label,String(cnt(c.k)),c.k==="oos"?"Not in assessment scope":"In assessment scope"]).concat(cnt("")?[["Not yet categorized",String(cnt("")),"Review required"]]:[]));
  const inScope=assets.filter(a=>a.category&&a.category!=="oos").sort((a,b)=>(a.category+a.name).localeCompare(b.category+b.name));
  if(inScope.length){ lbl("In-scope assets"); B.push({t:"table",small:true,w:[2300,1600,1900,1700,1860],head:["Asset","Type","Category","Location","OS / version"],rows:inScope.map(a=>[a.name||"",a.type||"",CAT_BY_K[a.category]?.label||"",a.location||"",a.os||""])}); }

  h1("6. Cloud services, external service providers, and interconnections");
  lbl("Cloud services"); T("cloud",[1900,1600,2160,2100,1600]);
  lbl("External service providers"); T("esps",[2000,2600,2400,2360]);
  lbl("System interconnections"); T("conns",[1900,1500,1700,2400,1860]);
  if(o.connections){ lbl("Other notes"); paras(o.connections); }

  h1("7. Security requirement implementation");
  Object.entries(FAMILIES).forEach(([fk,f])=>{
    h2(`${f.n} ${f.name} (${fk})`);
    CONTROLS.filter(c=>c.fam===fk).forEach(c=>{
      const r=rec("controls",c.id), os=objSummary(c.id);
      B.push({t:"h3",x:`${c.id} ${c.title} (${c.cmmc})`});
      B.push({t:"p",x:c.text,o:{italic:true,size:20,after:100}});
      B.push({t:"table",w:[2340,2340,2340,2340],head:["Status","Responsibility","Owner","800-171A objectives met"],rows:[[STATUS_BY_K[ctrlStatus(c.id)].label+(r.partialCredit?" (partial credit)":""),r.responsibility||"Organization",r.owner||"",`${os.met+os.na} / ${os.total}${os.notMet?` (${os.notMet} not met)`:""}`]]});
      lbl("Implementation"); paras(r.impl||"[Not documented]");
      if(r.implementer) B.push({t:"kvline",k:"Implemented by: ",v:r.implementer});
      if(r.odp) B.push({t:"kvline",k:"Organization-defined parameters: ",v:r.odp});
      const nm=(NIST_171A[c.id]?.o||[]).filter(([k])=>(r.obj||{})[k||"_"]?.st==="not_met");
      if(nm.length){ lbl("Objectives not met"); B.push({t:"table",small:true,w:[1500,1100,3600,3160],head:["Objective","Step","Determine if","Note"],rows:nm.map(([k,t])=>[objLabel(c.id,k),OBJ_STEP_BY_K[objStep(c.id,k,t)].label,capFirst(t),(r.obj||{})[k||"_"]?.n||""])}); }
      if((r.evidence||[]).length){ lbl("Evidence"); B.push({t:"table",small:true,w:[3400,4460,1500],head:["Evidence","Location","Collected"],rows:r.evidence.map(e=>[e.name||"",e.loc||"",e.date||""])}); }
    });
  });

  h1("8. Plan of action summary");
  const pl=Object.values(S.poam).filter(p=>p.status!=="Closed").sort((a,b)=>(a.num||0)-(b.num||0));
  B.push({t:"table",small:true,w:[500,900,700,2560,2700,1100,900],head:["#","Req.","Points","Weakness","Remediation plan","Scheduled completion","Status"],
    rows:pl.map(p=>{const c=CONTROL_BY_ID[p.ctrl]; return [String(p.num||""),p.ctrl||"",c?String(c.pts):"",p.weakness||"",p.plan||"",p.due?fmtDate(p.due):"",p.status||""];}),empty:"No open POA&M items."});
  if(pl.length) B.push({t:"p",x:`Points are the SPRS deduction for each requirement not yet met. Open items account for ${110-sc.score} points; the current score is ${sc.score} of 110.`,o:{size:18,color:"595959"}});

  h1("9. Supporting documents");
  table([3900,900,1300,1600,1660],["Document","Version","Status","Approved","Next review"],supportingDocs(),"No policies recorded yet.");
  B.push({t:"p",x:`Also maintained in this workspace: asset inventory (${assets.length} active assets), POA&M (${pl.length} open items), access review records (${Object.keys(S.reviews).length}), and the cyber incident log (${Object.keys(S.incidents||{}).length} incidents).`,o:{size:18,color:"595959"}});

  h1("10. Approval and revision history");
  B.push({t:"p",x:"By signing below, the senior official confirms this SSP accurately describes the system and accepts the risk documented in the plan of action.",o:{after:120}});
  B.push({t:"table",w:[3800,3400,2160],head:["Name / title","Signature","Date"],rows:[[o.approver||"",""," "],["",""," "]]});
  lbl("Revision history"); T("revisions",[1100,1500,2200,4560]);
  B.push({t:"kvline",k:"Next scheduled review: ",v:sspNextReview()?fmtDate(sspNextReview()):"[Set the approval date on the Organization page]"});
  return B;
}

/* ---------- Word renderer ---------- */
async function buildSSPDoc(){
  const D=await loadDocx(); const {Document,HeadingLevel}=D; const K=docxKit(D); const o=settings(); const ch=[];
  sspModel().forEach(b=>{
    if(b.t==="title") ch.push(new D.Paragraph({heading:HeadingLevel.TITLE,children:[new D.TextRun({text:b.x,font:"Arial"})]}));
    else if(b.t==="notice") ch.push(K.P(b.x,{size:20,bold:true,color:"9C5700",after:240}));
    else if(b.t==="h1") ch.push(K.H(b.x,HeadingLevel.HEADING_1));
    else if(b.t==="h2") ch.push(K.H(b.x,HeadingLevel.HEADING_2));
    else if(b.t==="h3") ch.push(K.H(b.x,HeadingLevel.HEADING_3));
    else if(b.t==="label") ch.push(K.P(b.x,{bold:true,size:20,before:140,after:60,keepNext:true}));
    else if(b.t==="p") ch.push(K.P(b.x,b.o||{}));
    else if(b.t==="paras") ch.push(...K.paras(b.x,{size:20}));
    else if(b.t==="kvline") ch.push(K.P([K.run(b.k,{bold:true,size:20}),K.run(b.v,{size:20})]));
    else if(b.t==="kv") ch.push(K.kv(b.rows));
    else if(b.t==="table") ch.push(b.rows.length?K.table(b.w,b.rows,b.head,{size:b.small?16:18}):K.P(b.empty||"None recorded.",{italic:true,size:20}));
  });
  return new Document({creator:o.org||"GRC Workspace",title:`System Security Plan — ${o.system||""}`,styles:docStyles(),
    sections:[{properties:{page:{size:{width:12240,height:15840},margin:{top:1440,right:1440,bottom:1440,left:1440}}},...headerFooter(D,`DEMO — educational/practice use only · Fictional data · ${o.org||""} — System Security Plan`),children:ch}]});
}

/* ---------- HTML renderer (same model) ---------- */
function sspHTML(){
  const o=settings(); const br=x=>esc(x).replace(/\n/g,"<br>");
  const body=sspModel().map(b=>{
    if(b.t==="title") return `<h1>${esc(b.x)}</h1>`;
    if(b.t==="notice") return `<p class="notice"><b>DEMO</b> — ${esc(b.x)}</p>`;
    if(b.t==="h1") return `<h2>${esc(b.x)}</h2>`;
    if(b.t==="h2") return `<h3>${esc(b.x)}</h3>`;
    if(b.t==="h3") return `<h4>${esc(b.x)}</h4>`;
    if(b.t==="label") return `<p class="lbl">${esc(b.x)}</p>`;
    if(b.t==="p") return `<p style="${b.o?.italic?"font-style:italic;":""}${b.o?.color?`color:#${b.o.color};`:""}${b.o?.size&&b.o.size<20?"font-size:11px;":""}">${br(b.x)}</p>`;
    if(b.t==="paras") return `<p>${br(b.x)}</p>`;
    if(b.t==="kvline") return `<p><b>${esc(b.k)}</b>${esc(b.v)}</p>`;
    if(b.t==="kv") return `<table class="kv">${b.rows.map(([k,v])=>`<tr><th>${esc(k)}</th><td>${br(v)}</td></tr>`).join("")}</table>`;
    if(b.t==="table") return b.rows.length?`<table${b.small?' class="sm"':""}><tr>${b.head.map(h=>`<th>${esc(h)}</th>`).join("")}</tr>${b.rows.map(r=>`<tr>${r.map(c=>`<td>${br(c)}</td>`).join("")}</tr>`).join("")}</table>`:`<p><i>${esc(b.empty||"None recorded.")}</i></p>`;
    return "";
  }).join("\n");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>System Security Plan — ${esc(o.system||"")}</title><style>body{font-family:Arial,sans-serif;font-size:12px;margin:30px;color:#111;max-width:1000px}table{border-collapse:collapse;width:100%;margin:6px 0 14px}td,th{border:1px solid #bbb;padding:5px 7px;vertical-align:top;text-align:left}th{background:#e6eef8}table.kv th{width:30%}table.sm{font-size:11px}h1{font-size:24px;color:#1f3864;margin-bottom:4px}h2{font-size:16px;margin-top:28px;background:#1c5cab;color:#fff;padding:6px 10px}h3{font-size:14px;color:#1f3864;margin-top:22px}h4{font-size:12.5px;margin:18px 0 4px}.lbl{font-weight:bold;margin:12px 0 4px}.notice{background:#fde9b0;color:#3d2e00;padding:8px 12px;border-radius:6px}@media print{h2{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body>${body}</body></html>`;
}

/* ---------- Dashboard reminders ---------- */
function sspUpcoming(){ const n=sspNextReview(); return n&&daysUntil(n)<=30 ? [{d:n,t:"SSP annual review due",h:"#org-settings"}] : []; }

/* ---------- Events for editable tables ---------- */
document.addEventListener("click", e=>{
  const a=e.target.closest("[data-act]"); if(!a) return;
  if(a.dataset.act==="tbl-add"){ const t=$(`table[data-tbl="${a.dataset.t}"]`); if(t){ t.tBodies[0].insertAdjacentHTML("beforeend",tblRow(a.dataset.t,{})); const i=t.tBodies[0].lastElementChild.querySelector("input,select"); if(i) i.focus(); } }
  if(a.dataset.act==="tbl-del"){ const tr=a.closest("tr"), tb=tr.parentElement; tr.remove(); if(!tb.children.length) tb.insertAdjacentHTML("beforeend",tblRow(tb.closest("table").dataset.tbl,{})); }
});
