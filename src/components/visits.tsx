"use client";

import { Button, FilterPicker } from "./ui";
import { RelativeTimeCard } from "@/vendor/dice-ui/ui/relative-time-card";
import { Status, StatusIndicator, StatusLabel } from "@/vendor/dice-ui/ui/status";

import { useState } from "react";
import { CalendarDays, List, MapPin, Plus } from "lucide-react";
import { type Visit } from "@/data/model";
import { canPlan } from "@/data/repository";
import { formatDate } from "@/data/time";
import { CalendarView } from "./accounts";
import { Empty, Person, accountsRoute, useConsole } from "./shared";

export function VisitLine({visit,global=false}:{visit:Visit;global?:boolean}) {
  const {data,open,go}=useConsole();
  const account=data.accounts.find(a=>a.id===visit.accountId);
  return <div className="visit-row">
    <span className="row-icon"><MapPin size={16}/></span>
    <button className="text-button" onClick={()=>open({kind:"visit",id:visit.id})}><strong>{global?account?.name:visit.purpose}</strong><small>{global?visit.purpose:visit.rmJoins?"Joint visit":"Field visit"}</small></button>
    <RelativeTimeCard date={visit.scheduledAt} timezones={[data.timezone]} updateInterval={60_000} className="meta visit-date">{formatDate(visit.scheduledAt,data.timezone,true)}</RelativeTimeCard>
    <Status className="visit-status" variant={visit.status === "Completed" ? "success" : visit.status === "Checked in" ? "warning" : visit.status === "Missed" ? "error" : visit.status === "Scheduled" ? "info" : "default"}><StatusIndicator/><StatusLabel>{visit.status}</StatusLabel></Status><Person id={visit.assigneeId}/>
    {visit.noteId&&data.notes.some(n=>n.id===visit.noteId)&&<Button className="ds-button secondary small" onClick={()=>go("/notes/"+visit.noteId)}>Open report</Button>}
    {global&&account&&<Button className="ds-button ghost small desktop-only" onClick={()=>go(accountsRoute(account.id,"visits"))}>Account</Button>}
  </div>;
}
export function VisitList({accountId}:{accountId?:string}) {
  const {data,href,query,open}=useConsole();
  const params=href.searchParams;
  const mode=params.get(accountId?"visitView":"view")??"list";
  const status=params.get("status")??"all";
  const [limit,setLimit]=useState(80);
  const visits=data.visits.filter(v=>(!accountId||v.accountId===accountId)&&(status==="all"||v.status===status));
  const upcoming=visits.filter(v=>["Scheduled","Checked in"].includes(v.status)).sort((a,b)=>a.scheduledAt.localeCompare(b.scheduledAt));
  const past=visits.filter(v=>!["Scheduled","Checked in"].includes(v.status)).sort((a,b)=>b.scheduledAt.localeCompare(a.scheduledAt));
  return <section className={!accountId?"ds-page":""}>
    {!accountId&&<header className="page-heading"><div><div className="heading-line"><span className="page-glyph"><MapPin size={22}/></span><h1>Visits</h1></div><p>Plan salon visits and track what happened.</p></div>{canPlan(data.user)&&<Button className="ds-button primary" onClick={()=>open({kind:"visit"})}><Plus size={16}/> Schedule visit</Button>}</header>}
    <div className="section-tools"><div className="db-modes">{[{id:"list",label:"List",icon:List},{id:"calendar",label:"Calendar",icon:CalendarDays}].map(({id,label,icon:Icon})=><button className={"view-tab "+(id===mode?"active":"")} key={id} onClick={()=>query({[accountId?"visitView":"view"]:id})}><Icon size={15}/>{label}</button>)}</div>
      <div className="db-tools"><FilterPicker label="Visit status" value={status} onChange={value => query({status:value||"all"})}
        options={[{id:"all",name:"All visits"},"Scheduled","Checked in","Completed","Missed","Cancelled"]}/>
      {accountId&&canPlan(data.user)&&<Button className="ds-button secondary small" onClick={()=>open({kind:"visit",accountId})}><Plus size={14}/> Schedule visit</Button>}</div></div>
    {visits.length===0?<Empty title="No matching visits" detail="Scheduled and completed visits appear here."/>:
      mode==="calendar"?<CalendarView items={visits.map(v=>({id:v.id,title:data.accounts.find(a=>a.id===v.accountId)?.name??v.purpose,at:v.scheduledAt,meta:v.status+" · "+v.purpose}))} onSelect={id=>open({kind:"visit",id})}/>:
      <>{upcoming.length>0&&<section className="stack-section"><h3>Upcoming</h3>{upcoming.slice(0,limit).map(v=><VisitLine key={v.id} visit={v} global={!accountId}/>)}</section>}
      {past.length>0&&<section className="stack-section"><h3>Past visits</h3>{past.slice(0,limit).map(v=><VisitLine key={v.id} visit={v} global={!accountId}/>)}</section>}
      {Math.max(past.length,upcoming.length)>limit&&<Button className="ds-button secondary small" onClick={()=>setLimit(x=>x+80)}>Show more visits</Button>}</>}
  </section>;
}
