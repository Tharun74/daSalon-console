"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, CalendarClock, Check, ChevronDown, FileText, History, LayoutPanelLeft, MapPin, MoreHorizontal, Plus, Star, UserRound } from "lucide-react";
import { pipeline, priorities, qualifications, stages, type ActivityEvent, type Stage } from "@/data/model";
import { canAssign, canStage, isAdmin, type AccountSummary } from "@/data/repository";
import { dayMs, formatDate, isOpen, localDate } from "@/data/time";
import { InlineSelect } from "./accounts";
import { ContactsList } from "./contacts";
import { NoteContent, NoteRow, NotesList } from "./notes";
import { TaskLine, TaskList } from "./tasks";
import { VisitLine, VisitList } from "./visits";
import { ContactButtons, CopyButton, Empty, External, Person, Tag, VenueMark, accountsRoute, noteOrder, taskOrder, useConsole } from "./shared";

export const accountTabs = ["overview","tasks","notes","contacts","timeline","visits"] as const;
const label=(tab:string)=>tab.charAt(0).toUpperCase()+tab.slice(1);
function StagePath({account}:{account:AccountSummary}) {
  const {data,open}=useConsole();
  const stage=account.stage;
  const active=pipeline.findIndex(p=>p===stage);
  if(active===-1)return <div className="stage-off"><Tag>{stage}</Tag>{canStage(data.user)&&<button className="nk-btn secondary small" onClick={()=>open({kind:"account",id:account.id,action:"stage",type:"Contacted"})}>Reopen</button>}</div>;
  return <ol className="ds-stage-path" aria-label="Account stage">{pipeline.map((p,i)=><li key={p} className={i===active?"current":i<active?"past":""} aria-current={i===active?"step":undefined}>
    <button title={"Move to "+p} disabled={!canStage(data.user)||p===stage} onClick={()=>open({kind:"account",id:account.id,action:"stage",type:p})}><span>{i<active?<Check size={12}/>:i+1}</span>{p}</button>
  </li>)}</ol>;
}
function Properties({account}:{account:AccountSummary}) {
  const {repo,data,open,peek,run}=useConsole();
  const [expanded,setExpanded]=useState(false);
  const changeable=canStage(data.user);
  const linked=new Set(data.links.filter(l=>l.accountId===account.id).map(l=>l.contactId));
  const dndPhone=new Map(data.contacts.filter(c=>c.dnd&&linked.has(c.id)).flatMap(c=>c.phones.map(p=>[p.e164,c.dndReason??"Do Not Disturb"] as const)));
  const showValue=(key:string,value:React.ReactNode)=><div className="property-cell" key={key}><dt>{key}</dt><dd>{value??"—"}</dd></div>;
  return <div className="account-properties">
    <dl className="key-properties">
      {showValue("Stage",<InlineSelect label="Account stage" value={account.stage} options={stages} disabled={!changeable} changed={stage=>open({kind:"account",id:account.id,action:"stage",type:stage})}/>)}
      {showValue("Priority",<InlineSelect label="Account priority" value={account.priority} options={priorities} disabled={!changeable} changed={priority=>run(()=>repo.saveAccount({...account,priority},account.id),"Priority updated.")}/>)}
      {showValue("Qualified",<InlineSelect label="Account qualification" value={account.qualification} options={qualifications} disabled={!changeable} changed={qualification=>qualification==="Disqualified"?open({kind:"account",id:account.id,action:"disqualify"}):run(()=>repo.saveAccount({...account,qualification},account.id),"Qualification updated.")}/>)}
      {showValue("Owner",canAssign(data.user)?<button className="text-button" onClick={()=>open({kind:"account",id:account.id,action:"assign"})}><Person id={account.feId}/></button>:<Person id={account.feId}/>)}
      {showValue("Next step",account.nextTask?<button className="text-button truncate" onClick={()=>peek("task",account.nextTask!.id)}>{account.nextTask.title}</button>:null)}
    </dl>
    <button className="nk-btn ghost small details-button" aria-expanded={expanded} onClick={()=>setExpanded(x=>!x)}><ChevronDown size={14}/>{expanded?"Hide details":"Show more properties"}</button>
    {expanded&&<dl className="expanded-properties">
      {showValue("Venue type",account.venueType)}{showValue("Account ID",account.displayCode)}{showValue("Source",account.source)}
      {showValue("Tier",account.tier)}{showValue("Seat size",account.seatSize)}{showValue("Current software",account.currentSoftware)}
      {showValue("Address",<>{account.addressLine1}{account.addressLine2?", "+account.addressLine2:""} · {account.city} {account.pincode}</>)}
      {showValue("Country",data.countries.find(c=>c.id===account.countryId)?.name)}
      {showValue("Phones",account.phones.map(phone=><div className="ds-inline" key={phone.e164}>{dndPhone.has(phone.e164)?<span title={dndPhone.get(phone.e164)}>{phone.e164}</span>:<a className="ds-link" href={"tel:"+phone.e164}>{phone.e164}</a>}<span className="meta">{phone.label}</span><CopyButton value={phone.e164}/></div>))}
      {showValue("Email",account.email?<div className="ds-inline"><a href={"mailto:"+account.email}>{account.email}</a><CopyButton value={account.email}/></div>:null)}
      {showValue("WhatsApp",account.whatsapp?<div className="ds-inline">{dndPhone.has(account.whatsapp)?<span title={dndPhone.get(account.whatsapp)}>{account.whatsapp}</span>:<a className="ds-link" href={"https://wa.me/"+account.whatsapp.replace(/\D/g,"")} target="_blank" rel="noreferrer">{account.whatsapp}</a>}<CopyButton value={account.whatsapp}/></div>:null)}
      {showValue("Website",account.website&&<External value={account.website}/>)}
      {showValue("Instagram",account.instagram&&<External value={account.instagram}/>)}
      {showValue("Facebook",account.facebook&&<External value={account.facebook}/>)}
      {showValue("Google Business",account.googleBusiness&&<External value={account.googleBusiness}/>)}
      {account.otherSocial?.map(e=>showValue(e.label,<External value={e.url}/>))}
      {showValue("Opening hours",account.openingHours?.map(h=><span key={h.day}>{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][h.day]} {h.open}–{h.close}<br/></span>))}
      {showValue("Coordinates",account.geo?account.geo.lat+", "+account.geo.lng:null)}
      {showValue("Labels",account.labels.map(l=><Tag key={l}>{l}</Tag>))}
      {showValue("Subscription",<Tag>{account.subscription}</Tag>)}{showValue("Health",account.healthScore!==undefined?account.healthScore+" / 10":null)}
      {showValue("Trial ends",formatDate(account.trialEndsAt,data.timezone))}
      {showValue("Partner",account.partnerAccountId?<a className="ds-link" href="https://partner.dasalon.com/" target="_blank" rel="noreferrer">{account.partnerAccountId}</a>:null)}
      {(["BA","TC","RM","FE"] as const).map((name,i)=>showValue(name,<Person id={account[(["baId","tcId","rmId","feId"] as const)[i]]}/>))}
      <div className="ds-inline"><button className="nk-btn secondary small" onClick={()=>open({kind:"account",id:account.id})}>Edit properties</button></div>
    </dl>}
  </div>;
}
const filterTypes:Record<string,string[]>={Visits:["visit"],Calls:["call"],Notes:["note"],Tasks:["task"],Changes:["stage","property","account","contact","subscription","partner"],Messages:["whatsapp","email","ticket"]};
function TimelineRow({event}:{event:ActivityEvent}) {
  const {data,open}=useConsole();
  const Icon=event.type==="visit"?MapPin:event.type==="note"||event.type==="call"?FileText:event.type==="task"?CalendarClock:event.type==="contact"?UserRound:History;
  const note=data.notes.find(n=>n.id===event.refId);
  const visit=data.visits.find(v=>v.id===event.refId);
  const hasDetail=Boolean(note||visit||event.changes?.length);
  const label=<><span className="row-icon"><Icon size={15}/></span><span className="timeline-title">{event.summary}<small>{data.users.find(u=>u.id===event.actorId)?.name??(event.actorId==="system"?"System":"Team member")}</small></span><span className="meta">{formatDate(event.at,data.timezone,true)}</span></>;
  if(!hasDetail)return <div className="timeline-line">{label}</div>;
  return <details className="timeline-event"><summary className="timeline-line">{label}<ChevronDown size={14}/></summary><div className="event-details">
    {note&&<NoteContent note={note}/>}
    {visit&&<><span>{visit.purpose} · {visit.status} · {formatDate(visit.scheduledAt,data.timezone,true)}</span> <button className="nk-btn secondary small" onClick={()=>open({kind:"visit",id:visit.id})}>Open visit</button></>}
    {event.changes?.filter(c=>!["body","revisions","bodyText"].includes(c.field)).map(c=><div key={c.field} className="meta">{c.field} · {c.from==null?"—":typeof c.from==="object"?JSON.stringify(c.from):String(c.from)} → {c.to==null?"—":typeof c.to==="object"?JSON.stringify(c.to):String(c.to)}</div>)}
  </div></details>;
}
export function Timeline({accountId}:{accountId:string}) {
  const {data,href,query}=useConsole();
  const filter=href.searchParams.get("activity")??"All";
  const filtered=data.events.filter(e=>e.accountId===accountId&&(filter==="All"||filterTypes[filter]?.includes(e.type)));
  const upcomingVisits=data.visits.filter(v=>v.accountId===accountId&&["Scheduled","Checked in"].includes(v.status)&&Date.parse(v.scheduledAt)>=Date.now()).sort((a,b)=>a.scheduledAt.localeCompare(b.scheduledAt)).slice(0,5);
  const upcomingTasks=data.tasks.filter(t=>t.accountId===accountId&&isOpen(t.status)&&t.dueAt&&Date.parse(t.dueAt)>=Date.now()&&Date.parse(t.dueAt)<Date.now()+7*dayMs).sort(taskOrder);
  const grouped=new Map<string,ActivityEvent[]>();
  const today=localDate(Date.now(),data.timezone);
  for(const e of filtered) {
    const d=localDate(e.at,data.timezone);
    const title=d===today?"Today":formatDate(e.at,data.timezone);
    grouped.set(title,[...(grouped.get(title)??[]),e]);
  }
  return <div className="timeline-panel">
    <div className="section-tools"><div className="db-modes">{["All",...Object.keys(filterTypes)].map(f=><button className={"view-tab "+(f===filter?"active":"")} aria-pressed={f===filter} key={f} onClick={()=>query({activity:f})}>{f}</button>)}</div></div>
    {["All","Visits","Tasks"].includes(filter)&&Boolean(upcomingVisits.length||upcomingTasks.length)&&<section className="stack-section"><h3>Upcoming</h3>{filter!=="Tasks"&&upcomingVisits.map(v=><VisitLine key={v.id} visit={v}/>)}{filter!=="Visits"&&upcomingTasks.map(t=><TaskLine key={t.id} task={t} accountScoped/>)}</section>}
    {filtered.length===0?<Empty title="No matching activity"/>:[...grouped].map(([title,list])=><section className="stack-section" key={title}><h3>{title}</h3>{list.map(event=><TimelineRow key={event.id} event={event}/>)}</section>)}
  </div>;
}
export function AccountRecord({account,tab="overview",compact=false,split=false,toggleSplit}:{account:AccountSummary;tab?:string;compact?:boolean;split?:boolean;toggleSplit?:()=>void}) {
  const {repo,data,go,open,peek,query,href,run}=useConsole();
  const [menu,setMenu]=useState(false);
  const [peekTab,setPeekTab]=useState("overview");
  const active=compact?peekTab:tab;
  const tasks=data.tasks.filter(t=>t.accountId===account.id).sort(taskOrder);
  const notes=data.notes.filter(n=>n.accountId===account.id).sort(noteOrder);
  const links=data.links.filter(l=>l.accountId===account.id).sort((a,b)=>Number(b.isDecisionMaker)-Number(a.isDecisionMaker));
  const latest=notes.toSorted((a,b)=>b.occurredAt.localeCompare(a.occurredAt))[0];
  const visits=data.visits.filter(v=>v.accountId===account.id);
  const nextVisit=visits.filter(v=>["Scheduled","Checked in"].includes(v.status)).sort((a,b)=>a.scheduledAt.localeCompare(b.scheduledAt))[0];
  const events=data.events.filter(e=>e.accountId===account.id);
  const openTasks=tasks.filter(t=>isOpen(t.status));
  const contact=links.find(l=>l.isPrimary)??links[0];
  const target=contact?data.contacts.find(c=>c.id===contact.contactId):undefined;
  const counter:Record<string,number>={tasks:openTasks.length,notes:notes.length,contacts:links.length,visits:visits.length};
  const railOn=data.preferences.rail&&!compact;
  const switchTab=(name:string)=>{
    if(compact)setPeekTab(name);
    else go(accountsRoute(account.id,name));
  };
  const related=<>
    <section className="rail-section"><div className="rail-header"><h3>Contacts</h3><button className="nk-btn ghost small icon-btn" aria-label="Add contact" onClick={()=>open({kind:"contact",accountId:account.id})}><Plus size={14}/></button></div>
    {links.length?links.slice(0,3).map(l=>{const c=data.contacts.find(c=>c.id===l.contactId);if(!c)return null;return <div className="rail-contact" key={c.id}><button className="text-button" onClick={()=>peek("contact",c.id)}><strong>{c.name}</strong><small>{l.role}{l.isDecisionMaker?" · Decision maker":""}</small></button><ContactButtons contact={c} compact/></div>;}):<p className="muted">No contacts yet.</p>}</section>
    <section className="rail-section"><div className="rail-header"><h3>Open tasks</h3><span className="meta">{openTasks.length}</span></div>{openTasks.length?openTasks.slice(0,4).map(t=><TaskLine key={t.id} task={t} accountScoped compact/>):<p className="muted">No open tasks.</p>}</section>
    <section className="rail-section"><div className="rail-header"><h3>Recent touches</h3></div>{events.slice(0,3).map(event=><TimelineRow event={event} key={event.id}/>)}</section>
    <section className="rail-section"><div className="rail-header"><h3>Team</h3></div>{([["BA",account.baId],["TC",account.tcId],["RM",account.rmId],["FE",account.feId]] as const).map(([name,id])=><div className="compact-row" key={name}><span className="meta">{name}</span><Person id={id}/></div>)}</section>
    <section className="rail-section"><div className="rail-header"><h3>Partner</h3></div><div className="compact-row"><span>Subscription</span><Tag>{account.subscription}</Tag></div>{account.trialEndsAt&&<div className="compact-row"><span>Trial ends</span><span>{formatDate(account.trialEndsAt,data.timezone)}</span></div>}{account.partnerAccountId&&<a className="ds-link" href="https://partner.dasalon.com/" target="_blank" rel="noreferrer">Open Partner ↗</a>}</section>
  </>;
  return <div className={"record-layout "+(railOn?"with-rail ":"")+(compact?"record-compact ":"")+(split?"has-split":"")}>
    <main className="record-main">
      <header className="record-heading">
        <div className="ds-inline record-eyebrow"><span>{account.displayCode}</span><span>·</span><span>{account.city}</span>{data.user.role==="COUNTRY_SUPPORT"&&<Tag>Limited editing</Tag>}</div>
        <div className="record-title-line"><div className="heading-line"><VenueMark account={account}/><h1>{account.name}</h1></div>
          <div className="ds-inline">
            <button className={"nk-btn ghost small icon-btn "+(data.preferences.favorites.includes(account.id)?"favorited":"")} aria-label="Toggle favorite" aria-pressed={data.preferences.favorites.includes(account.id)} onClick={()=>run(()=>repo.favorite(account.id))}><Star size={17}/></button>
            {toggleSplit&&<button className="nk-btn ghost small icon-btn" aria-label="Toggle split view" onClick={toggleSplit}><LayoutPanelLeft size={17}/></button>}
            <div className="db-tool"><button className="nk-btn ghost small icon-btn" aria-label="Account actions" aria-expanded={menu} onClick={()=>setMenu(x=>!x)}><MoreHorizontal size={19}/></button>
              {menu&&<div className="ds-pop"><button className="nk-btn ghost small" onClick={()=>{setMenu(false);open({kind:"account",id:account.id});}}>Edit account</button>{canAssign(data.user)&&<button className="nk-btn ghost small" onClick={()=>open({kind:"account",id:account.id,action:"assign"})}>Change assignment</button>}{isAdmin(data.user)&&<><button className="nk-btn ghost small" onClick={()=>open({kind:"finance",id:account.id,action:"waive"})}>Exempt onboarding fee</button><button className="nk-btn ghost small" onClick={()=>open({kind:"finance",id:account.id,action:"extend"})}>Extend trial</button><button className="nk-btn ghost small" onClick={()=>open({kind:"bulk",ids:[account.id],action:"delete-account"})}>Delete account</button></>}</div>}
            </div>
          </div>
        </div>
        <div className="record-actions"><button className="nk-btn secondary small" onClick={()=>open({kind:"note",accountId:account.id})}><FileText size={14}/> New note</button><button className="nk-btn secondary small" onClick={()=>open({kind:"task",accountId:account.id})}><Plus size={14}/> New task</button>
          {data.user.role!=="COUNTRY_SUPPORT"&&<button className="nk-btn primary small" onClick={()=>open({kind:"visit",accountId:account.id,action:"log"})}><MapPin size={14}/> Log visit</button>}
          <ContactButtons contact={target} phone={target?undefined:account.phones[0]} whatsapp={target?undefined:account.whatsapp} email={target?undefined:account.email} compact/>
          {!account.feId&&account.stage==="Prospect"&&data.user.territoryId&&<button className="nk-btn secondary small" onClick={()=>run(()=>repo.claim(account.id),"Prospect claimed.")}>Claim prospect</button>}
        </div>
      </header>
      <StagePath account={account}/><Properties account={account}/>
      <div className="record-tabs" role="tablist" aria-label="Account sections">{accountTabs.map(name=><button role="tab" aria-selected={name===active} className={"record-tab "+(name===active?"active":"")} key={name} onClick={()=>switchTab(name)}>{label(name)}{counter[name]!==undefined&&<span>{counter[name]}</span>}</button>)}</div>
      <div className="record-content" role="tabpanel" aria-label={label(active)}>
        {active==="tasks"?<TaskList accountId={account.id}/>:
          active==="notes"?<NotesList accountId={account.id}/>:
          active==="contacts"?<ContactsList accountId={account.id}/>:
          active==="timeline"?<Timeline accountId={account.id}/>:
          active==="visits"?<VisitList accountId={account.id}/>:
          <>
            {!railOn&&target&&<div className="overview-contact"><PersonLabel name={target.name} role={contact?.role}/><ContactButtons contact={target} compact/></div>}
            <section className="stack-section"><div className="section-heading"><h3>Next steps</h3><button className="nk-btn ghost small" onClick={()=>switchTab("tasks")}>View tasks <ArrowRight size={13}/></button></div>{openTasks.slice(0,4).map(t=><TaskLine key={t.id} task={t} accountScoped highlight={href.searchParams.get("focusTask")===t.id}/>)}{!openTasks.length&&<p className="muted">No open tasks.</p>}<button className="nk-btn ghost small" onClick={()=>open({kind:"task",accountId:account.id})}><Plus size={14}/> New task</button></section>
            <section className="stack-section"><h3>Upcoming visit</h3>{nextVisit?<VisitLine visit={nextVisit}/>:<p className="muted">No visit scheduled.</p>}</section>
            {latest&&<section className="stack-section"><div className="section-heading"><h3>Latest note</h3><button className="nk-btn ghost small" onClick={()=>switchTab("notes")}>All notes <ArrowRight size={13}/></button></div><NoteRow note={latest}/></section>}
            <section className="stack-section"><div className="section-heading"><h3>Recent activity</h3><button className="nk-btn ghost small" onClick={()=>switchTab("timeline")}>Open timeline <ArrowRight size={13}/></button></div>{events.slice(0,5).map(e=><TimelineRow event={e} key={e.id}/>)}</section>
            {notes.some(n=>n.pinned)&&<section className="stack-section"><h3>Pinned notes</h3>{notes.filter(n=>n.pinned).map(n=><NoteRow key={n.id} note={n}/>)}</section>}
            {!compact&&railOn&&<div className="folded-related">{related}</div>}
          </>}
      </div>
    </main>
    {railOn&&<aside className="related-rail"><div className="related-title"><strong>Related</strong><button className="nk-btn ghost small icon-btn" aria-label="Hide related details" onClick={()=>repo.setPreferences({rail:false})}><ArrowLeft size={15}/></button></div>{related}</aside>}
  </div>;
}
function PersonLabel({name,role}:{name:string;role?:string}) {
  return <span className="ds-inline"><UserRound size={15}/><strong>{name}</strong><small className="meta">{role}</small></span>;
}
