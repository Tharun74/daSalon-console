"use client";

import { ActionMenu, ActionMenuItem, Button, FilterPicker } from "./ui";
import { Sortable, SortableContent, SortableItem, SortableItemHandle } from "@/vendor/dice-ui/ui/sortable";
import { CommandStack, CommandStackEmpty, CommandStackGroup, CommandStackInput, CommandStackItem, CommandStackList } from "@/vendor/dice-ui/ui/command-stack";
import { Dialog, DialogContent, DialogTitle } from "@/vendor/dice-ui/ui/dialog";
import { Skeleton } from "@/vendor/dice-ui/ui/skeleton";
import { Kbd } from "@/vendor/dice-ui/ui/kbd";
import { SkipNav, MAIN_CONTENT_ID } from "@/vendor/dice-ui/components/skip-nav";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, GripVertical, ArrowUp, ArrowUpRight, Bell, Building2, CalendarDays, ChevronDown, ChevronsRight, CircleHelp, ClipboardList, FileText, Globe2, Menu, Moon, PanelRight, Scissors, Search, Settings2, Star, Sun, UsersRound, X } from "lucide-react";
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
import { Empty, Tag, WorkspaceContext, InitialsAvatar, accountsRoute, entityIcons, useConsole, type Modal } from "./shared";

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
  if(error)return <div className="loading-shell"><strong>Console couldn’t open</strong><span>{error}</span><Button className="ds-button secondary" onClick={()=>window.location.reload()}>Try again</Button></div>;
  if(!repo)return <div className="loading-shell" aria-busy="true"><span className="brand-symbol"><Scissors size={19}/></span><strong>da Salon Console</strong><div className="skeleton-lines">{Array.from({length:6},(_,i)=><Skeleton key={i}/>)}</div></div>;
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
      setDrawer(false);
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
      <SkipNav/>
      {drawer&&<button className="mobile-scrim" aria-label="Close navigation" onClick={()=>setDrawer(false)}/>}
      <aside className={"ds-sidebar "+(drawer?"show":"")} aria-label="Workspace navigation">
        <div className="workspace-brand"><span className="brand-symbol"><Scissors size={19}/></span><div><strong>da Salon</strong><small>Console · {currentCountry?.name??"All countries"}</small></div><Button className="ds-button ghost small icon-btn mobile-only" onClick={()=>setDrawer(false)} aria-label="Close navigation"><X size={18}/></Button></div>
        <div className="sidebar-body">
          <button className="sidebar-search" onClick={()=>setPalette(true)}><Search size={17}/><span>Search workspace</span><Kbd>⌘ K</Kbd></button>
          <div className="sidebar-label">Workspace</div>
          <nav>{navigation.map(({title,path,icon:Icon})=><button className={"sidebar-item "+(activeNav?.path===path?"active":"")} key={path} onClick={()=>{go(path);setDrawer(false);}} aria-current={activeNav?.path===path?"page":undefined}>
            <Icon size={17}/><span>{title}</span>{title==="My tasks"&&dueCount>0&&<small className="nav-count">{dueCount}</small>}
          </button>)}</nav>
          <div className="sidebar-label">Favorites</div>
          {data.preferences.favorites.length ? <Sortable value={data.preferences.favorites} orientation="vertical"
            getItemLabel={id => data.accounts.find(account => account.id === id)?.name ?? id}
            onValueChange={favorites => repo.setPreferences({favorites})}>
            <SortableContent aria-label="Favorites">
              {data.preferences.favorites.map((id,index) => {
                const account = data.accounts.find(record => record.id === id);
                if (!account) return null;
                return <SortableItem key={id} value={id} className="favorite-item">
                  <button className="sidebar-item" onClick={() => go(accountsRoute(id))}><Star size={15}/><span>{account.name}</span></button>
                  <SortableItemHandle type="button" aria-label={"Reorder " + account.name} aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" onKeyDown={event => {
                    if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
                    event.preventDefault();
                    const favorites = [...data.preferences.favorites];
                    const target = index + (event.key === "ArrowUp" ? -1 : 1);
                    if (target < 0 || target >= favorites.length) return;
                    favorites.splice(index,1);
                    favorites.splice(target,0,id);
                    repo.setPreferences({favorites});
                    toast("Favorite moved.");
                  }}><GripVertical size={14}/></SortableItemHandle>
                </SortableItem>;
              })}
            </SortableContent>
          </Sortable> : <span className="sidebar-empty">Star an account to pin it here.</span>}
          <div className="sidebar-label">Saved views</div>
          {[{id:"attention",name:"Needs attention"},{id:"not-visited",name:"Not visited 30 days"},{id:"prospects",name:"Prospects in my pincodes"},{id:"onboarded",name:"Onboarded, not active"},{id:"recent",name:"Recently changed"},...data.views].map(v=><button key={v.id} className={"sidebar-item saved "+(href.searchParams.get("view")===v.id&&root==="accounts"&&!recordId?"active":"")}
              onClick={()=>go("/accounts?view="+encodeURIComponent(v.id))}><Settings2 size={14}/><span>{v.name}</span></button>)}
          <button className="sidebar-label sidebar-later" aria-expanded={later} onClick={()=>setLater(x=>!x)}>Coming later <ChevronDown size={13}/></button>
          {later&&upcoming.map(([id,title])=><button key={id} className="sidebar-item upcoming" onClick={()=>go("/later/"+id)}>{title}</button>)}
        </div>
        <footer className="sidebar-footer">
          <div className="sidebar-tools"><Button className="ds-button ghost small" onClick={()=>setModal({kind:"settings"})}><Settings2 size={15}/> Settings</Button><Button className="ds-button ghost small icon-btn" title={"Switch to "+(theme==="dark"?"light":"dark")+" theme"} aria-label="Toggle theme" onClick={()=>setTheme(x=>x==="dark"?"light":"dark")}>{theme==="dark"?<Sun size={17}/>:<Moon size={17}/>}</Button></div>
          <FilterPicker label="Switch demo role" value={data.user.id} onChange={id => { if (id) changeUser(id); }}
            triggerClassName="role-switch" triggerContent={<>
              <InitialsAvatar name={data.user.name}/>
              <span className="role-current"><strong>{data.user.name}</strong><small>{roleNames[data.user.role]} · Demo</small></span><ChevronDown size={15}/>
            </>} options={repo.personas().map(user => ({id:user.id,name:roleNames[user.role] + " · " + user.name + (user.countryId ? " · "+user.countryId : "")}))}/>

        </footer>
      </aside>
      <div className="main-area">
        <header className="console-topbar">
          <div className="ds-inline breadcrumb">
            <Button className="ds-button ghost small icon-btn mobile-only" onClick={()=>setDrawer(true)} aria-label="Open navigation"><Menu size={19}/></Button>
            <Globe2 size={15} className="desktop-only"/><span className="desktop-only">Workspace</span><span className="desktop-only">/</span>
            {activeNav?<button className="text-button" onClick={()=>go(activeNav.path)}>{activeNav.title}</button>:<span>Coming later</span>}
            {account&&<><span>/</span><strong>{account.name}</strong></>}
          </div>
          <div className="ds-inline">
            {account&&<RecordNavigation accountId={account.id} tab={tab}/>}
            {account&&!data.preferences.rail&&<Button className="ds-button ghost small icon-btn" aria-label="Show related details" onClick={()=>repo.setPreferences({rail:true})}><PanelRight size={16}/></Button>}
            <ActionMenu trigger={<Button type="button" className="ds-button ghost small icon-btn notification" aria-label="Task reminders"><Bell size={17}/>{reminderTasks.length > 0 && <i/>}</Button>}>
              <strong>Task reminders</strong>
              {reminderTasks.length ? reminderTasks.slice(0,9).map(task =>
                <ActionMenuItem key={task.id} onClick={() => setModal({kind:"task",id:task.id})}>{task.title}</ActionMenuItem>
              ) : <span className="meta">You’re caught up.</span>}
            </ActionMenu>
            <Button className="ds-button ghost small icon-btn desktop-only" aria-label="Keyboard shortcuts" onClick={()=>setModal({kind:"shortcuts"})}><CircleHelp size={17}/></Button>
          </div>
        </header>
        {repo.error&&<div className="storage-banner" role="status">{repo.error}</div>}
        <div className="workspace-scroll" id={MAIN_CONTENT_ID} ref={panelRef}>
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
      <header className="peek-header"><Button className="ds-button ghost small icon-btn" aria-label="Close quick view" onClick={()=>{setQueue(null);query({peek:undefined,focusTask:undefined});}}><ChevronsRight size={20}/></Button><span>{currentTask&&queue?"Task queue · "+(queue.index+1)+" of "+queue.ids.length:"Quick view"}</span>
      {peekPage&&<Button className="ds-button secondary small" onClick={()=>go(peekPage)}>Open as page <ArrowUpRight size={14}/></Button>}</header>
      {currentTask&&queue&&<div className="queue-bar"><div><strong>{currentTask.title}</strong><small>⌘ / Ctrl Enter to complete · S to skip</small></div><Button className="ds-button ghost small" onClick={()=>bumpQueue(false)}>Skip</Button><Button className="ds-button primary small" onClick={()=>bumpQueue(true)}>Done & next</Button></div>}
      <div className="peek-scroll">{scopedPeek?<AccountRecord key={scopedPeek.id} account={scopedPeek} compact/>:notePeek?<NoteDocument key={notePeek.id} note={notePeek} compact/>:contactPeek?<ContactDocument key={contactPeek.id} contact={contactPeek} compact/>:taskPeek?<div className="peek-task"><h2>{taskPeek.title}</h2><TaskLine task={taskPeek}/><p>{taskPeek.description}</p></div>:<Empty title="Record unavailable"/>}</div>
    </aside>}
    {modal&&<ModalDialog key={[modal.kind,modal.id,modal.accountId,modal.action,modal.type].join("|")} modal={modal}/>}
    {palette&&<CommandPalette onClose={()=>setPalette(false)} onSwitch={()=>{setPalette(false);setDrawer(true);requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>("[aria-label='Switch demo role']")?.click());}}/>}
    {message&&<div className={"ds-toast "+(modal?"on-modal":"")} role="status"><span>{message}</span><Button className="ds-button ghost small icon-btn" aria-label="Dismiss notification" onClick={()=>setMessage("")}><X size={15}/></Button></div>}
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
  return <div className="ds-inline desktop-only"><Button className="ds-button ghost small icon-btn" disabled={i<=0} onClick={()=>go(accountsRoute(accounts[i-1].id,tab))} aria-label="Previous account"><ArrowUp size={16}/></Button><Button className="ds-button ghost small icon-btn" disabled={i<0||i+1>=accounts.length} onClick={()=>go(accountsRoute(accounts[i+1].id,tab))} aria-label="Next account"><ArrowDown size={16}/></Button></div>;
}
function SplitList({accountId,tab}:{accountId:string;tab:string}) {
  const {href,go}=useConsole();
  const records=useAccountList();
  return <aside className="split-list"><Button className="ds-button ghost small" onClick={()=>go(href.searchParams.get("from")??"/accounts")}><ArrowLeft size={14}/> Accounts</Button>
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
  const [recents]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem("da-salon-recent")??"[]");}catch{return [];}});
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
  return <Dialog open onOpenChange={next => { if (!next) onClose(); }}>
    <DialogContent className="ds-dialog command-dialog" showCloseButton={false}>
      <DialogTitle className="sr-only">Search workspace</DialogTitle>
      <CommandStack search={search} onSearchChange={setSearch} shouldFilter={false}
        onKeyDown={event => {
          if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) return;
          const key = event.currentTarget.querySelector('[cmdk-item][aria-selected="true"]')?.getAttribute("data-value");
          const entry = entries.find(item => item.kind + "-" + item.id === key);
          if (entry) { event.preventDefault(); perform(entry, true); }
        }}>
        <div className="palette-search"><CommandStackInput variant="line" autoFocus placeholder="Search accounts, contacts, notes or tasks"/>
          <Button type="button" className="ds-button ghost small icon-btn" aria-label="Close search" onClick={onClose}><X size={16}/></Button>
        </div>
        <CommandStackList className="palette-items">
          <CommandStackEmpty>No matching records</CommandStackEmpty>
          {groups.map(([name, items]) => items.length > 0 && <CommandStackGroup heading={name} key={name}>
            {items.map(entry => {
              const Icon = entry.kind === "action" ? ArrowRight : entityIcons[entry.kind];
              return <CommandStackItem className="palette-item" key={entry.id} value={entry.kind + "-" + entry.id} onSelect={() => perform(entry)}>
                <Icon size={16}/><span>{entry.title}</span>{entry.meta && <small>{entry.meta}</small>}
              </CommandStackItem>;
            })}
          </CommandStackGroup>)}
        </CommandStackList>
      </CommandStack>
      <footer><span><Kbd>↑</Kbd> <Kbd>↓</Kbd> Navigate</span><span><Kbd>↵</Kbd> Open</span><span><Kbd>⌘</Kbd> <Kbd>↵</Kbd> Quick view</span><span><Kbd>Esc</Kbd> Close</span></footer>
    </DialogContent>
  </Dialog>;
}
function matchesAccount(q:string,name:string) {
  const tail=q.split("new task for")[1]?.trim();
  return !tail||name.toLowerCase().includes(tail);
}
