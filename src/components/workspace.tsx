"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, Bell, Building2, CalendarDays, ChevronDown, ChevronsRight, CircleHelp, ClipboardList, FileText, Globe2, Menu, Moon, PanelRight, Scissors, Search, Settings2, Star, Sun, UsersRound, X } from "lucide-react";
import { defaultView, roleCode, roleNames, type Entity } from "@/data/model";
import { WorkspaceRepository } from "@/data/repository";
import { isOpen,localDate } from "@/data/time";
import { AccountsPage, useAccountList } from "./accounts";
import { ContactsList, ContactDocument } from "./contacts";
import { ModalDialog } from "./forms";
import { NoteDocument, NotesList } from "./notes";
import { AccountRecord, accountTabs } from "./record";
import { TaskLine, TaskList } from "./tasks";
import { VisitList } from "./visits";
import { Empty, Tag, WorkspaceContext, abbrev, accountsRoute, entityIcons, useConsole, type Modal } from "./shared";

const navigation = [
  {title:"Accounts",path:"/accounts",icon:Building2},
  {title:"My tasks",path:"/tasks",icon:ClipboardList},
  {title:"Contacts",path:"/contacts",icon:UsersRound},
  {title:"Notes",path:"/notes",icon:FileText},
  {title:"Visits",path:"/visits",icon:CalendarDays},
];
const upcoming = [
  ["dashboard","Dashboards"],["ads","Ads Manager"],["inbox","Inbox"],["tickets","Support Tickets"],["reviews","Reviews"],
  ["associates","BA Admin"],["earnings","Earnings"],["pincodes","Pincode Admin"],["map","Map"],["training","Training"],
];
const createState=()=>WorkspaceRepository.open();

export function Workspace() {
  const [repo,setRepo]=useState<WorkspaceRepository|null>(null);
  const [error,setError]=useState("");
  useEffect(()=>{
    let live=true;
    createState().then(r=>{if(live)setRepo(r);},e=>{if(live)setError(String(e));});
    return()=>{live=false;};
  },[]);
  if(error)return <div className="loading-shell"><strong>Console couldn’t open</strong><span>{error}</span><button className="nk-btn secondary" onClick={()=>window.location.reload()}>Try again</button></div>;
  if(!repo)return <div className="loading-shell" aria-busy="true"><span className="brand-symbol"><Scissors size={19}/></span><strong>da Salon Console</strong><div className="skeleton-lines">{Array.from({length:6},(_,i)=><div className="nk-skeleton" key={i}/>)}</div></div>;
  return <WorkspaceLive repo={repo}/>;
}

function WorkspaceLive({repo}:{repo:WorkspaceRepository}) {
  const revision=useSyncExternalStore(repo.subscribe,repo.version,repo.version);
  const data=useMemo(()=>repo.snapshot(),[repo,revision]);
  const [location,setLocation]=useState(()=>window.location.href);
  const href=useMemo(()=>new URL(location),[location]);
  const [modal,setModal]=useState<Modal|null>(null);
  const [message,setMessage]=useState("");
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const [palette,setPalette]=useState(false);
  const [drawer,setDrawer]=useState(false);
  const [theme,setTheme]=useState(()=>{
    try {return localStorage.getItem("da-salon-theme")==="dark"?"dark":"light";}catch{return "light";}
  });
  const [queue,setQueue]=useState<{ids:string[];index:number}|null>(null);
  const [split,setSplit]=useState(false);
  const [reminders,setReminders]=useState(false);
  const [later,setLater]=useState(false);
  const popRef=useRef<string>("/");
  const path=href.pathname;
  const root=path.split("/")[1]||"accounts";
  const recordId=path.split("/")[2];
  const tab=path.split("/")[3]||"overview";
  const account=root==="accounts"&&recordId?data.accounts.find(a=>a.id===recordId):undefined;
  const peekParam=href.searchParams.get("peek");
  const [peekKind,peekId]=peekParam?.split(":")??[];
  const scrollPosition=useRef(new Map<string,number>());
  const panelRef=useRef<HTMLDivElement>(null);

  const go=useCallback((next:string,replace=false)=>{
    const url=new URL(next,window.location.origin);
    if(url.origin!==window.location.origin)return;
    const current=new URL(window.location.href);
    const isAccountRecord=/^\/accounts\/[^/]+/.test(url.pathname);
    if(isAccountRecord&&!url.searchParams.has("from")){
      if(current.pathname==="/accounts"&&current.search) {
        current.searchParams.delete("peek");
        current.searchParams.delete("focusTask");
        url.searchParams.set("from",current.pathname+current.search);
      } else if(current.searchParams.has("from")) url.searchParams.set("from",current.searchParams.get("from")!);
    }
    if(window.location.href===url.href)return;
    if(panelRef.current)scrollPosition.current.set(current.pathname,panelRef.current.scrollTop);
    window.history[replace?"replaceState":"pushState"](null,"",url.pathname+url.search);
    setLocation(url.href);
    if(current.pathname!==url.pathname){
      setDrawer(false);setReminders(false);
      requestAnimationFrame(()=>panelRef.current?.scrollTo(0,scrollPosition.current.get(url.pathname)??0));
    }
  },[]);
  const query=useCallback((values:Record<string,string|undefined>,replace=false)=>{
    const url=new URL(window.location.href);
    for(const [key,value] of Object.entries(values)){
      if(value===undefined)url.searchParams.delete(key);
      else url.searchParams.set(key,value);
    }
    go(url.pathname+url.search,replace);
  },[go]);
  const toast=useCallback((value:string)=>{
    setMessage(value);
    if(timer.current)clearTimeout(timer.current);
    timer.current=setTimeout(()=>setMessage(""),8500);
  },[]);
  const run=useCallback((action:()=>unknown,text?:string)=>{
    try {action();if(text)toast(text);return true;}
    catch(error){toast(error instanceof Error?error.message:"This action could not be completed.");return false;}
  },[toast]);
  const close=useCallback(()=>setModal(null),[]);
  const peek=useCallback((kind:Entity,id:string)=>query({peek:kind+":"+id}),[query]);

  useEffect(()=>{
    function onPop(){setLocation(window.location.href);setModal(null);setPalette(false);requestAnimationFrame(()=>panelRef.current?.scrollTo(0,scrollPosition.current.get(window.location.pathname)??0));}
    window.addEventListener("popstate",onPop);
    if(window.location.pathname==="/")go("/accounts",true);
    return()=>window.removeEventListener("popstate",onPop);
  },[go]);
  useEffect(()=>{
    document.documentElement.dataset.theme=theme;
    try {localStorage.setItem("da-salon-theme",theme);}catch{}
  },[theme]);
  useEffect(()=>{
    const refresh=setInterval(()=>repo.refresh(),60_000);
    return()=>clearInterval(refresh);
  },[repo]);
  const currentTask=queue?data.tasks.find(t=>t.id===queue.ids[queue.index]):undefined;
  function showQueueTask(id:string) {
    const task=data.tasks.find(t=>t.id===id);
    if(task?.accountId)query({peek:"account:"+task.accountId,focusTask:task.id});
    else if(task)query({peek:"task:"+task.id,focusTask:task.id});
  }
  function startQueue(ids:string[]) {
    if(!ids.length){toast("There are no open tasks in this queue.");return;}
    setQueue({ids,index:0});showQueueTask(ids[0]);
  }
  function bumpQueue(done:boolean) {
    if(!queue||!currentTask)return;
    if(done&&!run(()=>repo.saveTask({title:currentTask.title,status:"Done"},currentTask.id),"Task complete."))return;
    if(queue.index>=queue.ids.length-1){setQueue(null);query({peek:undefined,focusTask:undefined});toast("Queue finished.");return;}
    setQueue({...queue,index:queue.index+1});showQueueTask(queue.ids[queue.index+1]);
  }
  function changeUser(id:string) {
    run(()=>repo.switchUser(id));
    setQueue(null);setModal(null);setPalette(false);go("/accounts");
  }
  const myTasks=data.tasks.filter(t=>t.assigneeId===data.user.id&&isOpen(t.status));
  const reminderTasks=myTasks.filter(t=>t.dueAt&&t.reminderMinutesBefore!==undefined&&Date.parse(t.dueAt)-t.reminderMinutesBefore*60_000<=Date.now());
  const today=localDate(Date.now(),data.timezone);
  const dueCount=myTasks.filter(t=>t.dueAt&&localDate(t.dueAt,data.timezone)<=today).length;
  const currentCountry=data.countries.find(c=>c.id===data.user.countryId);
  const activeNav=navigation.find(n=>n.path==="/"+root);
  const scopedPeek=peekKind==="account"?data.accounts.find(a=>a.id===peekId):undefined;
  const notePeek=peekKind==="note"?data.notes.find(n=>n.id===peekId):undefined;
  const contactPeek=peekKind==="contact"?data.contacts.find(c=>c.id===peekId):undefined;
  const taskPeek=peekKind==="task"?data.tasks.find(t=>t.id===peekId):undefined;
  const peekPage=scopedPeek?accountsRoute(scopedPeek.id):notePeek?"/notes/"+notePeek.id:contactPeek?"/contacts/"+contactPeek.id:undefined;
  const context={repo,data,href,go,query,open:setModal,close,toast,run,peek};
  return <WorkspaceContext.Provider value={context}>
    <Keyboard palette={palette} setPalette={setPalette} modal={modal} drawer={drawer} setDrawer={setDrawer} accountId={account?.id??scopedPeek?.id}
      queueActive={!!currentTask} bump={bumpQueue} toggleSplit={()=>setSplit(x=>!x)}/>
    <div className="ds-shell">
      {drawer&&<button className="mobile-scrim" aria-label="Close navigation" onClick={()=>setDrawer(false)}/>}
      <aside className={"ds-sidebar "+(drawer?"show":"")} aria-label="Workspace navigation">
        <div className="workspace-brand"><span className="brand-symbol"><Scissors size={19}/></span><div><strong>da Salon</strong><small>Console · {currentCountry?.name??"All countries"}</small></div><button className="nk-btn ghost small icon-btn mobile-only" onClick={()=>setDrawer(false)} aria-label="Close navigation"><X size={18}/></button></div>
        <div className="sidebar-body">
          <button className="sidebar-search" onClick={()=>setPalette(true)}><Search size={17}/><span>Search workspace</span><kbd>⌘ K</kbd></button>
          <div className="sidebar-label">Workspace</div>
          <nav>{navigation.map(({title,path,icon:Icon})=><button className={"sidebar-item "+(activeNav?.path===path?"active":"")} key={path} onClick={()=>{go(path);setDrawer(false);}} aria-current={activeNav?.path===path?"page":undefined}>
            <Icon size={17}/><span>{title}</span>{title==="My tasks"&&dueCount>0&&<small className="nav-count">{dueCount}</small>}
          </button>)}</nav>
          <div className="sidebar-label">Favorites</div>
          {data.preferences.favorites.length?data.preferences.favorites.map(id=>{
            const a=data.accounts.find(x=>x.id===id);
            return a&&<button key={id} className="sidebar-item" draggable onDragStart={e=>e.dataTransfer.setData("text/plain",id)} onDragOver={e=>e.preventDefault()}
              onDrop={e=>{e.preventDefault();const from=e.dataTransfer.getData("text/plain");const list=[...data.preferences.favorites];if(!list.includes(from)||from===id)return;list.splice(list.indexOf(from),1);list.splice(list.indexOf(id),0,from);repo.setPreferences({favorites:list});}}
              onClick={()=>go(accountsRoute(id))}><Star size={15}/><span>{a.name}</span></button>;
          }):<span className="sidebar-empty">Star an account to pin it here.</span>}
          <div className="sidebar-label">Saved views</div>
          {[{id:"attention",name:"Needs attention"},{id:"not-visited",name:"Not visited 30 days"},{id:"prospects",name:"Prospects in my pincodes"},{id:"onboarded",name:"Onboarded, not active"},{id:"recent",name:"Recently changed"},...data.views].map(v=><button key={v.id} className={"sidebar-item saved "+(href.searchParams.get("view")===v.id&&root==="accounts"&&!recordId?"active":"")}
              onClick={()=>go("/accounts?view="+encodeURIComponent(v.id))}><Settings2 size={14}/><span>{v.name}</span></button>)}
          <button className="sidebar-label sidebar-later" aria-expanded={later} onClick={()=>setLater(x=>!x)}>Coming later <ChevronDown size={13}/></button>
          {later&&upcoming.map(([id,title])=><button key={id} className="sidebar-item upcoming" onClick={()=>go("/later/"+id)}>{title}</button>)}
        </div>
        <footer className="sidebar-footer">
          <div className="sidebar-tools"><button className="nk-btn ghost small" onClick={()=>setModal({kind:"settings"})}><Settings2 size={15}/> Settings</button><button className="nk-btn ghost small icon-btn" title={"Switch to "+(theme==="dark"?"light":"dark")+" theme"} aria-label="Toggle theme" onClick={()=>setTheme(x=>x==="dark"?"light":"dark")}>{theme==="dark"?<Sun size={17}/>:<Moon size={17}/>}</button></div>
          <div className="role-switch"><span className="nk-avatar purple">{abbrev(data.user.name)}</span><div><strong>{data.user.name}</strong><small>{roleNames[data.user.role]} · Demo</small></div><ChevronDown size={15}/>
            <select value={data.user.id} aria-label="Switch demo role" onChange={e=>changeUser(e.target.value)}>
              {Object.entries(roleNames).map(([role,label])=><optgroup key={role} label={label}>{repo.personas().filter(u=>u.role===role).map(u=><option key={u.id} value={u.id}>{label} · {u.name}{u.countryId?" · "+u.countryId:""}</option>)}</optgroup>)}
            </select>
          </div>
        </footer>
      </aside>
      <div className="main-area">
        <header className="console-topbar">
          <div className="ds-inline breadcrumb">
            <button className="nk-btn ghost small icon-btn mobile-only" onClick={()=>setDrawer(true)} aria-label="Open navigation"><Menu size={19}/></button>
            <Globe2 size={15} className="desktop-only"/><span className="desktop-only">Workspace</span><span className="desktop-only">/</span>
            {activeNav?<button className="text-button" onClick={()=>go(activeNav.path)}>{activeNav.title}</button>:<span>Coming later</span>}
            {account&&<><span>/</span><strong>{account.name}</strong></>}
          </div>
          <div className="ds-inline">
            {account&&<RecordNavigation accountId={account.id} tab={tab}/>}
            {account&&!data.preferences.rail&&<button className="nk-btn ghost small icon-btn" aria-label="Show related details" onClick={()=>repo.setPreferences({rail:true})}><PanelRight size={16}/></button>}
            <div className="db-tool"><button className="nk-btn ghost small icon-btn notification" aria-label="Task reminders" aria-expanded={reminders} onClick={()=>setReminders(x=>!x)}><Bell size={17}/>{reminderTasks.length>0&&<i/>}</button>
            {reminders&&<div className="ds-pop reminders"><strong>Task reminders</strong>{reminderTasks.length?reminderTasks.slice(0,9).map(t=><button className="nk-btn ghost small" key={t.id} onClick={()=>{setReminders(false);setModal({kind:"task",id:t.id});}}>{t.title}</button>):<span className="meta">You’re caught up.</span>}</div>}</div>
            <button className="nk-btn ghost small icon-btn desktop-only" aria-label="Keyboard shortcuts" onClick={()=>setModal({kind:"shortcuts"})}><CircleHelp size={17}/></button>
          </div>
        </header>
        {repo.error&&<div className="storage-banner" role="status">{repo.error}</div>}
        <div className="workspace-scroll" ref={panelRef}>
          {account?split?<div className="split-layout"><SplitList accountId={account.id} tab={tab}/><AccountRecord key={account.id} account={account} tab={accountTabs.includes(tab as typeof accountTabs[number])?tab:"overview"} split toggleSplit={()=>setSplit(false)}/></div>:
            <AccountRecord key={account.id} account={account} tab={accountTabs.includes(tab as typeof accountTabs[number])?tab:"overview"} toggleSplit={()=>setSplit(true)}/>:
            root==="accounts"?recordId?<Empty title="Account unavailable" detail="This record may be outside your current role’s scope." action={()=>go("/accounts")} label="Back to accounts"/>:<AccountsPage key={data.user.id}/>:
            root==="tasks"?<TaskList key={data.user.id} queue={{current:currentTask?.id,start:startQueue}}/>:
            root==="contacts"?recordId?<ScopedContent kind="contact" id={recordId}/>:<ContactsList/>:
            root==="notes"?recordId?<ScopedContent kind="note" id={recordId}/>:<NotesList/>:
            root==="visits"?<VisitList/>:
            root==="later"?<div className="ds-page"><Empty title={(upcoming.find(([id])=>id===recordId)?.[1]??"This workspace")+" is coming later"} action={()=>go("/accounts")} label="Back to accounts"/></div>:
            <Empty title="Page unavailable" action={()=>go("/accounts")} label="Back to accounts"/>}
        </div>
      </div>
      <nav className="mobile-tabs" aria-label="Mobile navigation">
        {[{label:"Today",path:"/tasks?scope=mine",icon:CalendarDays},{label:"Accounts",path:"/accounts",icon:Building2},{label:"Tasks",path:"/tasks",icon:ClipboardList},{label:"Notes",path:"/notes",icon:FileText}].map(({label,path,icon:Icon})=><button key={label} onClick={()=>go(path)} className={href.pathname+href.search===path?"active":""}><Icon size={18}/>{label}</button>)}
        <button onClick={()=>setDrawer(true)}><Menu size={18}/>More</button>
      </nav>
    </div>
    {peekParam&&<aside className="record-peek" aria-label="Quick view">
      <header className="peek-header"><button className="nk-btn ghost small icon-btn" aria-label="Close quick view" onClick={()=>{setQueue(null);query({peek:undefined,focusTask:undefined});}}><ChevronsRight size={20}/></button><span>{currentTask&&queue?"Task queue · "+(queue.index+1)+" of "+queue.ids.length:"Quick view"}</span>
      {peekPage&&<button className="nk-btn secondary small" onClick={()=>go(peekPage)}>Open as page <ArrowUpRight size={14}/></button>}</header>
      {currentTask&&queue&&<div className="queue-bar"><div><strong>{currentTask.title}</strong><small>⌘ / Ctrl Enter to complete · S to skip</small></div><button className="nk-btn ghost small" onClick={()=>bumpQueue(false)}>Skip</button><button className="nk-btn primary small" onClick={()=>bumpQueue(true)}>Done & next</button></div>}
      <div className="peek-scroll">{scopedPeek?<AccountRecord key={scopedPeek.id} account={scopedPeek} compact/>:notePeek?<NoteDocument key={notePeek.id} note={notePeek} compact/>:contactPeek?<ContactDocument key={contactPeek.id} contact={contactPeek} compact/>:taskPeek?<div className="peek-task"><h2>{taskPeek.title}</h2><TaskLine task={taskPeek}/><p>{taskPeek.description}</p></div>:<Empty title="Record unavailable"/>}</div>
    </aside>}
    {modal&&<ModalDialog key={[modal.kind,modal.id,modal.accountId,modal.action,modal.type].join("|")} modal={modal}/>}
    {palette&&<CommandPalette onClose={()=>setPalette(false)} onSwitch={()=>{setPalette(false);setDrawer(true);requestAnimationFrame(()=>document.querySelector<HTMLSelectElement>("[aria-label='Switch demo role']")?.focus());}}/>}
    {message&&<div className={"ds-toast "+(modal?"on-modal":"")} role="status"><span>{message}</span><button className="nk-btn ghost small icon-btn" aria-label="Dismiss notification" onClick={()=>setMessage("")}><X size={15}/></button></div>}
  </WorkspaceContext.Provider>;
}

function ScopedContent({kind,id}:{kind:"note"|"contact";id:string}) {
  const {data,go}=useConsole();
  if(kind==="note") {const note=data.notes.find(x=>x.id===id);if(note)return <NoteDocument key={id} note={note}/>;}
  else {const contact=data.contacts.find(x=>x.id===id);if(contact)return <ContactDocument key={id} contact={contact}/>;}
  return <Empty title="Record unavailable" detail="This record may be outside your current role’s scope." label={"Back to "+kind+"s"} action={()=>go("/"+kind+"s")}/>;
}
function RecordNavigation({accountId,tab}:{accountId:string;tab:string}) {
  const {go}=useConsole();
  const accounts=useAccountList();
  const i=accounts.findIndex(a=>a.id===accountId);
  return <div className="ds-inline desktop-only"><button className="nk-btn ghost small icon-btn" disabled={i<=0} onClick={()=>go(accountsRoute(accounts[i-1].id,tab))} aria-label="Previous account"><ArrowUp size={16}/></button><button className="nk-btn ghost small icon-btn" disabled={i<0||i+1>=accounts.length} onClick={()=>go(accountsRoute(accounts[i+1].id,tab))} aria-label="Next account"><ArrowDown size={16}/></button></div>;
}
function SplitList({accountId,tab}:{accountId:string;tab:string}) {
  const {href,go}=useConsole();
  const records=useAccountList();
  return <aside className="split-list"><button className="nk-btn ghost small" onClick={()=>go(href.searchParams.get("from")??"/accounts")}><ArrowLeft size={14}/> Accounts</button>
    {records.map(a=><button className={"split-item "+(a.id===accountId?"active":"")} key={a.id} onClick={()=>go(accountsRoute(a.id,tab))}><strong>{a.name}</strong><small>{a.city} · {a.stage}</small></button>)}</aside>;
}
function Keyboard({palette,setPalette,modal,drawer,setDrawer,accountId,queueActive,bump,toggleSplit}:{
  palette:boolean;setPalette:(v:boolean)=>void;modal:Modal|null;drawer:boolean;setDrawer:(v:boolean)=>void;accountId?:string;
  queueActive:boolean;bump:(value:boolean)=>void;toggleSplit:()=>void;
}) {
  const {data,href,repo,go,open,query}=useConsole();
  const list=useAccountList();
  const prefix=useRef(0);
  const fn=useRef<(e:KeyboardEvent)=>void>(()=>{});
  useEffect(()=>{fn.current=e=>{
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"&&!modal){e.preventDefault();setPalette(!palette);return;}
    if(palette||modal)return;
    if(queueActive&&(e.metaKey||e.ctrlKey)&&e.key==="Enter"){e.preventDefault();bump(true);return;}
    if(e.key==="Escape"){if(href.searchParams.has("peek"))query({peek:undefined,focusTask:undefined});else if(drawer)setDrawer(false);return;}
    if(e.target instanceof HTMLElement&&(e.target.isContentEditable||e.target.matches("input, textarea, select")))return;
    const key=e.key.toLowerCase();
    if((e.metaKey||e.ctrlKey)&&e.shiftKey&&(e.code==="Backslash"||e.key==="|")&&accountId){e.preventDefault();toggleSplit();return;}
    if(e.metaKey||e.ctrlKey||e.altKey)return;
    if(queueActive&&key==="s"){e.preventDefault();bump(false);return;}
    if(key==="g"){prefix.current=Date.now();return;}
    if(Date.now()-prefix.current<900){
      prefix.current=0;
      const destination:Record<string,string>={a:"/accounts",t:"/tasks",n:"/notes",c:"/contacts"};
      if(destination[key]){go(destination[key]);return;}
    }
    if(key==="?"){open({kind:"shortcuts"});return;}
    if(!accountId)return;
    if(["n","t","v"].includes(key)){open({kind:key==="n"?"note":key==="t"?"task":"visit",accountId,action:key==="v"?"log":undefined});return;}
    if(key==="]"){repo.setPreferences({rail:!data.preferences.rail});return;}
    if(/^[1-6]$/.test(key)){go(accountsRoute(accountId,accountTabs[Number(key)-1]));return;}
    if(key==="j"||key==="k"){
      const index=list.findIndex(a=>a.id===accountId);
      const next=list[index+(key==="j"?1:-1)];
      if(next){if(href.searchParams.has("peek"))query({peek:"account:"+next.id});else go(accountsRoute(next.id,href.pathname.split("/")[3]));}
    }
  };});
  useEffect(()=>{const listener=(e:KeyboardEvent)=>fn.current(e);window.addEventListener("keydown",listener);return()=>window.removeEventListener("keydown",listener);},[]);
  return null;
}
type SearchEntry={id:string;kind:Entity|"action";title:string;meta?:string;run:()=>void;peek?:()=>void};
function CommandPalette({onClose,onSwitch}:{onClose:()=>void;onSwitch:()=>void}) {
  const {data,go,open,peek}=useConsole();
  const [search,setSearch]=useState("");
  const [selected,setSelected]=useState(0);
  const [recents]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem("da-salon-recent")??"[]");}catch{return [];}});
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const dialog=ref.current;dialog?.showModal();return()=>dialog?.close();},[]);
  const q=search.trim().toLowerCase();
  const matches=(...values:(string|undefined)[])=>values.some(v=>v?.toLowerCase().includes(q));
  const entities:SearchEntry[]=[
    ...data.accounts.filter(a=>matches(a.name,a.city,a.pincode,a.website,a.instagram,...a.phones.map(p=>p.e164))).slice(0,8).map(a=>({id:a.id,kind:"account" as const,title:a.name,meta:a.city+" · "+a.stage,run:()=>go(accountsRoute(a.id)),peek:()=>peek("account",a.id)})),
    ...data.contacts.filter(c=>matches(c.name,c.email,...c.phones.map(p=>p.e164))).slice(0,5).map(c=>({id:c.id,kind:"contact" as const,title:c.name,meta:"Contact",run:()=>go("/contacts/"+c.id),peek:()=>peek("contact",c.id)})),
    ...data.notes.filter(n=>matches(n.title,n.bodyText)).slice(0,5).map(n=>({id:n.id,kind:"note" as const,title:n.title,meta:n.type,run:()=>go("/notes/"+n.id),peek:()=>peek("note",n.id)})),
    ...data.tasks.filter(t=>matches(t.title)).slice(0,5).map(t=>({id:t.id,kind:"task" as const,title:t.title,meta:t.status,run:()=>open({kind:"task",id:t.id}),peek:()=>peek("task",t.id)})),
  ];
  const quick:SearchEntry[]=[
    {id:"new-task",kind:"action",title:"New task",run:()=>open({kind:"task"})},
    {id:"overdue",kind:"action",title:"Go to my overdue tasks",run:()=>go("/tasks?scope=mine&group=due")},
    {id:"role",kind:"action",title:"Switch role",run:onSwitch},
    {id:"shortcuts",kind:"action",title:"Keyboard shortcuts",run:()=>open({kind:"shortcuts"})},
    ...data.accounts.filter(a=>q.includes("new task for")&&matchesAccount(q,a.name)).slice(0,4).map(a=>({id:"task-"+a.id,kind:"action" as const,title:"New task for "+a.name,run:()=>open({kind:"task",accountId:a.id})})),
  ].filter(e=>matches(e.title)||e.title.toLowerCase().startsWith(q)) as SearchEntry[];
  const recentEntries=q?[]:recents.flatMap(id=>{
    const a=data.accounts.find(a=>a.id===id);return a?[{id:a.id,kind:"account" as const,title:a.name,meta:"Recent account",run:()=>go(accountsRoute(a.id)),peek:()=>peek("account",a.id)}]:[];
  });
  const groups=[["Recent",recentEntries],["Accounts",entities.filter(e=>e.kind==="account").slice(0,q?8:4)],["Contacts",q?entities.filter(e=>e.kind==="contact"):[]],["Notes",q?entities.filter(e=>e.kind==="note"):[]],["Tasks",q?entities.filter(e=>e.kind==="task"):[]],["Actions",quick]] as const;
  const entries=groups.flatMap(([,entries])=>entries);
  const perform=(entry:SearchEntry,side=false)=>{
    if(entry.kind==="account")try{localStorage.setItem("da-salon-recent",JSON.stringify([entry.id,...recents.filter(id=>id!==entry.id)].slice(0,5)));}catch{}
    onClose(); if(side&&entry.peek)entry.peek();else entry.run();
  };
  let index=-1;
  return <dialog className="ds-dialog command-dialog" aria-label="Search workspace" ref={ref} onCancel={e=>{e.preventDefault();onClose();}}>
    <label className="palette-search"><Search size={19}/><input autoFocus value={search} onChange={e=>{setSearch(e.target.value);setSelected(0);}} aria-label="Search accounts, contacts, notes or tasks" placeholder="Search accounts, contacts, notes or tasks" onKeyDown={e=>{
      if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();const n=(selected+(e.key==="ArrowDown"?1:-1)+entries.length)%Math.max(1,entries.length);setSelected(n);requestAnimationFrame(()=>ref.current?.querySelector("[data-selected='yes']")?.scrollIntoView({block:"nearest"}));}
      if(e.key==="Enter"&&entries[selected]){e.preventDefault();perform(entries[selected],e.metaKey||e.ctrlKey);}
    }}/><button className="nk-btn ghost small icon-btn" aria-label="Close search" onClick={onClose}><X size={16}/></button></label>
    <div className="palette-items">{!entries.length&&<Empty title="No matching records"/>}{groups.map(([name,items])=>items.length>0&&<section key={name}><h3>{name}</h3>{items.map(entry=>{
      index++;const active=index===selected;const Icon=entry.kind==="action"?ArrowRight:entityIcons[entry.kind];
      return <button className={"palette-item "+(active?"active":"")} data-selected={active?"yes":"no"} key={entry.id} onClick={()=>perform(entry)}><Icon size={16}/><span>{entry.title}</span>{entry.meta&&<small>{entry.meta}</small>}</button>;
    })}</section>)}</div>
    <footer><span>↑ ↓ Navigate</span><span>↵ Open</span><span>⌘ ↵ Quick view</span><span>Esc Close</span></footer>
  </dialog>;
}
function matchesAccount(q:string,name:string) {
  const tail=q.split("new task for")[1]?.trim();
  return !tail||name.toLowerCase().includes(tail);
}
