/* ===================== Reports: executive summary + full report, Word + printable (PDF) =====================
   Each report builds a list of blocks (the same block model the SSP uses). Two renderers turn any model into
   a Word document or a print-ready page, so every report's Word and PDF versions always match.
   Table widths ("w") are proportions; renderers scale them to the page width. */

const PAGE_W = {portrait:9360, landscape:12960}; // text width in DXA (letter, 1" margins)

/* ---------- Shared helpers ---------- */
function rptBase(){ const o=settings(); return (o.system||o.org||"grc").replace(/[^\w-]+/g,"_").slice(0,40); }
function rptHead(B, title, level){
  const o=settings();
  B.push({t:"title",x:title});
  B.push({t:"p",x:`${o.org||"[Organization]"} — ${o.system||"[System name]"}`,o:{size:26,after:60}});
  B.push({t:"p",x:`${level==="summary"?"Executive summary":"Full report"} · NIST SP 800-171 Rev 2 / CMMC Level 2 · Generated ${fmtDate(today())}`,o:{size:20,color:"595959",after:120}});
  B.push({t:"notice",x:"Demonstration document for educational and practice purposes only. All organization and system details are fictional."});
  if(assessorView()) B.push({t:"p",x:"Scores in this report use the assessor view: requirements marked met with an objective Not met are counted as NOT MET.",o:{bold:true,size:20,color:"9C3D00",after:160}});
}
const rptTable = (B,w,head,rows,empty,small) => B.push(rows.length?{t:"table",w,head,rows,small}:{t:"p",x:empty||"None recorded.",o:{italic:true,color:"595959"}});
const pct = (n,d) => d ? Math.round(n/d*100)+"%" : "—";
function famRollup(){
  return Object.entries(FAMILIES).map(([fk,f])=>{
    const cs=CONTROLS.filter(c=>c.fam===fk); let met=0, ded=0, risk=0, pend=0;
    cs.forEach(c=>{ const x=ctrlDeduction(c); if(isMet(ctrlStatus(c.id))) met++; ded+=x.d; if(x.kind==="risk") risk+=x.risk; if(x.kind==="pending") pend++; });
    return {fk, name:`${f.n} ${f.name}`, total:cs.length, met, ded, risk, pend};
  });
}
function topDeductions(n){ return computeScore().unmet.filter(u=>u.d>0).sort((a,b)=>b.d-a.d||a.c.id.localeCompare(b.c.id)).slice(0,n); }
const poamOpen = p => !["Closed","Risk accepted"].includes(p.status);

/* ---------- Report definitions ---------- */
const REPORTS = [
  {k:"ssp", file:"SSP", title:"System Security Plan",
   desc:"Summary: system identification, score, readiness, implementation by family, and key gaps. Full: the complete SSP with contacts, CUI and data flow, environment, assets, providers, every requirement's implementation, POA&M, supporting documents, and approval.",
   summary(){ const B=[]; rptHead(B,"System Security Plan","summary"); const o=settings(), R=readiness(), sc=R.sc, ot=objTotals();
     B.push({t:"h1",x:"At a glance"});
     B.push({t:"kv",rows:[["System / enclave",o.system||""],["SSP version",o.sspVersion||""],["Approved",o.sspApproved?fmtDate(o.sspApproved):"[Not approved]"],["Next scheduled review",sspNextReview()?fmtDate(sspNextReview()):"—"],
       ["SPRS score",`${sc.score} / 110`],["Requirements MET",`${sc.met} / 110`],["800-171A objectives met",`${ot.met} / ${ot.total}`],["CMMC Level 2 readiness",R.verdict]]});
     B.push({t:"h1",x:"System description"}); B.push({t:"paras",x:o.scope||"[Describe the system, its purpose, and the assessment boundary.]"});
     B.push({t:"h1",x:"Implementation by family"});
     rptTable(B,[38,12,12,14,24],["Family","Requirements","MET","Deduction","Notes"],famRollup().map(f=>[f.name,String(f.total),String(f.met),f.ded?`−${f.ded}`:"0",[f.pend?`${f.pend} pending`:"",f.risk?`−${f.risk} at risk`:""].filter(Boolean).join(" · ")]));
     B.push({t:"h1",x:"Key gaps"});
     rptTable(B,[12,46,14,28],["Req.","Title","Deduction","POA&M"],topDeductions(10).map(u=>[u.c.id,u.c.title,`−${u.d}`,openPoamFor(u.c.id).map(p=>"#"+p.num).join(", ")||"None"]),"No deductions — all requirements met.");
     const pl=Object.values(S.poam).filter(poamOpen);
     B.push({t:"p",x:`${pl.length} open POA&M item(s). ${Object.values(S.policies).filter(p=>p.status!=="Retired").length} supporting policies on record. The full report contains the complete SSP.`,o:{size:18,color:"595959"}});
     return B; },
   full(){ return sspModel(); }},

  {k:"poam", file:"POAM", title:"Plan of Action & Milestones", landscape:true, csv:()=>exportPoam(),
   desc:"Summary: open items by status, overdue and non-eligible items, points at stake, and the conditional-status deadline. Full: every item with OMB-style fields (weakness, point of contact, resources, milestones, scheduled completion, source, status).",
   summary(){ const B=[]; rptHead(B,"Plan of Action & Milestones","summary"); const items=Object.values(S.poam), open=items.filter(poamOpen), dl=poamDeadline();
     const overdue=open.filter(p=>p.due&&daysUntil(p.due)<0), inel=open.filter(p=>CONTROL_BY_ID[p.ctrl]&&!CONTROL_BY_ID[p.ctrl].poamEligible);
     const pts=[...new Set(open.map(p=>p.ctrl))].reduce((n,id)=>{const c=CONTROL_BY_ID[id]; return n+(c&&!isMet(ctrlStatus(id))?ctrlDeduction(c).d:0);},0);
     B.push({t:"h1",x:"At a glance"});
     B.push({t:"kv",rows:[["Open items",String(open.length)],["Overdue",String(overdue.length)],["Not POA&M-eligible for Level 2",String(inel.length)],["Points tied to open items",pts?`−${pts}`:"0"],
       ["Closed / risk accepted",`${items.filter(p=>p.status==="Closed").length} / ${items.filter(p=>p.status==="Risk accepted").length}`],["Conditional status closeout deadline",dl?fmtDate(dl):"—"]]});
     B.push({t:"h1",x:"Open items"});
     rptTable(B,[6,10,8,40,14,12,10],["#","Req.","Points","Weakness","Owner","Due","Status"],open.sort((a,b)=>(a.due||"9")<(b.due||"9")?-1:1).map(p=>{const c=CONTROL_BY_ID[p.ctrl]; return [String(p.num||""),p.ctrl||"",c?String(c.pts):"",p.weakness||"",p.owner||"",(p.due?fmtDate(p.due):"")+(p.due&&daysUntil(p.due)<0?" (overdue)":""),p.status||""];}),"No open POA&M items.",true);
     if(inel.length){ B.push({t:"h1",x:"Items that block Level 2 status"}); B.push({t:"p",x:"These requirements are not POA&M-eligible and must be MET at assessment:"}); rptTable(B,[12,58,30],["Req.","Title","POA&M"],inel.map(p=>[p.ctrl,CONTROL_BY_ID[p.ctrl].title,"#"+p.num])); }
     return B; },
   full(){ const B=[]; rptHead(B,"Plan of Action & Milestones","full"); const o=settings(), sc=computeScore(), dl=poamDeadline();
     B.push({t:"kv",rows:[["Organization",o.org||""],["System / enclave",o.system||""],["CAGE / UEI",[o.cage,o.uei].filter(Boolean).join(" / ")],["Point of contact",o.isso||o.iso||""],["SPRS score",`${sc.score} / 110`],["Conditional status closeout deadline",dl?fmtDate(dl):"—"]]});
     const items=Object.values(S.poam).sort((a,b)=>(a.num||0)-(b.num||0));
     rptTable(B,[500,1700,2100,1150,1050,2300,1100,1100,1060,900],["#","Security requirement","Weakness / deficiency","Point of contact","Resources required","Remediation plan and milestones","Scheduled completion","Source","Status","L2 eligible"],
       items.map(p=>{const c=CONTROL_BY_ID[p.ctrl]; return [String(p.num||""),`${p.ctrl||""}${c?` ${c.title} (${c.cmmc})`:""}`,p.weakness||"",p.owner||"",p.resources||"",[p.plan,p.milestones].filter(Boolean).join("\n"),p.due||"",p.source||"",p.status+(p.closed?` (${p.closed})`:""),c?(c.poamEligible?"Yes":"No"):""];}),"No POA&M items recorded.",true);
     return B; }},

  {k:"sprs", file:"SPRS", title:"SPRS Score Summary",
   desc:"Summary: score, readiness checks, deductions by family, and the largest gaps. Full: every unmet requirement with its deduction and POA&M, plus requirements at risk (marked met with an objective not met).",
   summary(){ const B=[]; rptHead(B,"SPRS Score Summary","summary"); const R=readiness(), sc=R.sc; const risk=CONTROLS.reduce((n,c)=>{const x=ctrlDeduction(c); return n+(x.kind==="risk"?x.risk:0);},0);
     B.push({t:"h1",x:"Score"});
     B.push({t:"kv",rows:[["SPRS score (DoD Assessment Methodology)",`${sc.score} / 110`],["Requirements MET",`${sc.met} / 110`],["Additional points at risk",risk?`−${risk}`:"0"],["CMMC Level 2",R.verdict]]});
     B.push({t:"h1",x:"Readiness checks"});
     rptTable(B,[8,44,48],["","Check","Detail"],R.checks.map(c=>[c.ok?"✔":"✘",c.t,c.d]));
     B.push({t:"h1",x:"Deductions by family"});
     rptTable(B,[50,15,15,20],["Family","MET","Deduction","At risk"],famRollup().filter(f=>f.ded||f.risk).map(f=>[f.name,`${f.met}/${f.total}`,`−${f.ded}`,f.risk?`−${f.risk}`:""]),"No deductions.");
     B.push({t:"h1",x:"Largest deductions"});
     rptTable(B,[12,58,12,18],["Req.","Title","Deduction","POA&M eligible"],topDeductions(8).map(u=>[u.c.id,u.c.title,`−${u.d}`,u.c.poamEligible?"Yes":"No"]),"None.");
     return B; },
   full(){ const B=[]; rptHead(B,"SPRS Score Summary","full"); const R=readiness(), sc=R.sc;
     B.push({t:"kv",rows:[["SPRS score",`${sc.score} / 110`],["Requirements MET",`${sc.met} / 110`],["CMMC Level 2",R.verdict]]});
     B.push({t:"h1",x:"Readiness checks"}); rptTable(B,[8,44,48],["","Check","Detail"],R.checks.map(c=>[c.ok?"✔":"✘",c.t,c.d]));
     B.push({t:"h1",x:"Unmet requirements"});
     rptTable(B,[9,14,37,14,10,8,8],["Req.","Practice","Title","Status","Deduction","POA&M eligible","POA&M"],sc.unmet.map(u=>[u.c.id,u.c.cmmc,u.c.title,STATUS_BY_K[ctrlStatus(u.c.id)].label,u.d?`−${u.d}`:"—",u.c.poamEligible?"Yes":"No",openPoamFor(u.c.id).map(p=>"#"+p.num).join(", ")]),"All requirements MET.",true);
     const ar=CONTROLS.map(c=>({c,x:ctrlDeduction(c)})).filter(o=>o.x.kind==="risk");
     B.push({t:"h1",x:"At risk: marked met with objectives not met"});
     if(ar.length) B.push({t:"p",x:`These count as MET in the score above, but an assessor would score them NOT MET. Potential additional deduction: −${ar.reduce((n,o)=>n+o.x.risk,0)}.`});
     rptTable(B,[10,14,40,10,26],["Req.","Practice","Title","At risk","Objectives not met"],ar.map(o=>[o.c.id,o.c.cmmc,o.c.title,`−${o.x.risk}`,(NIST_171A[o.c.id]?.o||[]).filter(([k])=>(rec("controls",o.c.id).obj||{})[k||"_"]?.st==="not_met").map(([k])=>objLabel(o.c.id,k)).join(", ")]),"None.",true);
     return B; }},

  {k:"controls", file:"Controls", title:"Controls Register", landscape:true, csv:()=>exportControls(),
   desc:"Summary: status counts, implementation by family, ownership, and overdue reviews. Full: all 110 requirements with possible points, deduction, status, objectives, owner, and review dates.",
   summary(){ const B=[]; rptHead(B,"Controls Register","summary"); const sc=computeScore();
     const noOwner=CONTROLS.filter(c=>!rec("controls",c.id).owner).length, overdue=CONTROLS.filter(c=>{const n=rec("controls",c.id).nextReview; return n&&daysUntil(n)<0;});
     B.push({t:"h1",x:"Status"});
     rptTable(B,[60,20,20],["Status","Requirements","Share"],STATUSES.map(s=>[s.label,String(sc.counts[s.k]||0),pct(sc.counts[s.k]||0,110)]).filter(r=>r[1]!=="0"));
     B.push({t:"kv",rows:[["Requirements without an owner",String(noOwner)],["Reviews overdue",String(overdue.length)],["SPRS score",`${sc.score} / 110`]]});
     B.push({t:"h1",x:"By family"});
     rptTable(B,[46,14,14,13,13],["Family","Requirements","MET","Deduction","Pending"],famRollup().map(f=>[f.name,String(f.total),String(f.met),f.ded?`−${f.ded}`:"0",String(f.pend)]));
     if(overdue.length){ B.push({t:"h1",x:"Overdue reviews"}); rptTable(B,[12,50,20,18],["Req.","Title","Owner","Next review"],overdue.map(c=>{const r=rec("controls",c.id); return [c.id,c.title,r.owner||"",fmtDate(r.nextReview)];})); }
     return B; },
   full(){ const B=[]; rptHead(B,"Controls Register","full");
     Object.entries(FAMILIES).forEach(([fk,f])=>{ B.push({t:"h2",x:`${f.n} ${f.name} (${fk})`});
       rptTable(B,[7,11,26,6,11,12,8,10,9],["Req.","Practice","Title","Possible","Deduction","Status","Objectives","Owner","Next review"],
         CONTROLS.filter(c=>c.fam===fk).map(c=>{const r=rec("controls",c.id), x=ctrlDeduction(c,r), os=objSummary(c.id); return [c.id,c.cmmc,c.title,String(c.pts||"—"),x.label+(x.note?`\n${x.note}`:""),STATUS_BY_K[ctrlStatus(c.id)].label,`${os.met+os.na}/${os.total}`,r.owner||"",r.nextReview?fmtDate(r.nextReview):""];}),"",true); });
     return B; }},

  {k:"objectives", file:"Objectives", title:"Assessment Objectives Worksheet", csv:()=>exportObjectives(),
   desc:"Summary: objectives met by step (Identify / Enforce / Review) and by family, and requirements identified but not enforced. Full: all 320 NIST SP 800-171A objectives with step, status, and notes.",
   summary(){ const B=[]; rptHead(B,"Assessment Objectives Worksheet","summary"); const ot=objTotals();
     const st={}; OBJ_STEPS.forEach(s=>st[s.k]={total:0,met:0,notMet:0,open:0});
     CONTROLS.forEach(c=>{ const s=stepSummary(c.id); OBJ_STEPS.forEach(x=>["total","met","notMet","open"].forEach(f=>st[x.k][f]+=s[x.k][f])); });
     B.push({t:"h1",x:"At a glance"});
     B.push({t:"kv",rows:[["Objectives met (incl. N/A)",`${ot.met} / ${ot.total} (${pct(ot.met,ot.total)})`],["Not met",String(ot.notMet)],["Not yet assessed",String(ot.open)]]});
     B.push({t:"h1",x:"By step"});
     rptTable(B,[28,18,18,18,18],["Step","Objectives","Met","Not met","Not assessed"],OBJ_STEPS.map(s=>[`${s.label} — ${s.tip}`,String(st[s.k].total),String(st[s.k].met),String(st[s.k].notMet),String(st[s.k].open)]));
     B.push({t:"h1",x:"By family"});
     rptTable(B,[46,18,18,18],["Family","Met","Not met","Not assessed"],Object.entries(FAMILIES).map(([fk,f])=>{let m=0,n=0,o=0,t=0; CONTROLS.filter(c=>c.fam===fk).forEach(c=>{const s=objSummary(c.id); m+=s.met+s.na; n+=s.notMet; o+=s.open; t+=s.total;}); return [`${f.n} ${f.name}`,`${m}/${t}`,String(n),String(o)];}));
     const ne=CONTROLS.filter(c=>stepGap(c.id).notEnforced);
     B.push({t:"h1",x:"Identified but not enforced"});
     rptTable(B,[12,58,30],["Req.","Title","Enforce objectives not met"],ne.map(c=>{const r=rec("controls",c.id); return [c.id,c.title,(NIST_171A[c.id]?.o||[]).filter(([k,t])=>objStep(c.id,k,t)==="enforce"&&(r.obj||{})[k||"_"]?.st==="not_met").map(([k])=>objLabel(c.id,k)).join(", ")];}),"None — every requirement with its Identify objectives met is also enforced.");
     return B; },
   full(){ const B=[]; rptHead(B,"Assessment Objectives Worksheet","full");
     Object.entries(FAMILIES).forEach(([fk,f])=>{ B.push({t:"h2",x:`${f.n} ${f.name} (${fk})`});
       rptTable(B,[13,10,45,12,20],["Objective","Step","Determine if","Status","Note / evidence"],CONTROLS.filter(c=>c.fam===fk).flatMap(c=>{const r=rec("controls",c.id); return (NIST_171A[c.id]?.o||[]).map(([k,t])=>{const o=(r.obj||{})[k||"_"]||{}; return [objLabel(c.id,k),OBJ_STEP_BY_K[objStep(c.id,k,t)].label,capFirst(t),(OBJ_ST.find(x=>x[0]===(o.st||""))||[])[1],o.n||""];});}),"",true); });
     return B; }},

  {k:"risks", file:"Risk_register", title:"Risk Register", landscape:true, csv:()=>exportRisks(),
   desc:"Summary: risks by rating and status, and the highest-rated open risks. Full: every risk with likelihood, impact, treatment, plan, residual rating, owner, and review date.",
   summary(){ const B=[]; rptHead(B,"Risk Register","summary"); const all=Object.values(S.risks), open=all.filter(r=>r.status!=="Closed");
     B.push({t:"h1",x:"At a glance"});
     B.push({t:"kv",rows:[["Total risks",String(all.length)],["Open (not closed)",String(open.length)],...["Open","Treating","Accepted","Closed"].map(s=>[s,String(all.filter(r=>(r.status||"Open")===s).length)])]});
     B.push({t:"h1",x:"Open risks by rating"});
     rptTable(B,[50,25,25],["Rating","Inherent","Residual"],["Critical","High","Medium","Low"].map(l=>[l,String(open.filter(r=>riskBand(riskScore(r)).l===l).length),String(open.filter(r=>r.rl&&r.ri&&riskBand(Number(r.rl)*Number(r.ri)).l===l).length)]));
     B.push({t:"h1",x:"Highest-rated open risks"});
     rptTable(B,[36,14,12,14,24],["Risk","Owner","Score","Treatment","Status"],open.sort((a,b)=>riskScore(b)-riskScore(a)).slice(0,8).map(r=>[r.title||"",r.owner||"",`${riskScore(r)} (${riskBand(riskScore(r)).l})`,r.treatment||"",r.status||"Open"]),"No open risks.");
     return B; },
   full(){ const B=[]; rptHead(B,"Risk Register","full");
     rptTable(B,[14,20,9,9,9,10,17,8,8],["Risk","Description","Owner","L × I","Inherent","Treatment","Plan","Residual","Status"],
       Object.values(S.risks).sort((a,b)=>riskScore(b)-riskScore(a)).map(r=>[r.title||"",r.desc||"",r.owner||"",`${r.likelihood||"—"} × ${r.impact||"—"}`,`${riskScore(r)} (${riskBand(riskScore(r)).l})`,r.treatment||"",r.plan||"",r.rl&&r.ri?String(Number(r.rl)*Number(r.ri)):"",(r.status||"Open")+(r.review?`\nReview ${fmtDate(r.review)}`:"")]),"No risks recorded.",true);
     return B; }},

  {k:"incidents", file:"Incident_log", title:"Cyber Incident Log (DFARS 252.204-7012)", landscape:true, csv:()=>exportIncidents(),
   desc:"Summary: incident counts, 72-hour reporting results, open incidents, and preservation holds. Full: every incident with discovery, 72-hour result, DIBNet report number, DC3 submission, preservation, and DoD requests.",
   summary(){ const B=[]; rptHead(B,"Cyber Incident Log","summary"); const all=Object.values(S.incidents||{}), rep=all.filter(r=>r.reportable!=="no");
     const k=x=>rep.filter(r=>incClock(r).k===x).length;
     B.push({t:"h1",x:"At a glance"});
     B.push({t:"kv",rows:[["Incidents logged",String(all.length)],["Open",String(all.filter(incOpen).length)],["Reportable",String(rep.length)],["Reported within 72 hours",String(k("ontime"))],["Reported late",String(k("late"))],["Report overdue / due now",`${k("overdue")} / ${k("due")}`],["Malware submitted to DC3",String(all.filter(r=>r.dc3).length)],["Preservation not confirmed",String(rep.filter(r=>r.reported&&!r.preserved).length)]]});
     B.push({t:"h1",x:"Open incidents"});
     rptTable(B,[10,40,14,18,18],["#","Incident","Severity","72-hour result","Status"],all.filter(incOpen).map(r=>[incNum(r),r.title||"",r.severity||"",incClock(r).label,r.status||"Open"]),"No open incidents.");
     return B; },
   full(){ const B=[]; rptHead(B,"Cyber Incident Log (DFARS 252.204-7012)","full");
     rptTable(B,[7,18,9,8,11,13,10,9,9,6],["#","Incident","Type","Severity","Discovered","72-hour result","DIBNet no.","DC3","Preserve until","Status"],
       Object.values(S.incidents||{}).sort((a,b)=>(a.num||0)-(b.num||0)).map(r=>[incNum(r),r.title||"",r.type||"",r.severity||"",r.discovered?fmtDate(String(r.discovered).slice(0,10)):"",incClock(r).label,r.dibnet||"",r.dc3||"",incPreserveUntil(r)?fmtDate(incPreserveUntil(r)):"",r.status||"Open"]),"No incidents recorded.",true);
     Object.values(S.incidents||{}).sort((a,b)=>(a.num||0)-(b.num||0)).forEach(r=>{ if(!(r.actions||r.rootCause||r.lessons)) return;
       B.push({t:"h3",x:`${incNum(r)} ${r.title||""}`});
       if(r.actions){ B.push({t:"label",x:"Actions"}); B.push({t:"paras",x:r.actions}); }
       if(r.rootCause){ B.push({t:"label",x:"Root cause"}); B.push({t:"paras",x:r.rootCause}); }
       if(r.lessons){ B.push({t:"label",x:"Lessons learned"}); B.push({t:"paras",x:r.lessons}); } });
     return B; }},

  {k:"signoffs", file:"Signoff_register", title:"Sign-off Register", csv:()=>runReport("signoffs"),
   desc:"Summary: sign-offs by type and the most recent ones. Full: every sign-off with signer, time, what was signed, and its content fingerprint.",
   async summary(){ const B=[]; rptHead(B,"Sign-off Register","summary"); const list=await namedSignoffs(allSignoffs());
     B.push({t:"h1",x:"At a glance"});
     B.push({t:"kv",rows:[["Total sign-offs",String(list.length)],...Object.entries(SIGN_KIND_LABEL).map(([k,l])=>[l,String(list.filter(s=>s.kind===k).length)])]});
     B.push({t:"h1",x:"Most recent"});
     rptTable(B,[18,20,18,44],["Signed","Signer","Type","Record"],list.slice(0,10).map(s=>[fmtDate(String(s.at).slice(0,10)),s.name,SIGN_KIND_LABEL[s.kind]||s.kind,s.label||""]),"No sign-offs yet.");
     return B; },
   async full(){ const B=[]; rptHead(B,"Sign-off Register","full"); const list=await namedSignoffs(allSignoffs());
     rptTable(B,[14,14,10,16,24,22],["Signed (UTC)","Signer","Type","Meaning","Record","SHA-256 fingerprint"],list.map(s=>[String(s.at).replace("T"," ").slice(0,16),s.name,SIGN_KIND_LABEL[s.kind]||s.kind,s.meaning||"",s.label||"",s.hash||""]),"No sign-offs yet.",true);
     return B; }}
];
const REPORT_BY_K = Object.fromEntries(REPORTS.map(r=>[r.k,r]));

/* ---------- Renderers ---------- */
function scaleW(w, total){ const s=w.reduce((a,b)=>a+b,0); const out=w.map(x=>Math.floor(x*total/s)); out[out.length-1]+=total-out.reduce((a,b)=>a+b,0); return out; }
async function modelToDocx(model, {title, landscape}){
  const D=await loadDocx(); const {Document,HeadingLevel,PageOrientation}=D; const K=docxKit(D); const o=settings(); const pw=landscape?PAGE_W.landscape:PAGE_W.portrait; const ch=[];
  model.forEach(b=>{
    if(b.t==="title") ch.push(new D.Paragraph({heading:HeadingLevel.TITLE,children:[new D.TextRun({text:b.x,font:"Arial"})]}));
    else if(b.t==="notice") ch.push(K.P(b.x,{size:20,bold:true,color:"9C5700",after:240}));
    else if(b.t==="h1") ch.push(K.H(b.x,HeadingLevel.HEADING_1));
    else if(b.t==="h2") ch.push(K.H(b.x,HeadingLevel.HEADING_2));
    else if(b.t==="h3") ch.push(K.H(b.x,HeadingLevel.HEADING_3));
    else if(b.t==="label") ch.push(K.P(b.x,{bold:true,size:20,before:140,after:60,keepNext:true}));
    else if(b.t==="p") ch.push(K.P(b.x,b.o||{}));
    else if(b.t==="paras") ch.push(...K.paras(b.x,{size:20}));
    else if(b.t==="kvline") ch.push(K.P([K.run(b.k,{bold:true,size:20}),K.run(b.v,{size:20})]));
    else if(b.t==="kv") ch.push(K.kv(b.rows, scaleW([29,71],pw)), K.P("",{after:60}));
    else if(b.t==="table") ch.push(b.rows.length?K.table(scaleW(b.w,pw),b.rows,b.head,{size:b.small?16:18}):K.P(b.empty||"None recorded.",{italic:true,size:20}));
  });
  return new Document({creator:o.org||"GRC Workspace",title,styles:docStyles(),
    sections:[{properties:{page:{size:{width:12240,height:15840,orientation:landscape?PageOrientation.LANDSCAPE:undefined},margin:{top:1440,right:1440,bottom:1440,left:1440}}},
      ...headerFooter(D,`DEMO — educational/practice use only · Fictional data · ${o.org||""} — ${title}`),children:ch}]});
}
function modelToHTML(model, {title, landscape}){
  const br=x=>esc(x).replace(/\n/g,"<br>");
  const body=model.map(b=>{
    if(b.t==="title") return `<h1>${esc(b.x)}</h1>`;
    if(b.t==="notice") return `<p class="notice"><b>DEMO</b> — ${esc(b.x)}</p>`;
    if(b.t==="h1") return `<h2>${esc(b.x)}</h2>`;
    if(b.t==="h2") return `<h3>${esc(b.x)}</h3>`;
    if(b.t==="h3") return `<h4>${esc(b.x)}</h4>`;
    if(b.t==="label") return `<p class="lbl">${esc(b.x)}</p>`;
    if(b.t==="p") return `<p style="${b.o?.italic?"font-style:italic;":""}${b.o?.color?`color:#${b.o.color};`:""}${b.o?.size&&b.o.size<20?"font-size:11px;":""}${b.o?.size>24?"font-size:15px;":""}">${br(b.x)}</p>`;
    if(b.t==="paras") return `<p>${br(b.x)}</p>`;
    if(b.t==="kvline") return `<p><b>${esc(b.k)}</b>${esc(b.v)}</p>`;
    if(b.t==="kv") return `<table class="kv">${b.rows.map(([k,v])=>`<tr><th>${esc(k)}</th><td>${br(v)}</td></tr>`).join("")}</table>`;
    if(b.t==="table"){ if(!b.rows.length) return `<p><i>${esc(b.empty||"None recorded.")}</i></p>`; const s=b.w.reduce((a,c)=>a+c,0);
      return `<table${b.small?' class="sm"':""}><colgroup>${b.w.map(x=>`<col style="width:${(x/s*100).toFixed(1)}%">`).join("")}</colgroup><thead><tr>${b.head.map(h=>`<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${b.rows.map(r=>`<tr>${r.map(c=>`<td>${br(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`; }
    return "";
  }).join("\n");
  const o=settings();
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}${o.system?` — ${esc(o.system)}`:""}</title><style>
@page{size:letter ${landscape?"landscape":"portrait"};margin:0.6in}
body{font-family:Arial,sans-serif;font-size:12px;margin:30px auto;color:#111;max-width:${landscape?1300:1000}px}
table{border-collapse:collapse;width:100%;margin:6px 0 14px;table-layout:fixed}td,th{border:1px solid #bbb;padding:5px 7px;vertical-align:top;text-align:left;overflow-wrap:anywhere}th{background:#e6eef8}
thead{display:table-header-group}tr{break-inside:avoid}table.kv th{width:30%}table.sm{font-size:11px}
h1{font-size:24px;color:#1f3864;margin-bottom:4px}h2{font-size:16px;margin-top:28px;background:#1c5cab;color:#fff;padding:6px 10px;break-after:avoid}h3{font-size:14px;color:#1f3864;margin-top:22px;break-after:avoid}h4{font-size:12.5px;margin:18px 0 4px;break-after:avoid}
.lbl{font-weight:bold;margin:12px 0 4px}.notice{background:#fde9b0;color:#3d2e00;padding:8px 12px;border-radius:6px}
@media print{body{margin:0;max-width:none}h2,th,.notice{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body>${body}</body></html>`;
}
/* Printable (PDF): open the report in a new window and bring up the print dialog, where "Save as PDF" makes the file.
   The window is opened before any await so browsers treat it as part of the click. If pop-ups are blocked, download the page instead. */
async function rptPrint(html, filename, win){
  if(win && !win.closed){ win.document.open(); win.document.write(html); win.document.close(); win.focus(); setTimeout(()=>{ try{ win.print(); }catch(e){} },400); toast("In the print dialog, choose “Save as PDF”"); return; }
  await offerFile(filename, html); toast("Pop-up blocked: open the downloaded page and print it to PDF");
}
async function runRpt(k, level, fmt, win){
  const R=REPORT_BY_K[k]; if(!R) return;
  try{
    if(fmt==="csv") return R.csv();
    const title=`${R.title}${level==="summary"?" — Executive Summary":""}`;
    const model=await R[level](); const name=`${R.file}_${level==="summary"?"Executive_Summary":"Full"}_${rptBase()}_${today()}`;
    if(fmt==="docx"){ toast("Preparing Word document…"); const doc=await modelToDocx(model,{title,landscape:R.landscape&&level==="full"}); return offerFile(name+".docx", await window.docx.Packer.toBlob(doc)); }
    if(fmt==="pdf") return rptPrint(modelToHTML(model,{title,landscape:R.landscape&&level==="full"}), name+".html", win);
  }catch(e){ if(win&&!win.closed) win.close(); toast(e.message||"Report failed"); }
}

/* ---------- Reports page ---------- */
function vReports(){
  const btn=(k,v,f,l)=>`<button class="btn sm" data-act="rpt" data-k="${k}" data-v="${v}" data-f="${f}" ${f==="pdf"?'title="Opens a print view. Choose “Save as PDF” in the print dialog."':""}>Generate – ${l}</button>`;
  const row=(label,btns)=>`<div class="rptrow"><span class="rptlbl">${label}</span><div class="rptbtns">${btns}</div></div>`;
  return head("Reports & export","Each report comes as an executive summary and a full report, in Word or as a printable PDF. Data exports are CSV.")+
  `<div class="grid g2 rptgrid">${REPORTS.map(R=>`<div class="card rptcard"><h3>${esc(R.title)}</h3><p class="muted small" style="margin-top:-4px">${esc(R.desc)}</p>
    ${row("Executive summary",btn(R.k,"summary","docx","Word")+btn(R.k,"summary","pdf","PDF"))}
    ${row("Full report",btn(R.k,"full","docx","Word")+btn(R.k,"full","pdf","PDF"))}
    ${R.csv?row("Data",btn(R.k,"full","csv","CSV")):""}</div>`).join("")}
  <div class="card rptcard"><h3>Full backup</h3><p class="muted small" style="margin-top:-4px">Every record in this workspace, for restore or migration.</p>${row("Backup",`<button class="btn sm" data-act="report" data-k="backup">Generate – JSON</button>`)}</div>
  <div class="card rptcard wr"><h3>Restore from backup</h3><p class="muted small" style="margin-top:-4px">Imports records from a backup file. Records with the same ID are overwritten.</p><input type="file" id="importf" accept=".json,application/json"></div></div>`;
}

document.addEventListener("click", e=>{
  const a=e.target.closest('[data-act="rpt"]'); if(!a) return;
  const win = a.dataset.f==="pdf" ? window.open("","_blank") : null; // must happen synchronously in the click
  if(win) win.document.write(`<p style="font-family:Arial,sans-serif;padding:30px">Preparing report…</p>`);
  runRpt(a.dataset.k, a.dataset.v, a.dataset.f, win);
});
