"use client";

import { ActionBarItem, Board, BulkActions, Button, ControlPopover, FilterPicker, Picker } from "./ui";
import { DataTable, type RecordColumn } from "@/vendor/tablecn/data-table";
import { CheckboxGroup, CheckboxGroupItem, CheckboxGroupList } from "@/vendor/dice-ui/ui/checkbox-group";

import { useMemo, useState } from "react";
import { ArrowDownUp, ArrowUpRight, Building2, CalendarDays, ChevronLeft, ChevronRight, Columns3, LayoutGrid, List, Plus, Save, Table2 } from "lucide-react";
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
    <header className="calendar-toolbar"><strong>{title}</strong><div className="ds-inline"><Button className="ds-button secondary small" onClick={()=>setOffset(0)}>Today</Button>
      <Button className="ds-button ghost small icon-btn" aria-label="Previous month" onClick={()=>setOffset(x=>x-1)}><ChevronLeft size={16}/></Button>
      <Button className="ds-button ghost small icon-btn" aria-label="Next month" onClick={()=>setOffset(x=>x+1)}><ChevronRight size={16}/></Button></div></header>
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
  const fields: RecordColumn<AccountSummary>[] = [
    { id: "account", label: "Account", cell: account => <AccountName account={account}/> },
    { id: "stage", label: "Stage", cell: account => <InlineSelect label="Stage" value={account.stage} options={stages} disabled={!canStage(data.user)}
      changed={stage => open({kind:"account", id:account.id, action:"stage", type:stage})}/> },
    { id: "priority", label: "Priority", cell: account => <InlineSelect label="Priority" value={account.priority} options={priorities} disabled={!canStage(data.user)}
      changed={priority => run(() => repo.saveAccount({...account,priority},account.id),"Priority updated.")}/> },
    { id: "qualified", label: "Qualified", cell: account => <InlineSelect label="Qualified" value={account.qualification} options={qualifications} disabled={!canStage(data.user)}
      changed={qualification => qualification === "Disqualified" ? open({kind:"account",id:account.id,action:"disqualify"}) : run(() => repo.saveAccount({...account,qualification},account.id),"Qualification updated.")}/> },
    { id: "next-task", label: "Next task", cell: account => account.nextTask ? <span className="table-task"><strong>{account.nextTask.title}</strong><Due task={account.nextTask}/></span> : <span className="muted">—</span> },
    { id: "last-touch", label: "Last touch", cell: account => {
      const touch = account.lastTouch;
      const labels: Record<string, string> = { note: "Note", visit: "Visit", stage: "Stage change", task: "Task" };
      return <span className="table-task">{touch ? <><strong>{labels[touch.type] ?? touch.type}</strong><small>{formatDate(touch.at, data.timezone)}</small></> : "—"}</span>;
    } },
    { id: "owner", label: "Owner", cell: account => canAssign(data.user) ? <Button className="ds-button ghost small owner-btn" onClick={() => open({kind:"account",id:account.id,action:"assign"})} aria-label={"Change owner for "+account.name}><Person id={account.feId}/></Button> : <Person id={account.feId}/> },
    { id: "pincode", label: "Pincode", cell: account => <span className="meta">{account.pincode}</span> },
    { id: "city", label: "City", cell: account => account.city },
  ];
  const extraFields: Record<(typeof additional)[number], (account: AccountSummary) => React.ReactNode> = {
    Tier: account => account.tier ?? "—",
    Health: account => account.healthScore ?? "—",
    Subscription: account => <Tag>{account.subscription}</Tag>,
    BA: account => <Person id={account.baId}/>,
    TC: account => <Person id={account.tcId}/>,
    RM: account => <Person id={account.rmId}/>,
    Phone: account => account.phones[0]?.e164 ?? "—",
    Website: account => account.website ?? "—",
    Instagram: account => account.instagram ?? "—",
    Created: account => formatDate(account.createdAt, data.timezone),
  };
  for (const column of columns) {
    if (!additional.includes(column as (typeof additional)[number])) continue;
    fields.push({id: column, label: column, cell: extraFields[column as (typeof additional)[number]]});
  }
  function footer(previous: () => void, next: () => void, canPrevious: boolean, canNext: boolean) {
    return <div className="db-footer">
      <Button className="ds-button ghost small" onClick={() => open({kind:"account"})}><Plus size={14}/> New account</Button>
      <div className="ds-inline"><span className="meta" aria-live="polite">{records.length ? String(page*pageSize+1) + "–" + Math.min((page+1)*pageSize,records.length) : "0"} of {records.length}</span>
        <Button className="ds-button ghost small icon-btn" onClick={previous} disabled={!canPrevious} aria-label="Previous page"><ChevronLeft size={16}/></Button>
        <Button className="ds-button ghost small icon-btn" onClick={next} disabled={!canNext} aria-label="Next page"><ChevronRight size={16}/></Button>
      </div>
    </div>;
  }
  return <div className="ds-page accounts-page">
    <header className="page-heading"><div><div className="heading-line"><span className="page-glyph"><Building2 size={23}/></span><h1>Accounts</h1></div>
      <p>Salon records, owners and next steps.</p></div><Button className="ds-button primary" onClick={()=>open({kind:"account"})}><Plus size={16}/> New account</Button></header>
    <div className="view-header">
      <div className="ds-inline view-name"><span className="ds-section-label">View</span>
        <Picker className="saved-view-picker" label="Saved view" value={view}
          options={[{id:"default",name:defaultView[data.user.role]}, ...starterViews.map(([id,name]) => ({id,name})), ...data.views]}
          onChange={next => { if (next) { setSelected([]); go("/accounts?view="+encodeURIComponent(next)); } }}/>
        <span className="result-count">{records.length} {records.length===1?"account":"accounts"}</span>
      </div>
      <div className="ds-inline"><Button className="ds-button ghost small" onClick={()=>open({kind:"view",id:saved?.id})}><Save size={14}/> Save view</Button></div>
    </div>
    <div className="db-surface">
      <div className="db-controls">
        <div className="db-modes" aria-label={baseTitle+" display"}>
          {modes.map(({value,label,icon:Icon})=><button key={value} type="button" className={"view-tab "+(mode===value?"active":"")} aria-pressed={mode===value} onClick={()=>setFilter("mode",value)}><Icon size={15}/>{label}</button>)}
        </div>
        <div className="db-tools">
          <SearchBox value={search} onChange={v=>setFilter("q",v)} placeholder="Search accounts"/>
          <FilterPicker label="Stage filter" value={stage} onChange={value => setFilter("stage",value)} options={[{id:"",name:"All stages"},...stages]} showValue={false}/>
          <FilterPicker label="Priority filter" value={priority} onChange={value => setFilter("priority",value)} options={[{id:"",name:"All priorities"},{id:"urgent",name:"High or Critical"},...priorities]} showValue={false}/>
          <FilterPicker label="Sort accounts" value={params.get("sort")??saved?.sort??"default"} onChange={x => setFilter("sort",x||"default")}
            triggerClassName="ds-button ghost small" triggerContent={<><ArrowDownUp size={15}/> Sort</>}
            options={[{id:"default",name:"Default"},{id:"name",name:"Account name"},{id:"due",name:"Next task"},{id:"recent",name:"Recently updated"},{id:"priority",name:"Priority"}]}/>
          <ControlPopover trigger={<Button className="ds-button ghost small icon-btn" type="button" aria-label="Group and columns" title="Group and columns"><Columns3 size={16}/></Button>}>
            <FilterPicker label="Group by" value={group} onChange={x => setFilter("group",x)} options={[{id:"",name:"No grouping"},{id:"stage",name:"Stage"},{id:"country",name:"Country"},{id:"owner",name:"Owner"}]}/>
            <CheckboxGroup value={columns} onValueChange={values => setFilter("columns", values.join(","))} aria-label="Visible columns">
              <CheckboxGroupList>{additional.map(column => <CheckboxGroupItem key={column} value={column}>{column}</CheckboxGroupItem>)}</CheckboxGroupList>
            </CheckboxGroup>
          </ControlPopover>
        </div>
      </div>
      {(stage||priority||group)&&<div className="active-filters">
        {stage&&<Button className="ds-button secondary small" onClick={()=>setFilter("stage","")}>Stage · {stage} ×</Button>}
        {priority&&<Button className="ds-button secondary small" onClick={()=>setFilter("priority","")}>Priority · {priority==="urgent"?"High or Critical":priority} ×</Button>}
        {group&&<Button className="ds-button secondary small" onClick={()=>setFilter("group","")}>Group · {group} ×</Button>}
      </div>}
      {records.length===0?<Empty title="No matching accounts" detail="Change your search or filters to see more records." action={()=>{go("/accounts?view=default&priority=");}} label="Clear filters"/>:
      mode==="board"?<Board lanes={stages} items={records} getLane={account => account.stage} getLabel={account => account.name}
        canMove={() => canStage(data.user)} move={(account, stage) => open({kind:"account",id:account.id,action:"stage",type:stage})}
        renderLane={(stage, count) => <header><Tag>{stage}</Tag><span>{count}</span></header>}
        renderCard={account => <button className="board-card-action" type="button" onClick={() => peek("account",account.id)}>
          <span className="ds-inline"><VenueMark account={account}/><strong>{account.name}</strong></span>
          <span className="ds-inline"><Tag>{account.priority}</Tag>{account.nextTask && <Due task={account.nextTask}/>}</span><Person id={account.feId}/>
        </button>}
        footer={<Button className="ds-button ghost small" onClick={() => open({kind:"account"})}><Plus size={14}/> New account</Button>}
        label="Accounts grouped by stage"/>:
      mode==="calendar"?<CalendarView items={records.flatMap(a=>{
        const next=a.nextTask?.dueAt??data.visits.filter(v=>v.accountId===a.id&&v.status==="Scheduled").map(v=>v.scheduledAt).sort()[0];
        return next?[{id:a.id,title:a.name,at:next}]:[];
      })} onSelect={id=>peek("account",id)}/>:
      mode==="list"?<div className="summary-list">{groups.map(groupName=><section key={groupName}>{groupName&&<h3>{groupName}</h3>}{rows.filter(a=>groupLabel(a)===groupName).map(a=><div className="summary-row" key={a.id}><AccountName account={a}/><Tag>{a.stage}</Tag><Tag>{a.priority}</Tag>{a.nextTask&&<Due task={a.nextTask}/>}<Person id={a.feId}/><Button className="ds-button ghost small icon-btn" title="Open account" onClick={()=>go(accountsRoute(a.id))}><ArrowUpRight size={16}/></Button></div>)}</section>)}</div>:
      <DataTable records={records} fields={fields} label="Accounts" groupBy={groupLabel}
        selection={selected} onSelectionChange={setSelected} rowLabel={account => account.name} onRowClick={account => peek("account",account.id)}
        pagination={{pageIndex:page,pageSize}} onPageChange={index => query({page:String(index)})}
        footer={({ previous, next, canPrevious, canNext }) => footer(previous,next,canPrevious,canNext)}/>}
      {mode === "list" && footer(() => query({page:String(page-1)}), () => query({page:String(page+1)}), page > 0, page < pageCount-1)}
    </div>
    <BulkActions count={selection.length}>
      {canAssign(data.user) && <ActionBarItem onClick={() => open({kind:"bulk",ids:selection,action:"assign-account"})}>Assign</ActionBarItem>}
      {canStage(data.user) && <>
        <ActionBarItem onClick={() => open({kind:"bulk",ids:selection,action:"stage"})}>Stage</ActionBarItem>
        <ActionBarItem onClick={() => open({kind:"bulk",ids:selection,action:"account-priority"})}>Priority</ActionBarItem>
      </>}
      <ActionBarItem onClick={() => open({kind:"bulk",ids:selection,action:"add-tasks"})}>Add tasks</ActionBarItem>
      <ActionBarItem onClick={extractCsv}>Export CSV</ActionBarItem>
      <ActionBarItem onClick={() => setSelected([])}>Clear</ActionBarItem>
    </BulkActions>
  </div>;
}
export function InlineSelect<T extends string>({label,value,options,changed,disabled=false}:{
  label:string;value:T;options:readonly T[];changed:(value:T)=>void;disabled?:boolean;
}) {
  return disabled ? <Tag>{value}</Tag> : <FilterPicker label={label} value={value} options={options}
    onChange={next => { if (options.includes(next as T)) changed(next as T); }} inline triggerContent={<><Tag>{value}</Tag><span aria-hidden="true">⌄</span></>}/>;
}
