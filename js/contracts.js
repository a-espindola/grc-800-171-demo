/* ===================== Contract obligations =====================
   DFARS 252.204-7012, 7021, and provision 7025; FAR 52.240-91 and 52.240-93; 32 CFR 170.
   DoD's FAR overhaul class deviations (effective Feb 1, 2026) changed the clause set for new solicitations:
     - DFARS 252.204-7019 eliminated; 252.204-7020 renumbered to 252.240-7997 (Basic self-assessment removed)
     - FAR 52.204-21 renumbered to 52.240-93 (same 15 requirements)
     - FAR 52.204-23, -25, -27 folded into 52.240-91, Security Prohibitions and Exclusions
     - DFARS 7012, 7021, and 7025 unchanged
   Contracts awarded earlier can still cite the old numbers, so both are accepted. */

const CMMC_STATUSES = ["Not yet assessed",...CMMC_STATUS_OPTS];
const LEVEL_RANK = {"None":0,"Level 1 (Self)":1,"Level 2 (Self)":2,"Level 2 (C3PAO)":3,"Level 3 (DIBCAC)":4};
const statusRank = s => /Level 2 \(C3PAO\)/.test(s||"")?3 : /Level 2 \(Self\)/.test(s||"")?2 : /Level 1/.test(s||"")?1 : 0;
/* Conditional status lasts 180 days; Level 2 final status 3 years; Level 1 is reaffirmed annually (32 CFR 170). */
function cmmcExpires(status, date){ if(!date||!status||status==="Not yet assessed") return ""; return /Conditional/.test(status) ? addDays(date,180) : /Level 1/.test(status) ? addMonths(date,12) : addMonths(date,36); }
const SPRS_TYPES = ["CMMC Level 2 self-assessment","CMMC Level 2 C3PAO assessment","CMMC Level 1 self-assessment","NIST SP 800-171 Basic (legacy DFARS 7019)"];
function sprsValidUntil(o){ if(!o.sprsPosted) return ""; return addMonths(o.sprsPosted, /Level 1/.test(o.sprsType||"")?12:36); }

const CT_SPEC = [
  {sect:"Assessment results in SPRS — 32 CFR 170"},
  {k:"sprsPosted",label:"Date current assessment results were entered in SPRS",type:"date",help:"Level 2 results stay current for 3 years; Level 1 is redone every year."},
  {k:"sprsType",label:"Assessment type",type:"select",options:SPRS_TYPES},
  {k:"sprsPostedScore",label:"Score entered",type:"number",min:-203,max:110},
  {sect:"CMMC status — DFARS 252.204-7021"},
  {k:"cmmcStatus",label:"Organization's current CMMC status",type:"select",options:CMMC_STATUSES},{k:"cmmcDate",label:"Status date",type:"date"},
  {k:"affirmDate",label:"Last affirmation submitted in SPRS",type:"date",help:"The affirming official affirms with each assessment and then every year."},{k:"affirmBy",label:"Affirming official"},
  {sect:"DIBNet reporting — DFARS 252.204-7012(c)"},
  {k:"macCert",label:"DoD-approved medium assurance certificate on hand",type:"select",options:["No","Yes"]},{k:"macExpires",label:"Certificate expires",type:"date"},
  {k:"macHolder",label:"Certificate holder",full:true}
];

const clauseIn = (c,...nums) => nums.some(n=>(c.clauses||"").includes(n));

function obligationChecks(){
  const o=settings(), sc=computeScore(), checks=[];
  const add=(clause,t,ok,d,link)=>checks.push({clause,t,ok,d,link});
  const contracts=tbl("contracts"), systems=tbl("systems");
  const legacy=contracts.filter(c=>clauseIn(c,"7019","7020","52.204-21","52.204-23","52.204-25","52.204-27"));

  /* ---- DFARS 252.204-7012 ---- */
  add("DFARS 7012(b)","Implement NIST SP 800-171 on covered contractor information systems",sc.met===110,
    sc.met===110?"All 110 requirements MET.":`${110-sc.met} requirement(s) not yet MET (SPRS ${sc.score}). Each needs a POA&M item.`,"#controls");
  const cuiCloud=tbl("cloud").filter(c=>c.cui==="Yes"), badCloud=cuiCloud.filter(c=>!/High|Moderate/.test(c.fedramp||""));
  add("DFARS 7012(b)(2)(ii)(D)","Cloud services handling CUI meet the FedRAMP Moderate baseline or equivalent",cuiCloud.length?badCloud.length===0:null,
    !cuiCloud.length?"No cloud services that handle CUI are listed on the Organization page.":badCloud.length?`Not shown as Moderate or equivalent: ${badCloud.map(c=>c.service).join(", ")}.`:`${cuiCloud.map(c=>`${c.service} (${c.fedramp})`).join("; ")}.`,"#org-settings");
  const incs=Object.values(S.incidents||{}), missed=incs.filter(r=>["late","overdue"].includes(incClock(r).k)), due=incs.filter(r=>incOpen(r)&&incNeedsReport(r));
  const irMet=["3.6.1","3.6.2"].every(id=>isMet(ctrlStatus(id)));
  add("DFARS 7012(c)","Report cyber incidents to DoD within 72 hours of discovery",irMet&&!missed.length,
    `${irMet?"Incident handling requirements 3.6.1 and 3.6.2 are MET.":"3.6.1 or 3.6.2 is not MET."} ${missed.length?`${missed.length} incident(s) reported late or overdue.`:"No late reports."}${due.length?` ${due.length} report(s) currently due.`:""}`,"#incidents");
  const macLeft=daysUntil(o.macExpires);
  add("DFARS 7012(c)(3)","Hold a DoD-approved medium assurance certificate to report in DIBNet",o.macCert==="Yes"&&(macLeft==null||macLeft>=0),
    o.macCert!=="Yes"?"No certificate recorded. Get one before an incident happens; reports can't be filed without it.":macLeft==null?"Certificate on hand; add its expiration date.":macLeft<0?`Expired ${fmtDate(o.macExpires)}.`:`Valid until ${fmtDate(o.macExpires)} (${macLeft} days)${o.macHolder?` · held by ${o.macHolder}`:""}.`,null);
  const rep=incs.filter(r=>r.reportable!=="no"&&r.reported), gaps=rep.filter(r=>!r.preserved||(r.malware==="yes"&&!r.dc3));
  add("DFARS 7012(d)–(g)","Submit malware to DC3, preserve images for 90 days, support DoD forensics and damage assessment",rep.length?gaps.length===0:null,
    !rep.length?"No reported incidents yet. Tracked per incident in the incident log.":gaps.length?`${gaps.map(incNum).join(", ")} missing preservation or DC3 submission.`:`All ${rep.length} reported incident(s) have preservation and malware handling recorded.`,"#incidents");
  const subs=tbl("subs"), cuiSubs=subs.filter(s=>s.cui==="Yes"), noFlow=cuiSubs.filter(s=>s.flowdown!=="Yes");
  add("DFARS 7012(m)","Flow 7012 down to subcontractors that handle covered defense information",cuiSubs.length?noFlow.length===0:null,
    !cuiSubs.length?"No subcontractors receiving CUI are listed.":noFlow.length?`Not flowed down: ${noFlow.map(s=>s.name).join(", ")}.`:`Flowed down to all ${cuiSubs.length} subcontractor(s) that receive CUI.`,null);

  /* ---- DFARS 252.204-7021 and provision 7025 ---- */
  const need=contracts.reduce((m,c)=>Math.max(m,LEVEL_RANK[c.level]||0),0), needLbl=Object.keys(LEVEL_RANK).find(k=>LEVEL_RANK[k]===need)||"None";
  const exp=cmmcExpires(o.cmmcStatus,o.cmmcDate), expired=exp&&daysUntil(exp)<0;
  add("DFARS 7021","Hold the CMMC status each contract requires",need===0?null:statusRank(o.cmmcStatus)>=need&&!expired,
    `Highest level required: ${needLbl}. Current status: ${o.cmmcStatus||"Not yet assessed"}${exp?`, ${expired?"expired":"valid until"} ${fmtDate(exp)}`:""}.${/Conditional/.test(o.cmmcStatus||"")?" Conditional status ends after 180 days unless every POA&M item is closed and verified.":""}`,"#poam");
  const subGaps=cuiSubs.filter(s=>statusRank(s.cmmc)<2||!s.sprs);
  add("DFARS 7021","Confirm subcontractors receiving CUI hold CMMC Level 2 status before award",cuiSubs.length?subGaps.length===0:null,
    !cuiSubs.length?"No subcontractors receiving CUI are listed.":subGaps.length?`Missing Level 2 status or verification date: ${subGaps.map(s=>s.name).join(", ")}.`:`All ${cuiSubs.length} subcontractor(s) receiving CUI have Level 2 status verified.`,null);
  const uidIssues=[];
  contracts.filter(c=>(LEVEL_RANK[c.level]||0)>0).forEach(c=>{
    const names=String(c.systems||"").split(/[,;]+/).map(x=>x.trim()).filter(Boolean);
    if(!names.length){ uidIssues.push(`${c.number}: no systems listed`); return; }
    names.forEach(n=>{ const s=systems.find(x=>(x.name||"").toLowerCase()===n.toLowerCase());
      if(!s) uidIssues.push(`${c.number}: "${n}" isn't in the systems table`);
      else if(!s.uid) uidIssues.push(`${c.number}: ${n} has no CMMC UID`);
      else if(statusRank(s.status)<(LEVEL_RANK[c.level]||0)) uidIssues.push(`${c.number}: ${n} is ${s.status||"unassessed"}, contract requires ${c.level}`); });
  });
  const leveled=contracts.filter(c=>(LEVEL_RANK[c.level]||0)>0);
  add("DFARS 7025","Give a CMMC UID at the required level for each system used on each contract",leveled.length?uidIssues.length===0:null,
    !leveled.length?"No contracts with a CMMC level requirement are listed.":uidIssues.length?uidIssues.join("; ")+".":`Every system on ${leveled.length} contract(s) has a UID at the required level.`,null);

  /* ---- 32 CFR 170: SPRS results and affirmation ---- */
  const until=sprsValidUntil(o);
  add("32 CFR 170","Keep assessment results in SPRS current",o.sprsPosted?daysUntil(until)>=0:false,
    !o.sprsPosted?"No SPRS entry date recorded.":`${o.sprsType||"Assessment"} entered ${fmtDate(o.sprsPosted)}${o.sprsPostedScore!==""&&o.sprsPostedScore!=null?` with a score of ${o.sprsPostedScore}`:""}. Current until ${fmtDate(until)}.${o.sprsPostedScore!==""&&o.sprsPostedScore!=null&&Number(o.sprsPostedScore)!==sc.score?` The workspace score is now ${sc.score}.`:""}${legacy.some(c=>clauseIn(c,"7019"))?" Older contracts citing DFARS 7019 used the same 3-year rule.":""}`,null);
  const affDue=o.affirmDate?addMonths(o.affirmDate,12):"";
  add("32 CFR 170","Submit the annual affirmation of continuing compliance",o.affirmDate?daysUntil(affDue)>=0:(o.cmmcStatus&&o.cmmcStatus!=="Not yet assessed"?false:null),
    o.affirmDate?`Last affirmed ${fmtDate(o.affirmDate)}${o.affirmBy?` by ${o.affirmBy}`:""}. Next due ${fmtDate(affDue)}.`:"No affirmation recorded.",null);

  /* ---- FAR 52.240-93 (formerly 52.204-21): basic safeguarding of FCI ---- */
  const l1=CONTROLS.filter(c=>c.l1), l1met=l1.filter(c=>isMet(ctrlStatus(c.id))), l1gap=l1.filter(c=>!isMet(ctrlStatus(c.id)));
  const fci=contracts.filter(c=>clauseIn(c,"52.240-93","52.204-21")||(LEVEL_RANK[c.level]||0)>0);
  add("FAR 52.240-93","Apply the 15 basic safeguarding requirements to systems handling FCI (formerly 52.204-21)",fci.length?l1gap.length===0:null,
    `${l1met.length} of ${l1.length} CMMC Level 1 practices MET (together they cover FAR's 15 requirements).${l1gap.length?` Not met: ${l1gap.map(c=>c.id).join(", ")}.`:""}${fci.length?"":" No contracts listed that carry this clause."}`,"#controls");

  /* ---- FAR 52.240-91 (formerly 52.204-23, -25, -27): prohibited products ---- */
  PROHIBITED.forEach(p=>{
    const hits=prohibitedAssets(p.key);
    add("FAR 52.240-91",`No ${p.what} (formerly ${p.old})`,hits.length===0,
      hits.length?`Flagged in the asset inventory: ${hits.map(h=>h.a.name).join(", ")}. Remove or replace, and report through dibnet.dod.mil.`:`No matches in ${Object.values(S.assets).filter(a=>(a.status||"Active")!=="Retired").length} active assets.${p.key==="bytedance"?" Also check your MDM's app inventory on phones used for contract work.":""}`,"#assets");
  });
  return checks;
}

function vContracts(){
  const checks=obligationChecks(), ok=checks.filter(c=>c.ok===true).length, bad=checks.filter(c=>c.ok===false).length, o=settings();
  const icon=v=>v===true?`<span style="color:var(--good);font-weight:700">✔</span>`:v===false?`<span style="color:var(--crit);font-weight:700">✘</span>`:`<span class="muted">○</span>`;
  return head("Contract obligations","Duties that come with the contract, beyond the 110 requirements: DFARS 7012, 7021, and 7025; FAR 52.240-91 and 52.240-93; and 32 CFR 170.")+
  `<div class="banner info"><span><b>Clause numbers changed in 2026.</b> DoD's FAR overhaul class deviations (effective February 1, 2026) removed DFARS 7019, renumbered 7020 to 252.240-7997, renumbered FAR 52.204-21 to 52.240-93, and folded 52.204-23, -25, and -27 into 52.240-91. DFARS 7012, 7021, and 7025 didn't change. Contracts awarded earlier may still cite the old numbers; this page accepts both.</span></div>
  <div class="grid g4" style="margin-bottom:14px">
    <div class="card tile"><div class="lbl">Obligations met</div><div class="val">${ok}<small> / ${checks.length}</small></div></div>
    <div class="card tile"><div class="lbl">Need attention</div><div class="val" style="${bad?"color:var(--crit)":""}">${bad}</div></div>
    <div class="card tile"><div class="lbl">Systems with a CMMC UID</div><div class="val">${tbl("systems").filter(s=>s.uid).length}<small> / ${tbl("systems").length}</small></div></div>
    <div class="card tile"><div class="lbl">SPRS results current until</div><div class="val" style="font-size:20px">${sprsValidUntil(o)?fmtDate(sprsValidUntil(o)):"—"}</div></div>
  </div>
  <div class="tbl" style="margin-bottom:16px"><table><thead><tr><th style="width:34px"></th><th style="width:150px">Source</th><th style="width:34%">Obligation</th><th>Status</th></tr></thead><tbody>
  ${checks.map(c=>`<tr><td>${icon(c.ok)}</td><td class="mono small">${esc(c.clause)}</td><td>${esc(c.t)}</td><td class="small">${esc(c.d)}${c.link?` <a href="${c.link}">Open</a>`:""}</td></tr>`).join("")}
  </tbody></table></div>
  <div class="card" id="ctform">${formHTML(CT_SPEC,o)}${tblHTML("systems")}${tblHTML("contracts")}${tblHTML("subs")}
    <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn pri wr" data-act="ct-save">Save</button></div></div>
  <p class="muted small">Cloud services are entered on the <a href="#org-settings">Organization</a> page because the SSP uses them too. Prohibited-product checks screen the <a href="#assets">asset inventory</a> by name, manufacturer, OS, and provider; they're a first pass, not a supply chain review. This demo records dates only and doesn't connect to SPRS or DIBNet.</p>`;
}

function contractUpcoming(){
  const o=settings(), out=[], soon=(d,n)=>d&&daysUntil(d)<=n;
  const until=sprsValidUntil(o); if(soon(until,60)) out.push({d:until,t:"SPRS assessment results expire — reassess and enter new results",h:"#contracts"});
  const aff=o.affirmDate?addMonths(o.affirmDate,12):""; if(soon(aff,30)) out.push({d:aff,t:"Annual CMMC affirmation due",h:"#contracts"});
  if(o.macCert==="Yes"&&soon(o.macExpires,60)) out.push({d:o.macExpires,t:"DIBNet medium assurance certificate expires",h:"#contracts"});
  const exp=cmmcExpires(o.cmmcStatus,o.cmmcDate); if(soon(exp,60)) out.push({d:exp,t:`CMMC status ends: ${o.cmmcStatus}`,h:"#contracts"});
  tbl("systems").forEach(s=>{ const e=cmmcExpires(s.status,s.date); if(soon(e,60)) out.push({d:e,t:`CMMC status for ${s.name} ends (UID ${s.uid||"—"})`,h:"#contracts"}); });
  return out;
}
const contractIssues = () => obligationChecks().filter(c=>c.ok===false).length;

document.addEventListener("click", async e=>{
  const a=e.target.closest("[data-act]"); if(!a||a.dataset.act!=="ct-save") return;
  const root=$("#ctform"); const f=readForm(root); const t=readTables(root);
  if(await save("settings","org",{...settings(),...f,tables:{...(settings().tables||{}),...t}})) toast("Contract obligations saved");
});
