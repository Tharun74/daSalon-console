"use client";

import { ActionBarItem, Board, BulkActions, Button, ControlPopover, FilterPicker, Picker, TextInput } from "./ui";

import { Checkbox } from "@/vendor/dice-ui/ui/checkbox";

import { useEffect, useState } from "react";
import { CalendarDays, ChevronDown, ClipboardList, LayoutGrid, List, Play, Plus, X } from "lucide-react";
import { canDelete, isReport, taskEditable } from "@/data/repository";
import { type Task, taskStatuses, priorities, taskTypes } from "@/data/model";
import { dayMs, dateGroup, isOpen, localDate, parseDue, toUtc } from "@/data/time";
import { CalendarView } from "./accounts";
import { CheckToggle, Due, Empty, Person, SearchBox, Tag, taskOrder, useConsole } from "./shared";

const groups=["Overdue","Today","Tomorrow","This week","Later","No date","Done","Cancelled"];
const scopeDefault=(role:string)=>["ADMIN","COUNTRY_SUPPORT"].includes(role)?"country":["BUSINESS_ASSOCIATE","TERRITORY_COORDINATOR","RELATIONSHIP_MANAGER"].includes(role)?"team":"mine";

export function TaskLine({task,accountScoped=false,selectable=false,selected=false,toggle,compact=false,highlight=false}:{
  task:Task;accountScoped?:boolean;selectable?:boolean;selected?:boolean;toggle?:()=>void;compact?:boolean;highlight?:boolean;
}) {
  const {data,open,peek}=useConsole();
  const account=data.accounts.find(a=>a.id===task.accountId);
  const canEdit=taskEditable(data.user,task,data.users);
  return <div className={"ds-task-row "+(compact?"compact ":"")+(highlight?"highlight ":"")+(task.status==="Done"?"is-done":"")}>
    {selectable&&<Checkbox aria-label={"Select "+task.title} checked={selected} onCheckedChange={toggle}/>}
    <CheckToggle task={task}/>
    <button className="text-button task-title" onClick={()=>open({kind:"task",id:task.id})} title={canEdit?"Edit task":"View task"}>{task.title}</button>
    <Due task={task}/>
    {!compact&&task.systemRule&&<Tag>System</Tag>}
    {!compact&&["High","Critical"].includes(task.priority)&&<Tag>{task.priority}</Tag>}
    {!compact&&!accountScoped&&account&&<Button className="ds-button secondary small task-account" onClick={()=>peek("account",account.id)}>{account.name}</Button>}
    {!compact&&<Person id={task.assigneeId} short/>}
  </div>;
}
function InlineTask({accountId}:{accountId?:string}) {
  const {repo,data,run,open}=useConsole();
  const [active,setActive]=useState(false);
  if(!active)return <Button className="ds-button ghost small add-line" onClick={()=>setActive(true)}><Plus size={15}/> New task</Button>;
  return <form className="inline-task" onSubmit={event=>{
    event.preventDefault();
    const f=new FormData(event.currentTarget);
    const entered=String(f.get("due")??"");
    const defaultDue=toUtc(localDate(Date.now()+dayMs*data.preferences.dueDays,data.timezone)+"T10:00",data.timezone);
    if(run(()=>repo.saveTask({ title:String(f.get("title")),accountId,assigneeId:String(f.get("assignee")),dueAt:entered?parseDue(entered,data.timezone):defaultDue,
      reminderMinutesBefore:data.preferences.reminder }),"Task created."))setActive(false);
  }}>
    <TextInput name="title" className="ds-input" aria-label="Task title" placeholder="Task title" required autoFocus/>
    <TextInput name="due" className="ds-input" aria-label="Task due date" placeholder="Tomorrow 10:00"/>
    <Picker label="Assignee" name="assignee" defaultValue={data.user.id} options={data.users.filter(u => u.id===data.user.id ||
      data.user.role!=="FIELD_EXECUTIVE" && (["ADMIN","SUPER_ADMIN","COUNTRY_SUPPORT"].includes(data.user.role) || isReport(data.users,u.id,data.user.id)))}/>
    <Button className="ds-button primary small">Add</Button>
    <Button type="button" className="ds-button ghost small" onClick={()=>{setActive(false);open({kind:"task",accountId});}}>More fields</Button>
    <Button type="button" className="ds-button ghost small icon-btn" onClick={()=>setActive(false)} aria-label="Cancel inline task"><X size={14}/></Button>
  </form>;
}

export function TaskList({accountId,queue}:{accountId?:string;queue?:{current?:string;start:(ids:string[])=>void}}) {
  const {repo,data,href,query,open,run}=useConsole();
  const [selected,setSelected]=useState<string[]>([]);
  const params=href.searchParams;
  const prefix=accountId?"at":"";
  const param=(key:string)=>params.get(prefix+key);
  const set=(k:string,v:string)=>query({[prefix+k]:v},k==="search");
  const mode=param("mode")??"list";
  const scope=param("scope")??scopeDefault(data.user.role);
  const search=param("search")??"";
  const priority=param("priority")??"";
  const type=param("type")??"";
  const grouping=param("group")??"due";
  const sort=param("sort")??"due";
  const tasks=data.tasks.filter(t=>(accountId?t.accountId===accountId:scope==="mine"?t.assigneeId===data.user.id:scope==="team"?isReport(data.users,t.assigneeId,data.user.id):true)
    && (!search||t.title.toLowerCase().includes(search.toLowerCase()))&&(!priority||t.priority===priority)&&(!type||t.type===type))
    .sort((a,b)=>sort==="title"?a.title.localeCompare(b.title):sort==="priority"?priorities.indexOf(a.priority)-priorities.indexOf(b.priority):taskOrder(a,b));
  const selections=selected.filter(id=>tasks.some(t=>t.id===id));
  const choose=(id:string)=>setSelected(list=>list.includes(id)?list.filter(x=>x!==id):[...list,id]);
  const [limit,setLimit]=useState(100);
  const grouped=new Map<string,Task[]>();
  for(const t of tasks) {
    const bucket=grouping==="status"?t.status:grouping==="priority"?t.priority:t.status==="Done"?"Done":t.status==="Cancelled"?"Cancelled":dateGroup(t.dueAt,data.timezone);
    const list=grouped.get(bucket)??[];list.push(t);grouped.set(bucket,list);
  }
  const buckets=grouping==="status"?taskStatuses:grouping==="priority"?priorities:groups;
  useEffect(()=>{ if(!queue || accountId) return; const onStart=()=>queue.start(tasks.filter(t=>isOpen(t.status)).map(t=>t.id)); window.addEventListener("da-start-queue",onStart);return()=>window.removeEventListener("da-start-queue",onStart); },[queue,accountId,tasks]);
  return <section className={accountId?"task-panel":"ds-page"}>
    {!accountId&&<header className="page-heading"><div><div className="heading-line"><span className="page-glyph"><ClipboardList size={22}/></span><h1>My tasks</h1></div><p>Prioritize follow-ups and close out the work you own.</p></div><Button className="ds-button primary" onClick={()=>open({kind:"task"})}><Plus size={16}/> New task</Button></header>}
    <div className="section-tools">
      <div className="db-modes">{([{id:"list",label:"List",icon:List},{id:"board",label:"Board",icon:LayoutGrid},{id:"calendar",label:"Calendar",icon:CalendarDays}]).map(({id,label,icon:Icon})=><button key={id} className={"view-tab "+(mode===id?"active":"")} onClick={()=>set("mode",id)} aria-pressed={mode===id}><Icon size={15}/>{label}</button>)}</div>
      <div className="db-tools">
        {!accountId && <FilterPicker label="Task scope" value={scope} onChange={value => set("scope", value || scope)} options={[
          {id:"mine",name:"Mine"},
          ...(["BUSINESS_ASSOCIATE","TERRITORY_COORDINATOR","RELATIONSHIP_MANAGER"].includes(data.user.role) ? [{id:"team",name:"My team"}] : []),
          ...(["ADMIN","COUNTRY_SUPPORT","SUPER_ADMIN"].includes(data.user.role) ? [{id:"country",name:data.user.role==="SUPER_ADMIN"?"All countries":"Country"}] : []),
        ]}/>}
        <SearchBox value={search} onChange={v=>set("search",v)} placeholder="Search tasks"/>
        <ControlPopover trigger={<Button type="button" className="ds-button secondary small">Filters <ChevronDown size={13}/></Button>}>
          <FilterPicker label="Task priority" value={priority} onChange={v => set("priority",v)} options={[{id:"",name:"Any priority"},...priorities]}/>
          <FilterPicker label="Task type" value={type} onChange={v => set("type",v)} options={[{id:"",name:"Any type"},...taskTypes]}/>
          <FilterPicker label="Group tasks" value={grouping} onChange={v => set("group",v||"due")} options={[{id:"due",name:"Group by due date"},{id:"status",name:"Group by status"},{id:"priority",name:"Group by priority"}]}/>
          <FilterPicker label="Sort tasks" value={sort} onChange={v => set("sort",v||"due")} options={[{id:"due",name:"Sort by due date"},{id:"title",name:"Sort by title"},{id:"priority",name:"Sort by priority"}]}/>
        </ControlPopover>
        {queue&&<Button className="ds-button secondary small" disabled={!tasks.some(t=>isOpen(t.status))} onClick={()=>queue.start(tasks.filter(t=>isOpen(t.status)).map(t=>t.id))}><Play size={13}/> Start queue</Button>}
        {accountId&&<Button className="ds-button secondary small" onClick={()=>open({kind:"task",accountId})}><Plus size={14}/> New task</Button>}
      </div>
    </div>
    {tasks.length===0?<Empty title="No matching tasks" detail="Tasks will appear here when you add them." action={()=>open({kind:"task",accountId})} label="New task"/>:
      mode==="calendar"?<CalendarView items={tasks.flatMap(t=>t.dueAt?[{id:t.id,title:t.title,at:t.dueAt}]:[])} onSelect={id=>open({kind:"task",id})}/>:
      mode==="board"?<Board
        label="Tasks grouped by status" lanes={taskStatuses} items={taskStatuses.flatMap(status => tasks.filter(task => task.status === status).slice(0,limit))}
        getLane={task => task.status} getLabel={task => task.title} canMove={task => taskEditable(data.user,task,data.users)}
        move={(task, status) => run(() => repo.saveTask({title:task.title,status},task.id),"Task moved.")}
        renderLane={status => <header><Tag>{status}</Tag><span>{tasks.filter(task => task.status === status).length}</span></header>}
        renderCard={task => <TaskLine task={task} compact accountScoped={!!accountId}/>}/>:
      <div className="task-groups">{buckets.map(bucket=>{
        const list=grouped.get(bucket)??[];
        if(!list.length)return null;
        return <details key={bucket} className="task-group" open={!["Done","Cancelled"].includes(bucket)}>
          <summary><ChevronDown size={15}/><strong>{bucket}</strong><span className={"group-count "+(bucket==="Overdue"?"overdue":"")}>{list.length}</span></summary>
          <div>{list.slice(0,limit).map(t=><TaskLine key={t.id} task={t} accountScoped={!!accountId} highlight={queue?.current===t.id} selectable={taskEditable(data.user,t,data.users)} selected={selections.includes(t.id)} toggle={()=>choose(t.id)}/>)}
          {list.length>limit&&<Button className="ds-button ghost small" onClick={()=>setLimit(x=>x+100)}>Show more</Button>}</div>
        </details>;
      })}</div>}
    <InlineTask accountId={accountId}/>
    <BulkActions count={selections.length}>
      <ActionBarItem onClick={() => { if (run(() => repo.bulkTasks(selections,{status:"Done"}),"Tasks marked done.")) setSelected([]); }}>Done</ActionBarItem>
      <ActionBarItem onClick={() => open({kind:"bulk",ids:selections,action:"assign-task"})}>Reassign</ActionBarItem>
      <ActionBarItem onClick={() => open({kind:"bulk",ids:selections,action:"reschedule"})}>Reschedule</ActionBarItem>
      <ActionBarItem onClick={() => open({kind:"bulk",ids:selections,action:"task-priority"})}>Priority</ActionBarItem>
      {canDelete(data.user) && <ActionBarItem onClick={() => open({kind:"bulk",ids:selections,action:"delete-task"})}>Delete</ActionBarItem>}
      <ActionBarItem onClick={() => setSelected([])}>Clear</ActionBarItem>
    </BulkActions>
  </section>;
}
