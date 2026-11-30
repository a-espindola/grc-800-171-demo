/* ===================== Cyber incident log — DFARS 252.204-7012 =====================
   Tracks the clause's incident duties beyond 800-171 itself:
   (c)  report to DoD via DIBNet within 72 hours of discovery
   (c)(3) DoD-approved medium assurance certificate for reporting
   (d)  submit malicious software to the DoD Cyber Crime Center (DC3)
   (e)  preserve images and monitoring / packet capture data for at least 90 days from the report
   (f)  provide DoD access to information and equipment for forensic analysis
   (g)  support a DoD damage assessment
   (m)  subcontractors report to DoD and give the prime the incident report number
   Demo only: no data leaves the browser, and nothing here submits a real report. */

const INC_TYPES = ["Phishing / account compromise","Malware","Unauthorized access","Lost or stolen device or media","Data spill / unauthorized disclosure","Denial of service","Insider misuse","Other"];
const INC_SEV = ["Low","Moderate","High","Critical"];
const INC_STATUS = ["Open","Contained","Reported","Closed"];
const INC_COLOR = {Open:"var(--crit)",Contained:"var(--warn)",Reported:"#2a78d6",Closed:"var(--good)"};
const INC_REPORTABLE = [["assess","Under assessment"],["yes","Yes — affects CDI, a covered system, or operationally critical support"],["no","No — no covered system or CDI affected"]];
const INC_DOD = ["Not requested","Requested","Provided"];
const INC_MALWARE = [["unknown","Unknown"],["yes","Yes — malicious software found"],["no","No"]];
const HOUR = 3600000;

const ymdLocal = d => { const p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; };
const localDT = ms => { const d=new Date(ms), p=n=>String(n).padStart(2,"0"); return `${ymdLocal(d)}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const fmtDT = v => { if(!v) return "—"; const d=new Date(v); return isNaN(d)?v:d.toLocaleString(undefined,{year:"numeric",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}); };
const fmtHrs = h => { h=Math.abs(h); const H=Math.floor(h), M=Math.round((h-H)*60); return H>=48 ? `${Math.floor(H/24)}d ${H%24}h` : `${H}h ${String(M).padStart(2,"0")}m`; };
const incNum = r => `IR-${String(r.num||0).padStart(3,"0")}`;
const incOpen = r => (r.status||"Open")!=="Closed";
const incNeedsReport = r => r.reportable!=="no" && !r.reported && r.discovered;
function nextIncNum(){ return Math.max(0,...Object.values(S.incidents).map(r=>r.num||0))+1; }

function incDeadline(r){ if(!r.discovered) return null; const t=new Date(r.discovered).getTime(); return isNaN(t)?null:new Date(t+72*HOUR); }
/* 72-hour clock. It runs from discovery, not from confirmation, so "Under assessment" incidents count down too. */
function incClock(r){
  const dl=incDeadline(r);
  if(r.reportable==="no") return {k:"na",label:"Not reportable",color:"var(--na)"};
  if(!dl) return {k:"unset",label:"Set discovery time",color:"var(--na)"};
  if(r.reported){
    const h=(new Date(r.reported)-new Date(r.discovered))/HOUR;
    return h<=72 ? {k:"ontime",label:`Reported in ${fmtHrs(h)}`,color:"var(--good)"} : {k:"late",label:`Reported ${fmtHrs(h-72)} late`,color:"var(--crit)"};
  }
  const left=(dl-Date.now())/HOUR;
  if(left<0) return {k:"overdue",label:`Overdue by ${fmtHrs(left)}`,color:"var(--crit)"};
  return {k:"due",label:`${fmtHrs(left)} left`,color:left<12?"var(--crit)":"var(--warn)"};
}
/* (e) preservation: at least 90 days from submission of the report. */
function incPreserveUntil(r){ return r.reported ? addDays(String(r.reported).slice(0,10),90) : null; }
function incPreservation(r){
  if(r.reportable==="no") return {label:"—",color:"var(--na)"};
  const u=incPreserveUntil(r); if(!u) return {label:"Starts at report",color:"var(--na)"};
  if(!r.preserved) return {label:"Not confirmed",color:"var(--crit)"};
  const d=daysUntil(u); return d>=0 ? {label:`Hold until ${fmtDate(u)} (${d}d)`,color:"var(--warn)"} : {label:`Hold ended ${fmtDate(u)}`,color:"var(--good)"};
}

function incChecklist(r){
  if(r.reportable==="no") return `<div class="muted small">Marked not reportable under DFARS 252.204-7012. Record the reason in the response notes so the decision can be shown to an assessor.</div>`;
  const c=incClock(r), u=incPreserveUntil(r);
  const row=(ok,para,t,d)=>`<div class="list-item"><span>${ok===true?"✔":ok===false?"✘":"○"} <b>${para}</b> ${esc(t)}${d?`<div class="muted small">${d}</div>`:""}</span></div>`;
  const dodSt=v=>v==="Provided"?true:v==="Requested"?false:null;
  return [
    row(c.k==="ontime"?true:(c.k==="late"||c.k==="overdue")?false:null,"(c)","Report to DoD at dibnet.dod.mil within 72 hours of discovery",`${esc(c.label)}${r.dibnet?` · report no. ${esc(r.dibnet)}`:""}`),
    row(r.certUsed?true:r.reported?false:null,"(c)(3)","Report submitted with a DoD-approved medium assurance certificate",""),
    row(r.malware==="no"?true:r.malware==="yes"?!!r.dc3:null,"(d)","Malicious software submitted to the DoD Cyber Crime Center (DC3)",r.malware==="no"?"No malicious software found.":r.malware==="yes"?(r.dc3?`Submitted ${fmtDate(r.dc3)}`:"Not yet submitted"):"Malware status unknown"),
    row(r.preserved?true:r.reported?false:null,"(e)","Images and monitoring / packet capture data preserved for at least 90 days from the report",u?`Hold until ${fmtDate(u)}`:"The 90 days start when the report is submitted."),
    row(dodSt(r.dodAccess),"(f)","DoD access to information or equipment for forensic analysis",esc(r.dodAccess||"Not requested")),
    row(dodSt(r.damage),"(g)","DoD damage assessment support",esc(r.damage||"Not requested")),
    ...(r.isSub?[row(r.primeNotified?true:r.reported?false:null,"(m)","Prime contractor given the DIBNet incident report number",r.primeNotified?`Notified ${fmtDate(r.primeNotified)}`:"")]:[])
  ].join("");
}

function incSpec(){ return [
  {sect:"Incident"},
  {k:"title",label:"Incident",ph:"e.g., Compromised engineering account after phishing email",full:true},
  {k:"type",label:"Type",type:"select",options:INC_TYPES},{k:"severity",label:"Severity",type:"select",options:INC_SEV},
  {k:"discovered",label:"Discovered (starts the 72-hour clock)",type:"datetime-local"},{k:"status",label:"Status",type:"select",options:INC_STATUS},
  {k:"detectedBy",label:"How it was detected",ph:"e.g., Sentinel alert, user report"},{k:"handler",label:"Incident handler"},
  {k:"systems",label:"Affected systems and data",type:"textarea",rows:2,ph:"Hosts, accounts, and whether CUI / covered defense information was involved"},
  {k:"ctrls",label:"Related requirements",type:"tags",ph:"3.6.1, 3.6.2 …"},
  {sect:"DFARS 252.204-7012 reporting"},
  {k:"reportable",label:"Reportable to DoD?",type:"select",options:INC_REPORTABLE,full:true,help:"The 72 hours run from discovery, not confirmation. Treat an incident under assessment as reportable until you rule it out."},
  {k:"contract",label:"Affected contract(s)",ph:"Contract or subcontract number"},{k:"reporter",label:"Reported by"},
  {k:"reported",label:"Reported to DoD (DIBNet)",type:"datetime-local"},{k:"dibnet",label:"DIBNet incident report number"},
  {k:"certUsed",label:"Submitted with a DoD-approved medium assurance certificate",type:"checkbox",full:true},
  {k:"isSub",label:"We are a subcontractor on the affected contract (the prime must get the report number)",type:"checkbox",full:true},
  {k:"primeNotified",label:"Prime contractor notified",type:"date"},
  {sect:"Malware, evidence, and DoD requests"},
  {k:"malware",label:"Malicious software found?",type:"select",options:INC_MALWARE},{k:"dc3",label:"Submitted to DC3",type:"date"},
  {k:"preserved",label:"Images of affected systems and monitoring / packet capture data preserved",type:"checkbox",full:true},
  {k:"preserveLoc",label:"Where preserved images are kept (reference only)",full:true,ph:"Evidence locker or case reference — never store the images in this tool"},
  {k:"dodAccess",label:"DoD forensic access",type:"select",options:INC_DOD},{k:"damage",label:"DoD damage assessment",type:"select",options:INC_DOD},
  {sect:"Response"},
  {k:"actions",label:"Containment, eradication, and recovery",type:"textarea",rows:3},
  {k:"rootCause",label:"Root cause",type:"textarea",rows:2},
  {k:"lessons",label:"Lessons learned and follow-up",type:"textarea",rows:2,ph:"Link any POA&M items or policy changes"},
  {k:"closed",label:"Date closed",type:"date"}
]; }

const UII = {st:"open"};
function vIncidents(){
  const all=Object.entries(S.incidents).sort((a,b)=>(b[1].num||0)-(a[1].num||0));
  const list=all.filter(([k,r])=>UII.st==="open"?incOpen(r):UII.st==="all"?true:(r.status||"Open")===UII.st);
  const open=all.filter(([k,r])=>incOpen(r)), due=all.filter(([k,r])=>incNeedsReport(r)), late=all.filter(([k,r])=>["late","overdue"].includes(incClock(r).k));
  const holds=all.filter(([k,r])=>r.preserved&&incPreserveUntil(r)&&daysUntil(incPreserveUntil(r))>=0);
  return head("Cyber incident log","DFARS 252.204-7012: 72-hour DoD reporting, malware submission, 90-day preservation, and DoD requests.",
    `<button class="btn" data-act="inc-export">Export CSV</button><button class="btn pri wr" data-act="inc-new">+ Log incident</button>`)+
  `<div class="banner info"><span>Report cyber incidents that affect a covered contractor information system or covered defense information to DoD at <b>dibnet.dod.mil</b> within <b>72 hours of discovery</b>. This demo tracks the deadlines and evidence only; it does not submit reports.</span></div>
  <div class="grid g4" style="margin-bottom:14px">
    <div class="card tile"><div class="lbl">Open incidents</div><div class="val">${open.length}</div></div>
    <div class="card tile"><div class="lbl">DoD reports due</div><div class="val" style="${due.length?"color:var(--crit)":""}">${due.length}</div><div class="meta">Reportable or under assessment, not yet reported</div></div>
    <div class="card tile"><div class="lbl">Reported late / overdue</div><div class="val" style="${late.length?"color:var(--crit)":""}">${late.length}</div></div>
    <div class="card tile"><div class="lbl">Preservation holds active</div><div class="val">${holds.length}</div><div class="meta">90 days from each report</div></div>
  </div>
  <div class="filters"><select data-filteri="st">${[["open","Open (not closed)"],["all","All"],...INC_STATUS.map(s=>[s,s])].map(([v,l])=>`<option value="${v}" ${UII.st===v?"selected":""}>${l}</option>`).join("")}</select><span class="muted small">${list.length} shown</span></div>
  <div class="tbl"><table><thead><tr><th>#</th><th style="width:30%">Incident</th><th>Discovered</th><th>72-hour clock</th><th>DIBNet no.</th><th>Preservation</th><th>Status</th></tr></thead><tbody>
  ${list.map(([k,r])=>{const c=incClock(r), p=incPreservation(r); return `<tr class="click" data-act="inc-open" data-id="${k}"><td class="mono" style="white-space:nowrap">${incNum(r)}</td><td>${esc(r.title||"")}<div class="muted small">${esc(r.type||"")} · ${esc(r.severity||"")}</div></td><td class="small">${fmtDT(r.discovered)}</td><td>${pillC(c.label,c.color)}</td><td class="mono small">${esc(r.dibnet||"")}</td><td>${pillC(p.label,p.color)}</td><td>${pillC(r.status||"Open",INC_COLOR[r.status||"Open"])}</td></tr>`;}).join("")||`<tr><td colspan="7" class="empty">No incidents${UII.st==="open"?" open":""}.</td></tr>`}
  </tbody></table></div>`;
}

function openIncident(id){
  const r = id ? rec("incidents",id) : {status:"Open",type:INC_TYPES[0],severity:"Moderate",reportable:"assess",malware:"unknown",dodAccess:"Not requested",damage:"Not requested",discovered:localDT(Date.now()),ctrls:["3.6.1","3.6.2"]};
  openDrawer({title:id?incNum(r):"Log cyber incident", sub:esc(r.title||""), wide:true,
    body:`${id?`<div class="sect" style="margin-top:0">DFARS 252.204-7012 checklist</div>${incChecklist(r)}`:""}
    <div id="incform">${formHTML(incSpec(),r)}</div>
    <div class="sect">History</div><div class="hist">${(r.history||[]).map(h=>`<div>${fmtDate(h.at.slice(0,10))} — ${esc(h.msg)} ${h.by?"· "+who(h.by):""}</div>`).join("")||'<span class="muted">—</span>'}</div>`,
    foot:`${id?`<button class="btn danger wr" data-act="inc-del" data-id="${id}" style="margin-right:auto">Delete</button>`:""}<button class="btn" data-act="close-drawer">Close</button><button class="btn pri wr" data-act="inc-save" data-id="${id||""}">Save</button>`});
}

/* Deadlines for the dashboard's upcoming list (dates as YYYY-MM-DD to sort with the others). */
function incidentUpcoming(){
  const out=[];
  Object.values(S.incidents).forEach(r=>{
    if(incOpen(r)&&incNeedsReport(r)){ const dl=incDeadline(r); if(dl) out.push({d:ymdLocal(dl),t:`${incNum(r)} DoD report due ${fmtDT(dl)} (72 hours) — ${r.title||""}`,h:"#incidents"}); }
    const u=incPreserveUntil(r); if(r.preserved&&u&&daysUntil(u)>=0&&daysUntil(u)<=30) out.push({d:u,t:`${incNum(r)} preservation hold ends — confirm DoD doesn't need it longer`,h:"#incidents"});
  });
  return out;
}
const incidentsDueCount = () => Object.values(S.incidents).filter(r=>incOpen(r)&&incNeedsReport(r)).length;

const exportIncidents=()=>offerFile(`cyber_incident_log_${today()}.csv`, toCSV([["#","Incident","Type","Severity","Status","Discovered","72-hour deadline","Reportable","Reported to DoD","DIBNet report no.","72-hour result","Medium assurance cert","Subcontractor","Prime notified","Malware","Submitted to DC3","Preserved","Preserve until","Preservation reference","DoD forensic access","DoD damage assessment","Affected systems","Related requirements","Actions","Root cause","Lessons learned","Closed"],
  ...Object.values(S.incidents).sort((a,b)=>(a.num||0)-(b.num||0)).map(r=>{const dl=incDeadline(r); return [incNum(r),r.title,r.type,r.severity,r.status,r.discovered,dl?localDT(dl.getTime()):"",(INC_REPORTABLE.find(x=>x[0]===r.reportable)||[])[1],r.reported,r.dibnet,incClock(r).label,r.certUsed?"Yes":"",r.isSub?"Yes":"",r.primeNotified,(INC_MALWARE.find(x=>x[0]===r.malware)||[])[1],r.dc3,r.preserved?"Yes":"",incPreserveUntil(r)||"",r.preserveLoc,r.dodAccess,r.damage,r.systems,r.ctrls||[],r.actions,r.rootCause,r.lessons,r.closed];})]));

/* Keep the countdown current while the log is on screen. */
setInterval(()=>{ if(typeof VIEW!=="undefined" && VIEW==="incidents" && !$("#drawer").classList.contains("on")) scheduleRender(); }, 60000);

document.addEventListener("change", e=>{ const k=e.target.dataset?.filteri; if(!k) return; UII[k]=e.target.value; render(); });
document.addEventListener("click", async e=>{
  const a=e.target.closest("[data-act]"); if(!a) return; const act=a.dataset.act, id=a.dataset.id;
  switch(act){
    case "inc-new": return openIncident(null);
    case "inc-open": return openIncident(id);
    case "inc-save": {
      const f=readForm($("#incform"));
      if(!f.title){ toast("Describe the incident"); return; }
      if(!f.discovered){ toast("Enter when the incident was discovered"); return; }
      if(f.reported && new Date(f.reported)<new Date(f.discovered)){ toast("The report time can't be before discovery"); return; }
      if(f.status==="Closed"&&!f.closed) f.closed=today();
      if(f.reported&&!f.dibnet) toast("Add the DIBNet incident report number when you have it");
      const prev=id?rec("incidents",id):{}; const k=id||uid();
      const msg=!id?"logged":(prev.status!==f.status?`status → ${f.status}`:(!prev.reported&&f.reported?"reported to DoD":"updated"));
      if(await save("incidents",k,{...prev,...f,num:prev.num||nextIncNum()},msg)){ drawerDirty=false; toast("Incident saved"); openIncident(k); }
      return; }
    case "inc-del": if(await confirmBox("Delete incident?","Incident records are often needed as audit evidence. Close it instead unless it was logged by mistake.","Delete",true)){ await del("incidents",id); closeDrawer(true);} return;
    case "inc-export": return exportIncidents();
  }
});

/* Demo incidents for the fictional company (called from loadDemoData). */
function seedDemoIncidents(){
  const now=Date.now(), D=24*HOUR;
  const d1=now-40*D, d2=now-18*D, d3=now-30*HOUR;
  S.incidents["demo-inc-1"]={num:1,title:"Engineering account compromised through a phishing email",type:"Phishing / account compromise",severity:"High",status:"Closed",
    discovered:localDT(d1),detectedBy:"Microsoft Sentinel impossible-travel alert",handler:"Security Analyst",
    systems:"One engineer's Entra ID account; SharePoint GCC High engineering library holding CTI was accessed from an unfamiliar IP.",ctrls:["3.6.1","3.6.2","3.2.1","3.5.3"],
    reportable:"yes",contract:"Subcontract NW-DEMO-0042 (fictional)",reporter:"Information Security Analyst",reported:localDT(d1+38*HOUR),dibnet:"ICF-DEMO-00412",certUsed:true,
    isSub:true,primeNotified:ymdLocal(new Date(d1+40*HOUR)),malware:"no",preserved:true,preserveLoc:"IR case folder IR-001 in the forensic evidence locker (fictional)",
    dodAccess:"Not requested",damage:"Not requested",
    actions:"Revoked sessions, reset credentials, and re-registered the user's FIDO2 key. Blocked the sender domain and purged the message from all mailboxes.",
    rootCause:"The user approved a sign-in on a legacy authentication method that had been left enabled for one service account group.",
    lessons:"Legacy authentication disabled tenant-wide. Phishing simulation added for the engineering group. POA&M not required.",
    closed:ymdLocal(new Date(d1+15*D)),history:[{at:new Date(d1+15*D).toISOString(),by:null,msg:"status → Closed"},{at:new Date(d1+38*HOUR).toISOString(),by:null,msg:"reported to DoD"},{at:new Date(d1).toISOString(),by:null,msg:"logged"}]};
  S.incidents["demo-inc-2"]={num:2,title:"Malware on a visitor laptop on the guest Wi-Fi",type:"Malware",severity:"Low",status:"Closed",
    discovered:localDT(d2),detectedBy:"FortiGate IPS alert on the guest VLAN",handler:"Systems Administrator",
    systems:"Visitor-owned laptop on the isolated guest network. No enclave systems, accounts, or CUI involved.",ctrls:["3.13.1","3.13.5"],
    reportable:"no",malware:"yes",dodAccess:"Not requested",damage:"Not requested",
    actions:"Blocked the device on the guest network and notified the visitor's company.",
    rootCause:"Infected personal device. The guest VLAN has no route to the enclave, confirmed from firewall logs.",
    lessons:"Not reportable: the guest network is an out-of-scope asset and no covered defense information was affected.",
    closed:ymdLocal(new Date(d2+D)),history:[{at:new Date(d2+D).toISOString(),by:null,msg:"status → Closed"},{at:new Date(d2).toISOString(),by:null,msg:"logged"}]};
  S.incidents["demo-inc-3"]={num:3,title:"Unusual sign-ins to the file server service account",type:"Unauthorized access",severity:"Moderate",status:"Open",
    discovered:localDT(d3),detectedBy:"Microsoft Sentinel UEBA anomaly alert",handler:"Security Analyst",
    systems:"FS01 file server (CUI asset) service account. Under investigation whether any CUI was accessed.",ctrls:["3.6.1","3.6.2","3.3.1"],
    reportable:"assess",malware:"unknown",preserved:true,preserveLoc:"Memory and disk image of FS01 taken; case folder IR-003 (fictional)",dodAccess:"Not requested",damage:"Not requested",
    actions:"Service account password rotated and interactive sign-in denied. Disk and memory images captured before changes.",
    history:[{at:new Date(d3).toISOString(),by:null,msg:"logged"}]};
}
