/* ===================== Gap analysis =====================
   Read-only view built from data entered elsewhere (controls, objectives, POA&M, assessment snapshots).
   One ranked list of every requirement that isn't fully met, whether each gap is covered by a POA&M item,
   what changed since the last assessment snapshot, and quick wins by effort. Nothing here is stored separately. */

const GAP_KINDS = {
  not_met: {label:"Not met",   order:0, tip:"Status is not Implemented or N/A; the deduction counts in the SPRS score."},
  at_risk: {label:"At risk",   order:1, tip:"Marked met, but at least one objective is Not met. An assessor would score it NOT MET."},
  pending: {label:"Pending",   order:2, tip:"Not assessed yet; the SPRS score already counts it as not met."}
};
const UIG = {kind:"", cover:"", effort:"", fam:"", base:""};

/* Latest assessment that has a control-status snapshot. */
function gapSnapshots(){
  return Object.entries(S.assessments||{}).filter(([k,x])=>x.snapshot&&x.snapshot.statuses)
    .map(([k,x])=>({...x, id:k, when:x.end||x.start||String(x.snapshot.at||"").slice(0,10)})).sort((p,q)=>p.when<q.when?1:-1);
}
/* The snapshot chosen on the page, or the most recent one. */
function gapBaseline(){ const all=gapSnapshots(); return all.find(x=>x.id===UIG.base)||all[0]||null; }
function gapList(){
  const base=gapBaseline();
  return CONTROLS.map(c=>{
    const r=rec("controls",c.id), st=ctrlStatus(c.id), x=ctrlDeduction(c,r);
    let kind=null;
    if(x.kind==="risk") kind="at_risk"; else if(x.kind==="pending") kind="pending"; else if(x.kind==="deduct"||x.kind==="ssp") kind="not_met";
    if(!kind) return null;
    const os=objSummary(c.id), ss=stepSummary(c.id), g=stepGap(c.id);
    const poams=openPoamFor(c.id).sort((a,b)=>(a.due||"9")<(b.due||"9")?-1:1);
    const pts = kind==="at_risk" ? x.risk : x.d;
    const prev = base ? (base.snapshot.statuses[c.id]||"not_assessed") : null;
    const change = !base ? "" : isMet(prev) ? "new" : (prev!==st ? "changed" : "");
    return {c, r, st, kind, pts, ssp:c.id==="3.12.4",
      blocks: c.id==="3.12.4" || (!c.poamEligible && !(c.id==="3.13.11" && r.partialCredit)),
      objNotMet:os.notMet, objOpen:os.open, objTotal:os.total, steps:ss, notEnforced:g.notEnforced, reviewGap:g.reviewGap,
      poams, covered:poams.length>0, effort:(poams.find(p=>p.effort)||{}).effort||"",
      owner:r.owner||(poams[0]||{}).owner||"", due:(poams[0]||{}).due||"", prev, change};
  }).filter(Boolean).sort((a,b)=>
    (b.ssp-a.ssp) || (b.pts-a.pts) || (b.blocks-a.blocks) || (GAP_KINDS[a.kind].order-GAP_KINDS[b.kind].order) || (b.objNotMet-a.objNotMet) || a.c.id.localeCompare(b.c.id,undefined,{numeric:true}));
}
/* Requirements that were not met in the baseline and are fully met now (no longer in the gap list). */
function gapClosed(){
  const base=gapBaseline(); if(!base) return [];
  const open=new Set(gapList().map(g=>g.c.id));
  return CONTROLS.filter(c=>!isMet(base.snapshot.statuses[c.id]||"not_assessed") && !open.has(c.id));
}
function gapStats(list){
  const L=list||gapList();
  return {
    total:L.length,
    deducted:L.filter(g=>g.kind!=="at_risk"||assessorView()).reduce((n,g)=>n+g.pts,0),
    atRisk:assessorView()?0:L.filter(g=>g.kind==="at_risk").reduce((n,g)=>n+g.pts,0),
    blocking:L.filter(g=>g.blocks && g.kind!=="pending").length,
    uncovered:L.filter(g=>!g.covered && g.kind!=="pending").length,
    quick:L.filter(g=>g.effort==="S" && g.pts>=3).length,
    pending:L.filter(g=>g.kind==="pending").length,
    byKind:Object.fromEntries(Object.keys(GAP_KINDS).map(k=>[k,L.filter(g=>g.kind===k).length]))
  };
}
const gapPts = g => g.ssp ? "SSP required" : g.kind==="at_risk" ? (assessorView()?`−${g.pts}`:`−${g.pts} at risk`) : g.kind==="pending" ? `up to −${g.pts}` : `−${g.pts}`;
const gapStepsText = g => OBJ_STEPS.filter(s=>g.steps[s.k].total).map(s=>`${s.label} ${g.steps[s.k].met}/${g.steps[s.k].total}`).join(" · ");
const gapNotes = g => [g.notEnforced?"Identified, not enforced":"", g.reviewGap?"Review objective not met":"", g.kind==="pending"&&g.objOpen?`${g.objOpen} of ${g.objTotal} objectives open`:""].filter(Boolean);
const gapPoamText = g => g.covered ? g.poams.map(p=>`#${p.num}${p.owner?` · ${p.owner}`:""}${p.due?` · due ${fmtDate(p.due)}`:""}`).join("\n") : (g.kind==="pending"?"—":"No POA&M");
const gapChangeText = g => g.change==="new" ? "New since baseline" : g.change==="changed" ? `Was ${STATUS_BY_K[g.prev]?.label||g.prev}` : "";

/* ---------- View ---------- */
function vGaps(){
  const all=gapList(), st=gapStats(all), base=gapBaseline(), closed=gapClosed(), sc=computeScore(), f=UIG;
  const list=all.filter(g=>(!f.kind||g.kind===f.kind)&&(!f.fam||g.c.fam===f.fam)&&(!f.effort||(f.effort==="none"?!g.effort:g.effort===f.effort))
    &&(!f.cover||(f.cover==="none"?(!g.covered&&g.kind!=="pending"):f.cover==="blocking"?(g.blocks&&g.kind!=="pending"):f.cover==="quick"?(g.effort==="S"&&g.pts>=3):g.covered)));
  const tile=(lbl,val,meta,style,flt)=>`<div class="card tile${flt?" click":""}" ${flt?`data-act="gap-tile" data-v="${flt}" tabindex="0"`:""}><div class="lbl">${lbl}</div><div class="val" style="${style||""}">${val}</div>${meta?`<div class="meta">${meta}</div>`:""}</div>`;
  const kindPill=g=>`<span class="gk gk-${g.kind}" title="${esc(GAP_KINDS[g.kind].tip)}">${GAP_KINDS[g.kind].label}</span>`;
  const sel=(id,key,opts)=>`<select id="${id}" data-filterg="${key}">${opts.map(([v,l])=>`<option value="${v}" ${f[key]===v?"selected":""}>${esc(l)}</option>`).join("")}</select>`;
  const newGaps=all.filter(g=>g.change==="new");

  return head("Gap analysis","Every requirement that isn't fully met, ranked by what matters at assessment: points first, then requirements that can't go on a POA&M. Built from your controls, objectives, POA&M, and assessment snapshots.",
    `${scoreModeToggle()}<button class="btn" data-act="gap-csv">Export CSV</button><a class="btn" href="#reports">Reports</a>`)+
  `<div class="grid g4 gaptiles" style="margin-bottom:14px">
    ${tile("Gaps",st.total,`${st.byKind.not_met} not met · ${st.byKind.at_risk} at risk · ${st.byKind.pending} pending`)}
    ${tile("Points at stake",`−${st.deducted}`,`${st.atRisk?`<span style="color:var(--serious);font-weight:600">−${st.atRisk} more at risk</span> · `:""}SPRS ${sc.score} / 110`,"color:var(--crit)")}
    ${tile("Block Level 2",st.blocking,"Can't go on a POA&M; must be MET at assessment",st.blocking?"color:var(--crit)":"","blocking")}
    ${tile("No POA&M item",st.uncovered,"Gaps with nothing tracking the fix",st.uncovered?"color:var(--serious)":"","none")}
    ${tile("Quick wins",st.quick,"Small effort, 3 or 5 points","","quick")}
  </div>
  ${base?`<div class="card" style="margin-bottom:14px"><h3 class="row" style="justify-content:space-between;align-items:center;gap:10px">Change since baseline <select data-filterg="base" aria-label="Baseline snapshot" style="max-width:340px">${gapSnapshots().map(x=>`<option value="${esc(x.id)}" ${x.id===base.id?"selected":""}>${esc(x.name||"Assessment")} · ${fmtDate(x.when)}</option>`).join("")}</select></h3>
    <div class="gapchg"><div><div class="lbl">SPRS score</div><div class="val mono">${base.snapshot.score} → ${sc.score} <span style="color:${sc.score>=base.snapshot.score?"var(--good)":"var(--crit)"}">(${sc.score-base.snapshot.score>=0?"+":""}${sc.score-base.snapshot.score})</span></div></div>
    <div><div class="lbl">Closed (${closed.length})</div><div>${closed.map(c=>`<a href="#controls" class="tag" data-act="open-ctrl" data-id="${c.id}">${c.id}</a>`).join("")||'<span class="muted small">None</span>'}</div></div>
    <div><div class="lbl">New or reopened (${newGaps.length})</div><div>${newGaps.map(g=>`<a href="#controls" class="tag warn" data-act="open-ctrl" data-id="${g.c.id}" title="${esc(GAP_KINDS[g.kind].label)}">${g.c.id}</a>`).join("")||'<span class="muted small">None</span>'}</div></div></div></div>`
  :`<div class="banner info">Capture a control snapshot on an assessment (Assessments &amp; Audits) to see which gaps closed or opened since then.</div>`}
  <div class="filters">
    ${sel("gkind","kind",[["","All gap types"],...Object.entries(GAP_KINDS).map(([k,v])=>[k,v.label])])}
    ${sel("gcov","cover",[["","Any coverage"],["none","No POA&M item"],["covered","Has a POA&M item"],["blocking","Blocks Level 2"],["quick","Quick wins"]])}
    ${sel("geff","effort",[["","Any effort"],...EFFORTS.filter(e=>e[0]).map(([v,l])=>[v,l]),["none","Not estimated"]])}
    ${sel("gfam","fam",[["","All families"],...Object.entries(FAMILIES).map(([k,v])=>[k,`${k} — ${v.name}`])])}
    <span class="muted small">${list.length} shown</span>
  </div>
  <div class="tbl"><table><thead><tr><th>#</th><th>Requirement</th><th>Gap</th><th>Points</th><th>Objectives</th><th>Level 2</th><th>POA&M</th><th>Effort</th>${base?"<th>Change</th>":""}</tr></thead><tbody>
  ${list.map(g=>`<tr class="click" data-act="open-ctrl" data-id="${g.c.id}">
    <td class="mono muted">${all.indexOf(g)+1}</td>
    <td><span class="mono">${g.c.id}</span> ${esc(g.c.title)}<div class="muted small">${esc(FAMILIES[g.c.fam].name)}${g.owner?` · ${esc(g.owner)}`:""}</div></td>
    <td>${kindPill(g)}${gapNotes(g).map(n=>`<div class="muted small">${esc(n)}</div>`).join("")}</td>
    <td><span class="ded ${g.kind==="at_risk"?"ded-risk":g.kind==="pending"||g.ssp?"ded-pending":"ded-deduct"}">${esc(gapPts(g))}</span></td>
    <td class="small">${OBJ_STEPS.filter(s=>g.steps[s.k].total).map(s=>{const b=g.steps[s.k]; return `<div class="gstep">${stepBadge(s.k)} <span class="mono" style="${b.notMet?"color:var(--crit);font-weight:600":""}">${b.met}/${b.total}</span></div>`;}).join("")}</td>
    <td class="small">${g.blocks?`<span style="color:var(--crit);font-weight:600">${g.ssp?"Required to assess":"Must be MET"}</span>`:"POA&M allowed"}</td>
    <td class="small">${g.covered?g.poams.map(p=>`<div><a href="#poam" data-act="open-poam" data-id="${esc(Object.keys(S.poam).find(k=>S.poam[k]===p)||"")}">#${p.num}</a>${p.due?` · due <span style="${daysUntil(p.due)<0?"color:var(--crit);font-weight:600":""}">${fmtDate(p.due)}</span>`:""}</div>`).join(""):g.kind==="pending"?'<span class="muted">—</span>':`<span style="color:var(--serious);font-weight:600">None</span> <button class="btn sm wr" data-act="poam-from-ctrl" data-id="${g.c.id}">Create</button>`}</td>
    <td class="small">${g.effort?esc(EFFORT_LABEL[g.effort].split(" — ")[0]):'<span class="muted">—</span>'}</td>
    ${base?`<td class="small">${g.change==="new"?'<span class="tag warn">New</span>':g.change==="changed"?`<span class="muted">was ${esc(STATUS_BY_K[g.prev]?.label||"")}</span>`:""}</td>`:""}
  </tr>`).join("")||`<tr><td colspan="${base?9:8}" class="empty">${all.length?"No gaps match these filters.":"No gaps — every requirement is fully met."}</td></tr>`}
  </tbody></table></div>
  <p class="muted small" style="margin-top:8px">Ranking: SSP first (an assessment can't proceed without it), then points, then requirements that can't go on a POA&M, then at-risk before pending. Effort comes from the POA&M item; set it there.</p>`;
}

const gapCSV = () => offerFile(`gap_analysis_${today()}.csv`, toCSV([["Rank","Requirement","CMMC practice","Family","Title","Gap","Points","Objectives by step","Notes","Level 2","POA&M","Effort","Owner","Change since baseline"],
  ...gapList().map((g,i)=>[i+1,g.c.id,g.c.cmmc,FAMILIES[g.c.fam].name,g.c.title,GAP_KINDS[g.kind].label,gapPts(g),gapStepsText(g),gapNotes(g).join("; "),g.blocks?(g.ssp?"Required to assess":"Must be MET"):"POA&M allowed",gapPoamText(g).replace(/\n/g,"; "),g.effort?EFFORT_LABEL[g.effort]:"",g.owner,gapChangeText(g)])]));

document.addEventListener("input", e=>{ const k=e.target.dataset?.filterg; if(!k) return; UIG[k]=e.target.value; scheduleRender(); });
document.addEventListener("click", e=>{
  const a=e.target.closest("[data-act]"); if(!a) return;
  if(a.dataset.act==="gap-csv") gapCSV();
  if(a.dataset.act==="gap-tile"){ UIG.cover = UIG.cover===a.dataset.v ? "" : a.dataset.v; scheduleRender(); }
});

/* ---------- Report (executive summary + full, Word + PDF) ---------- */
REPORTS.splice(1,0,{k:"gaps", file:"Gap_analysis", title:"Gap Analysis", landscape:true, csv:()=>gapCSV(),
  desc:"Summary: gaps and points at stake, what blocks Level 2, gaps without a POA&M item, quick wins, and change since the last assessment. Full: every gap ranked, with objectives by step, POA&M coverage, effort, and change.",
  summary(){ const B=[]; rptHead(B,"Gap Analysis","summary"); const all=gapList(), st=gapStats(all), base=gapBaseline(), sc=computeScore(), closed=gapClosed();
    B.push({t:"h1",x:"At a glance"});
    B.push({t:"kv",rows:[["SPRS score",`${sc.score} / 110`],["Requirements with gaps",`${st.total} (${st.byKind.not_met} not met, ${st.byKind.at_risk} at risk, ${st.byKind.pending} pending)`],
      ["Points deducted",`−${st.deducted}`],["Additional points at risk",st.atRisk?`−${st.atRisk}`:"0"],["Gaps that block Level 2",String(st.blocking)],["Gaps without a POA&M item",String(st.uncovered)],["Quick wins (small effort, 3–5 points)",String(st.quick)]]});
    if(base){ B.push({t:"h1",x:`Since ${base.name||"last assessment"} (${fmtDate(base.when)})`});
      B.push({t:"kv",rows:[["SPRS score",`${base.snapshot.score} → ${sc.score} (${sc.score-base.snapshot.score>=0?"+":""}${sc.score-base.snapshot.score})`],["Closed",closed.map(c=>c.id).join(", ")||"None"],["New or reopened",all.filter(g=>g.change==="new").map(g=>`${g.c.id} (${GAP_KINDS[g.kind].label.toLowerCase()})`).join(", ")||"None"]]}); }
    B.push({t:"h1",x:"Top gaps"});
    rptTable(B,[10,40,12,14,24],["Req.","Title","Gap","Points","POA&M"],all.slice(0,10).map(g=>[g.c.id,g.c.title,GAP_KINDS[g.kind].label,gapPts(g),gapPoamText(g)]),"No gaps — every requirement is fully met.");
    const blk=all.filter(g=>g.blocks&&g.kind!=="pending");
    if(blk.length){ B.push({t:"h1",x:"Must be MET before a Level 2 assessment"}); rptTable(B,[12,50,14,24],["Req.","Title","Gap","POA&M"],blk.map(g=>[g.c.id,g.c.title,GAP_KINDS[g.kind].label,gapPoamText(g)])); }
    const unc=all.filter(g=>!g.covered&&g.kind!=="pending");
    if(unc.length){ B.push({t:"h1",x:"Gaps without a POA&M item"}); rptTable(B,[12,58,14,16],["Req.","Title","Gap","Points"],unc.map(g=>[g.c.id,g.c.title,GAP_KINDS[g.kind].label,gapPts(g)])); }
    const qw=all.filter(g=>g.effort==="S"&&g.pts>=3);
    if(qw.length){ B.push({t:"h1",x:"Quick wins"}); rptTable(B,[12,58,14,16],["Req.","Title","Points","POA&M"],qw.map(g=>[g.c.id,g.c.title,gapPts(g),gapPoamText(g)])); }
    return B; },
  full(){ const B=[]; rptHead(B,"Gap Analysis","full"); const all=gapList(), base=gapBaseline();
    B.push({t:"p",x:"Ranking: SSP first (an assessment can't proceed without it), then points, then requirements that can't go on a POA&M, then at-risk before pending."+(base?` Changes are compared with the ${base.name||"assessment"} snapshot of ${fmtDate(base.when)}.`:""),o:{size:18,color:"595959"}});
    rptTable(B,[4,7,20,8,9,15,13,8,13,5,8],["#","Req.","Title","Gap","Points","Objectives by step","Notes","Level 2","POA&M","Effort","Change"],
      all.map((g,i)=>[String(i+1),g.c.id,g.c.title,GAP_KINDS[g.kind].label,gapPts(g),gapStepsText(g),gapNotes(g).join("\n"),g.blocks?(g.ssp?"Required to assess":"Must be MET"):"POA&M allowed",gapPoamText(g),g.effort?EFFORT_LABEL[g.effort].split(" — ")[0]:"",gapChangeText(g)]),"No gaps — every requirement is fully met.",true);
    return B; }});
REPORT_BY_K.gaps = REPORTS.find(r=>r.k==="gaps");
