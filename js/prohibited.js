/* ===================== Prohibited products — FAR 52.240-91 =====================
   The DoD FAR overhaul class deviations (effective Feb 1, 2026) folded these clauses into
   FAR 52.240-91, Security Prohibitions and Exclusions. Older contracts still cite the old numbers.
     52.204-23  Kaspersky Lab hardware, software, and services
     52.204-25  Section 889: Huawei / ZTE telecom equipment; Hytera, Hikvision, Dahua
                video surveillance and telecom equipment (and subsidiaries or affiliates)
     52.204-27  TikTok or any successor app or service from ByteDance
   The scan matches the asset inventory's name, manufacturer / vendor, OS, and provider fields.
   It is a first-pass screen, not a determination: affiliates and white-labeled products need review. */

const PROHIBITED = [
  {key:"889", short:"Section 889", old:"52.204-25", re:/huawei|\bzte\b|hytera|hikvision|dahua/i,
   what:"Huawei or ZTE telecommunications equipment, or Hytera, Hikvision, or Dahua video surveillance or telecommunications equipment (including subsidiaries and affiliates)"},
  {key:"kaspersky", short:"Kaspersky", old:"52.204-23", re:/kaspersky/i, what:"Kaspersky Lab hardware, software, or services"},
  {key:"bytedance", short:"ByteDance", old:"52.204-27", re:/tiktok|bytedance/i, what:"TikTok or other ByteDance covered applications"}
];
const PROHIB_BY_K = Object.fromEntries(PROHIBITED.map(p=>[p.key,p]));

function prohibitedRules(a){
  if(!a || (a.status||"Active")==="Retired") return [];
  const text=[a.name,a.vendor,a.os,a.provider].filter(Boolean).join(" ");
  return PROHIBITED.filter(p=>p.re.test(text));
}
function prohibitedAssets(key){
  return Object.entries(S.assets).map(([id,a])=>({id,a,rules:prohibitedRules(a)})).filter(x=>x.rules.length&&(!key||x.rules.some(r=>r.key===key)));
}
const prohibitedTag = a => prohibitedRules(a).map(r=>`<span class="tag warn" title="${esc(r.what)}" style="border-color:var(--crit);color:var(--crit)">Prohibited · ${esc(r.short)}</span>`).join("");

function prohibitedBanner(){
  const hits=prohibitedAssets(); if(!hits.length) return "";
  return `<div class="banner" style="border-left-color:var(--crit)"><span><b>${hits.length} active asset${hits.length>1?"s":""} match${hits.length>1?"":"es"} products banned under FAR 52.240-91</b> (formerly 52.204-23, -25, -27): ${hits.map(h=>`<a href="#assets" data-act="asset-open" data-id="${esc(h.id)}">${esc(h.a.name||"(unnamed)")}</a>`).join(", ")}. Confirm the match, remove or replace the product, and report it to DoD through dibnet.dod.mil as the clause requires. Mark the asset Retired once it's gone.</span></div>`;
}
function prohibitedWarning(a){
  const rules=prohibitedRules(a); if(!rules.length) return "";
  return `<div class="banner" style="border-left-color:var(--crit);margin:0 0 12px"><span><b>Possible prohibited product.</b> ${rules.map(r=>`${esc(r.what)} — FAR 52.240-91 (formerly ${r.old}).`).join(" ")} Confirm the manufacturer, then remove it and report through dibnet.dod.mil.</span></div>`;
}
