"use client";

import { Fragment, useMemo, useState } from "react";
import { ArrowDownUp, ArrowUpRight, Building2, CalendarDays, ChevronLeft, ChevronRight, ChevronDown, Columns3, Filter, LayoutGrid, List, Plus, Save, Table2 } from "lucide-react";
import { defaultView, priorities, qualifications, stages, type Stage } from "@/data/model";
import { canAssign, canStage, type AccountSummary } from "@/data/repository";
import { formatDate, localDate, dayMs } from "@/data/time";
import { Due, Empty, Person, SearchBox, Tag, VenueMark, accountsRoute, useConsole } from "./shared";

const modes = [{value:"table",label:"Table",icon:Table2},{value:"board",label:"Board",icon:LayoutGrid},{value:"list",label:"List",icon:List},{value:"calendar",label:"Calendar",icon:CalendarDays}] as const;
const starterViews = [
  ["attention","Needs attention"],["not-visited","Not visited 30 days"],["prospects","Prospects in my pincodes"],
  ["onboarded","Onboarded, not active"],["recent","Recently changed"],
] as const;
const additional = ["Tier","Health","Subscription","BA","TC","RM","Phone","Website","Instagram","Created"] as const;
const pageSize=45;

export function CalendarView({items,onSelect}:{items:{id:string;title:string;at:string;meta?:string}[];onSelect:(id:string)=>void}) {
  const {data}=useConsole();
  const [offset,setOffset]=useState(0);
  const today=localDate(Date.now(),data.timezone);
  const [year,month]=today.split("-").map(Number);
  const date=new Date(Date.UTC(year,month-1+offset,1));
  const start=Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),1-date.getUTCDay());
  const title=new Intl.DateTimeFormat("en-GB",{year:"numeric",month:"long",timeZone:"UTC"}).format(date);
  const byDay=new Map<string,typeof items>();
  for(const item of items) {
    const day=localDate(item.at,data.timezone);
    byDay.set(day,[...(byDay.get(day)??[]),item]);
  }
  return <section className="ds-calendar" aria-label="Calendar">
    <header className="calendar-toolbar"><strong>{title}</strong><div className="ds-inline"><button className="nk-btn secondary small" onClick={()=>setOffset(0)}>Today</button>
      <button className="nk-btn ghost small icon-btn" aria-label="Previous month" onClick={()=>setOffset(x=>x-1)}><ChevronLeft size={16}/></button>
      <button className="nk-btn ghost small icon-btn" aria-label="Next month" onClick={()=>setOffset(x=>x+1)}><ChevronRight size={16}/></button></div></header>
    <div className="calendar-grid">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d=><div className="calendar-day-name" key={d}>{d}</div>)}
      {Array.from({length:42},(_,i)=>{
        const d=new Date(start+i*dayMs);
        const key=d.toISOString().slice(0,10);
        const dayItems=byDay.get(key)??[];
        return <div key={key} className={"calendar-cell "+(d.getUTCMonth()!==date.getUTCMonth()?"outside ":"")+(key===today?"current":"")}><span>{d.getUTCDate()}</span>
          {dayItems.map(item=><button key={item.id} title={item.meta??item.title} onClick={()=>onSelect(item.id)}>{item.title}</button>)}
        </div>;
      })}
    </div>
  </section>;
}

export function useAccountList() {
  const {data,href}=useConsole();
  const {accounts,visits,user,views}=data;
  const source=href.searchParams.get("from");
  const params=source?.startsWith("/accounts?")?new URL(source,href.origin).searchParams:href.searchParams;
  const view=params.get("view")??"default";
  const saved=views.find(v=>v.id===view);
  const q=params.get("q")??saved?.q??"";
  const stage=params.get("stage")??saved?.stage??"";
  const defaultPriority=view==="default"&&["ADMIN","COUNTRY_SUPPORT"].includes(user.role)?"urgent":"";
  const priority=params.get("priority")??saved?.priority??defaultPriority;
  const sort=params.get("sort")??saved?.sort??"default";
  return useMemo(()=>{
    const lastCompleted=new Set(visits.filter(v=>v.status==="Completed"&&Date.parse(v.scheduledAt)>=Date.now()-dayMs*30).map(v=>v.accountId));
    const query=q.trim().toLowerCase();
    return accounts.filter(a=>{
      if(stage && a.stage!==stage) return false;
      if(priority&&(priority==="urgent"?!["High","Critical"].includes(a.priority):a.priority!==priority))return false;
      if(view==="default" && user.role==="FIELD_EXECUTIVE"&&a.feId!==user.id) return false;
      if(view==="default" && user.role==="TERRITORY_COORDINATOR"&&["Activated","Subscribed","Churned","On hold","Not interested"].includes(a.stage))return false;
      if(view==="attention"&&!a.overdueTaskCount&&!data.tasks.some(t=>t.accountId===a.id&&t.systemRule&&["To do","In progress"].includes(t.status)))return false;
      if(view==="not-visited"&&lastCompleted.has(a.id))return false;
      if(view==="prospects"&&a.stage!=="Prospect")return false;
      if(view==="onboarded"&&a.stage!=="Onboarded")return false;
      if(view==="recent"&&Date.parse(a.updatedAt)<Date.now()-dayMs*7)return false;
      return !query||[a.name,a.city,a.pincode,a.email,a.displayCode,a.website,a.instagram,...a.phones.map(p=>p.e164)].some(x=>x?.toLowerCase().includes(query));
    }).sort((a,b)=>{
      if(sort==="name")return a.name.localeCompare(b.name);
      if(sort==="recent"||view==="recent")return b.updatedAt.localeCompare(a.updatedAt);
      if(sort==="priority")return priorities.indexOf(a.priority)-priorities.indexOf(b.priority);
      if(sort==="due"||user.role==="FIELD_EXECUTIVE")return (a.nextTask?.dueAt??"\uffff").localeCompare(b.nextTask?.dueAt??"\uffff");
      return 0;
    });
  },[accounts,visits,user,view,q,stage,priority,sort,data.tasks]);
}
function AccountName({account}:{account:AccountSummary}) {
  const {peek}=useConsole();
  return <button className="entity-name" onClick={event=>{
    if(event.metaKey||event.ctrlKey){window.open(accountsRoute(account.id),"_blank","noopener");return;}
    if(event.detail===0){window.location.assign(accountsRoute(account.id));return;}
    peek("account",account.id);
  }}><VenueMark account={account}/><span><strong>{account.name}</strong><small>{account.city} · {account.pincode}</small></span></button>;
}

export function AccountsPage() {
  const {data,href,repo,go,query,open,peek,run}=useConsole();
  const [selected,setSelected]=useState<string[]>([]);
  const [popover,setPopover]=useState("");
  const records=useAccountList();
  const params=href.searchParams;
  const view=params.get("view")??"default";
  const saved=data.views.find(v=>v.id===view);
  const mode=params.get("mode")??saved?.type??(view==="default"&&data.user.role==="BUSINESS_ASSOCIATE"?"board":"table");
  const stage=params.get("stage")??saved?.stage??"";
  const priority=params.get("priority")??saved?.priority??(view==="default"&&["ADMIN","COUNTRY_SUPPORT"].includes(data.user.role)?"urgent":"");
  const search=params.get("q")??saved?.q??"";
  const group=params.get("group")??saved?.group??(view==="default"&&data.user.role==="SUPER_ADMIN"?"country":view==="default"&&["RELATIONSHIP_MANAGER","TERRITORY_COORDINATOR"].includes(data.user.role)?"owner":"");
  const columns=params.has("columns")?(params.get("columns")??"").split(",").filter(Boolean):saved?.columns??[];
  const pageCount=Math.max(1,Math.ceil(records.length/pageSize));
  const page=Math.min(pageCount-1,Math.max(0,Number(params.get("page"))||0));
  const rows=records.slice(page*pageSize,(page+1)*pageSize);
  const selection=selected.filter(id=>records.some(a=>a.id===id));
  const baseTitle=saved?.name??starterViews.find(([id])=>id===view)?.[1]??defaultView[data.user.role];
  const setFilter=(key:string,value:string)=>query({[key]:value,page:undefined},key==="q");
  function toggle(id:string) {setSelected(list=>list.includes(id)?list.filter(x=>x!==id):[...list,id]);}
  function extractCsv(){
    const header=["Account","Stage","Priority","Qualification","Country","City","Pincode","Owner","Phone"];
    const csvCell=(raw:string)=>{
      const value=/^[=+\-@\t\r]/.test(raw)?"'"+raw:raw;
      return '"'+value.replaceAll('"','""')+'"';
    };
    const body=records.filter(r=>selection.includes(r.id)).map(a=>[
      a.name,a.stage,a.priority,a.qualification,a.countryId,a.city,a.pincode,data.users.find(u=>u.id===a.feId)?.name??"",a.phones[0]?.e164??""
    ].map(csvCell).join(",")).join("\n");
    const url=URL.createObjectURL(new Blob([header.join(",")+"\n"+body],{type:"text/csv;charset=utf-8"}));
    const anchor=document.createElement("a");anchor.href=url;anchor.download="da-salon-accounts.csv";anchor.click();setTimeout(()=>URL.revokeObjectURL(url),0);
  }
  function groupLabel(a:AccountSummary){
    if(group==="stage")return a.stage;
    if(group==="country")return data.countries.find(x=>x.id===a.countryId)?.name??a.countryId;
    if(group==="owner")return data.users.find(x=>x.id===a.feId)?.name??"Unassigned";
    return "";
  }
  const groups=[...new Set(rows.map(groupLabel))];
  return <div className="ds-page accounts-page">
    <header className="page-heading"><div><div className="heading-line"><span className="page-glyph"><Building2 size={23}/></span><h1>Accounts</h1></div>
      <p>Salon records, owners and next steps.</p></div><button className="nk-btn primary" onClick={()=>open({kind:"account"})}><Plus size={16}/> New account</button></header>
    <div className="view-header">
      <div className="ds-inline view-name"><span className="ds-section-label">View</span>
        <label className="view-select"><select aria-label="Saved view" value={view} onChange={e=>{setSelected([]);go("/accounts?view="+encodeURIComponent(e.target.value));}}><option value="default">{defaultView[data.user.role]}</option>{starterViews.map(([id,label])=><option value={id} key={id}>{label}</option>)}{data.views.map(v=><option value={v.id} key={v.id}>{v.name}</option>)}</select><ChevronDown size={13}/></label>
        <span className="result-count">{records.length} {records.length===1?"account":"accounts"}</span>
      </div>
      <div className="ds-inline"><button className="nk-btn ghost small" onClick={()=>open({kind:"view",id:saved?.id})}><Save size={14}/> Save view</button></div>
    </div>
    <div className="db-surface">
      <div className="db-controls">
        <div className="db-modes" aria-label={baseTitle+" display"}>
          {modes.map(({value,label,icon:Icon})=><button key={value} type="button" className={"view-tab "+(mode===value?"active":"")} aria-pressed={mode===value} onClick={()=>setFilter("mode",value)}><Icon size={15}/>{label}</button>)}
        </div>
        <div className="db-tools">
          <SearchBox value={search} onChange={v=>setFilter("q",v)} placeholder="Search accounts"/>
          <div className="db-tool"><button className="nk-btn ghost small" aria-expanded={popover==="filter"} onClick={()=>setPopover(popover==="filter"?"":"filter")}><Filter size={15}/> <span>Filter</span></button>
            {popover==="filter"&&<div className="ds-pop"><label>Stage<select className="nk-select" value={stage} onChange={e=>setFilter("stage",e.target.value)}><option value="">All stages</option>{stages.map(x=><option key={x}>{x}</option>)}</select></label><label>Priority<select className="nk-select" value={priority} onChange={e=>setFilter("priority",e.target.value)}><option value="">All priorities</option><option value="urgent">High or Critical</option>{priorities.map(x=><option key={x}>{x}</option>)}</select></label><button className="nk-btn secondary small" onClick={()=>setPopover("")}>Done</button></div>}
          </div>
          <div className="db-tool"><button className="nk-btn ghost small" aria-expanded={popover==="sort"} onClick={()=>setPopover(popover==="sort"?"":"sort")}><ArrowDownUp size={15}/> <span>Sort</span></button>
            {popover==="sort"&&<div className="ds-pop">{[["default","Default"],["name","Account name"],["due","Next task"],["recent","Recently updated"],["priority","Priority"]].map(([id,label])=><button className="nk-btn ghost small" key={id} onClick={()=>{setFilter("sort",id);setPopover("");}}>{label}</button>)}</div>}
          </div>
          <div className="db-tool"><button className="nk-btn ghost small icon-btn" aria-label="Group and columns" title="Group and columns" aria-expanded={popover==="columns"} onClick={()=>setPopover(popover==="columns"?"":"columns")}><Columns3 size={16}/></button>
            {popover==="columns"&&<div className="ds-pop"><label>Group by<select className="nk-select" value={group} onChange={e=>setFilter("group",e.target.value)}><option value="">None</option><option value="stage">Stage</option><option value="country">Country</option><option value="owner">Owner</option></select></label>{additional.map(c=><label key={c} className="ds-inline"><input type="checkbox" checked={columns.includes(c)} onChange={()=>setFilter("columns",(columns.includes(c)?columns.filter(x=>x!==c):[...columns,c]).join(","))}/>{c}</label>)}<button className="nk-btn secondary small" onClick={()=>setPopover("")}>Done</button></div>}
          </div>
        </div>
      </div>
      {(stage||priority||group)&&<div className="active-filters">
        {stage&&<button className="nk-btn secondary small" onClick={()=>setFilter("stage","")}>Stage · {stage} ×</button>}
        {priority&&<button className="nk-btn secondary small" onClick={()=>setFilter("priority","")}>Priority · {priority==="urgent"?"High or Critical":priority} ×</button>}
        {group&&<button className="nk-btn secondary small" onClick={()=>setFilter("group","")}>Group · {group} ×</button>}
      </div>}
      {records.length===0?<Empty title="No matching accounts" detail="Change your search or filters to see more records." action={()=>{go("/accounts?view=default&priority=");}} label="Clear filters"/>:
      mode==="board"?<div className="ds-board" aria-label="Accounts grouped by stage">{stages.map(stage=><section key={stage}
        onDragOver={e=>{if(canStage(data.user))e.preventDefault();}}
        onDrop={e=>{e.preventDefault();const id=e.dataTransfer.getData("text/plain");if(id)run(()=>repo.setStage(id,stage),"Stage updated.");}}>
        <header><Tag>{stage}</Tag><span>{records.filter(a=>a.stage===stage).length}</span></header>
        {records.filter(a=>a.stage===stage).map(a=><button key={a.id} className="board-record" draggable={canStage(data.user)} onDragStart={e=>e.dataTransfer.setData("text/plain",a.id)} onClick={()=>peek("account",a.id)}><span className="ds-inline"><VenueMark account={a}/><strong>{a.name}</strong></span><span className="ds-inline"><Tag>{a.priority}</Tag>{a.nextTask&&<Due task={a.nextTask}/>}</span><Person id={a.feId}/></button>)}
        <button className="nk-btn ghost small" onClick={()=>open({kind:"account"})}><Plus size={14}/> New account</button>
      </section>)}</div>:
      mode==="calendar"?<CalendarView items={records.flatMap(a=>{
        const next=a.nextTask?.dueAt??data.visits.filter(v=>v.accountId===a.id&&v.status==="Scheduled").map(v=>v.scheduledAt).sort()[0];
        return next?[{id:a.id,title:a.name,at:next}]:[];
      })} onSelect={id=>peek("account",id)}/>:
      mode==="list"?<div className="summary-list">{groups.map(groupName=><section key={groupName}>{groupName&&<h3>{groupName}</h3>}{rows.filter(a=>groupLabel(a)===groupName).map(a=><div className="summary-row" key={a.id}><AccountName account={a}/><Tag>{a.stage}</Tag><Tag>{a.priority}</Tag>{a.nextTask&&<Due task={a.nextTask}/>}<Person id={a.feId}/><button className="nk-btn ghost small icon-btn" title="Open account" onClick={()=>go(accountsRoute(a.id))}><ArrowUpRight size={16}/></button></div>)}</section>)}</div>:
      <div className="table-wrap"><table className="ds-data-table">
        <thead><tr>
          <th className="select-col"><input type="checkbox" aria-label="Select displayed accounts" checked={rows.length>0&&rows.every(a=>selection.includes(a.id))} onChange={e=>setSelected(e.target.checked?[...new Set([...selected,...rows.map(a=>a.id)])]:selected.filter(id=>!rows.some(a=>a.id===id)))}/></th>
          <th>Account</th><th>Stage</th><th>Priority</th><th>Qualified</th><th>Next task</th><th>Last touch</th><th>Owner</th><th>Pincode</th><th>City</th>{columns.map(c=><th key={c}>{c}</th>)}
        </tr></thead>
        <tbody>{groups.map(groupName=><Fragment key={groupName}>{groupName&&<tr className="table-group"><th colSpan={10+columns.length}>{groupName}</th></tr>}{rows.filter(a=>groupLabel(a)===groupName).map(a=><tr key={a.id} className={selection.includes(a.id)?"selected":""} onClick={()=>peek("account",a.id)}>
          <td onClick={e=>e.stopPropagation()}><input aria-label={"Select "+a.name} type="checkbox" checked={selection.includes(a.id)} onChange={()=>toggle(a.id)}/></td>
          <td onClick={e=>e.stopPropagation()}><AccountName account={a}/></td>
          <td onClick={e=>e.stopPropagation()}><InlineSelect label="Stage" value={a.stage} options={stages} disabled={!canStage(data.user)} changed={stage=>open({kind:"account",id:a.id,action:"stage",type:stage})}/></td>
          <td onClick={e=>e.stopPropagation()}><InlineSelect label="Priority" value={a.priority} options={priorities} disabled={!canStage(data.user)} changed={priority=>run(()=>repo.saveAccount({...a,priority},a.id),"Priority updated.")}/></td>
          <td onClick={e=>e.stopPropagation()}><InlineSelect label="Qualified" value={a.qualification} options={qualifications} disabled={!canStage(data.user)} changed={qualification=>qualification==="Disqualified"?open({kind:"account",id:a.id,action:"disqualify"}):run(()=>repo.saveAccount({...a,qualification},a.id),"Qualification updated.")}/></td>
          <td>{a.nextTask?<span className="table-task"><strong>{a.nextTask.title}</strong><Due task={a.nextTask}/></span>:<span className="muted">—</span>}</td>
          <td><span className="table-task">{a.lastTouch?<><strong>{a.lastTouch.type==="note"?"Note":a.lastTouch.type==="visit"?"Visit":a.lastTouch.type==="stage"?"Stage change":a.lastTouch.type==="task"?"Task":a.lastTouch.type}</strong><small>{formatDate(a.lastTouch.at,data.timezone)}</small></>:"—"}</span></td>
          <td onClick={e=>e.stopPropagation()}>{canAssign(data.user)?<button className="nk-btn ghost small owner-btn" onClick={()=>open({kind:"account",id:a.id,action:"assign"})} aria-label={"Change owner for "+a.name}><Person id={a.feId}/></button>:<Person id={a.feId}/>}</td>
          <td className="meta">{a.pincode}</td><td>{a.city}</td>
          {columns.map(c=><td key={c}>{c==="Subscription"?<Tag>{a.subscription}</Tag>:c==="BA"?<Person id={a.baId}/>:c==="TC"?<Person id={a.tcId}/>:c==="RM"?<Person id={a.rmId}/>:c==="Health"?a.healthScore??"—":c==="Tier"?a.tier??"—":c==="Phone"?a.phones[0]?.e164??"—":c==="Website"?a.website??"—":c==="Instagram"?a.instagram??"—":formatDate(a.createdAt,data.timezone)}</td>)}
        </tr>)}</Fragment>)}</tbody>
      </table></div>}
      {["table","list"].includes(mode)&&<div className="db-footer"><button className="nk-btn ghost small" onClick={()=>open({kind:"account"})}><Plus size={14}/> New account</button><div className="ds-inline"><span className="meta">{records.length?String(page*pageSize+1)+"–"+Math.min((page+1)*pageSize,records.length):"0"} of {records.length}</span><button className="nk-btn ghost small icon-btn" onClick={()=>query({page:String(page-1)})} disabled={page===0} aria-label="Previous page"><ChevronLeft size={16}/></button><button className="nk-btn ghost small icon-btn" onClick={()=>query({page:String(page+1)})} disabled={page===pageCount-1} aria-label="Next page"><ChevronRight size={16}/></button></div></div>}
    </div>
    {selection.length>0&&<div className="bulk-bar"><strong>{selection.length} selected</strong>{canAssign(data.user)&&<button className="nk-btn ghost small" onClick={()=>open({kind:"bulk",ids:selection,action:"assign-account"})}>Assign</button>}{canStage(data.user)&&<><button className="nk-btn ghost small" onClick={()=>open({kind:"bulk",ids:selection,action:"stage"})}>Stage</button><button className="nk-btn ghost small" onClick={()=>open({kind:"bulk",ids:selection,action:"account-priority"})}>Priority</button></>}<button className="nk-btn ghost small" onClick={()=>open({kind:"bulk",ids:selection,action:"add-tasks"})}>Add tasks</button><button className="nk-btn ghost small" onClick={extractCsv}>Export CSV</button><button className="nk-btn ghost small" onClick={()=>setSelected([])}>Clear</button></div>}
  </div>;
}
export function InlineSelect<T extends string>({label,value,options,changed,disabled=false}:{
  label:string;value:T;options:readonly T[];changed:(value:T)=>void;disabled?:boolean;
}) {
  return <span className="inline-select"><Tag>{value}</Tag>{!disabled&&<select aria-label={label} value={value} onChange={e=>changed(e.target.value as T)}>{options.map(x=><option key={x}>{x}</option>)}</select>}</span>;
}
