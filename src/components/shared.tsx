"use client";

import { Button, TextInput } from "./ui";
import { Avatar, AvatarFallback } from "@/vendor/dice-ui/ui/avatar";
import { Badge } from "@/vendor/dice-ui/ui/badge";
import { Checkbox } from "@/vendor/dice-ui/ui/checkbox";

import { createContext, useContext } from "react";
import { ArrowUpRight, CalendarClock, ClipboardList, Copy, FileText, Mail, MessageCircle, Phone, Scissors, Search, Sparkles, UserRound, X } from "lucide-react";
import { type Account, type Contact, type Phone as PhoneEntry, type Task, type Entity } from "@/data/model";
import { type ScopedRecords, type WorkspaceRepository, taskEditable } from "@/data/repository";
import { dateGroup, dayMs, formatDate, isOpen, overdue } from "@/data/time";

export type Modal = { kind: Entity | "view" | "settings" | "shortcuts" | "bulk" | "finance" | "link" | "merge";
  id?: string; accountId?: string; action?: string; ids?: string[]; type?: string;
};
export interface ConsoleContext {
  repo: WorkspaceRepository; data: ScopedRecords; href: URL; go: (path:string,replace?:boolean)=>void;
  query: (values:Record<string,string|undefined>,replace?:boolean)=>void; open: (modal:Modal)=>void;
  close: ()=>void; toast: (message:string)=>void; run: (action:()=>unknown,message?:string)=>boolean;
  peek: (kind:Entity,id:string)=>void;
}
export const WorkspaceContext=createContext<ConsoleContext|null>(null);
export function useConsole() {
  const state=useContext(WorkspaceContext);
  if(!state) throw Error("Workspace is not ready.");
  return state;
}
export const accountsRoute = (id:string,tab?:string) => "/accounts/"+id+(tab&&tab!=="overview"?"/"+tab:"");
export const stop = (event:React.SyntheticEvent) => event.stopPropagation();
export const abbrev=(name:string)=>name.split(/\s+/).slice(0,2).map(s=>s[0]).join("").toUpperCase();
const hues:Record<string,string>={
  Prospect:"gray", Contacted:"brown", Visited:"orange", Qualified:"yellow", Onboarded:"blue", Activated:"purple", Subscribed:"green",
  "Not interested":"red","On hold":"gray",Churned:"red",Critical:"red",High:"orange",Medium:"yellow",Low:"gray",
  Unqualified:"gray",Disqualified:"red","To do":"gray","In progress":"blue",Done:"green",Cancelled:"gray",Scheduled:"blue",
  "Checked in":"yellow",Completed:"green",Missed:"red",Trial:"blue","Fee pending":"orange",Active:"green",
  Expired:"red",Exempt:"purple","Field visit":"orange","Follow-up call":"blue",Demo:"purple",Training:"green",
  "Internal review":"brown",Private:"orange", "Decision maker":"green", DND:"red",
};
export function Tag({children,tone}:{children:string;tone?:string}) {
  return <Badge className={"ds-tag "+(tone??hues[children]??"gray")} variant="secondary">{children}</Badge>;
}
export function InitialsAvatar({ name, tone = "purple", small = false }: { name: string; tone?: string; small?: boolean }) {
  return <Avatar className={"ds-avatar " + tone + (small ? " small" : "")} size={small ? "sm" : "default"} aria-hidden="true">
    <AvatarFallback>{abbrev(name)}</AvatarFallback>
  </Avatar>;
}
export function Person({id,short=false}:{id?:string;short?:boolean}) {
  const {data}=useConsole();
  const user=data.users.find(u=>u.id===id);
  if(!user) return <span className="muted">Unassigned</span>;
  return <span className="ds-person" title={user.name}><InitialsAvatar name={user.name} tone={["blue","green","purple","orange"][user.name.length%4]} small/>{!short && <span>{user.name}</span>}</span>;
}
export function VenueMark({account}:{account:Pick<Account,"venueType"|"name">}) {
  const Icon=account.venueType==="Spa"||account.venueType==="Aesthetic clinic"?Sparkles:Scissors;
  return <span className={"venue-mark tone-"+(account.name.length%4)} aria-hidden="true"><Icon size={15}/></span>;
}
export function Due({task}:{task:Pick<Task,"dueAt"|"dueHasTime"|"status"|"originalDueAt"|"completedAt">}) {
  const {data}=useConsole();
  const zone=data.timezone;
  if(task.status==="Done") return <span className="ds-due none">Done {formatDate(task.completedAt,zone)}</span>;
  if(task.status==="Cancelled") return <span className="ds-due none">Cancelled</span>;
  if(!task.dueAt) return <span className="ds-due none">No date</span>;
  if(overdue(task.dueAt)){
    const age=Math.max(0,Date.now()-Date.parse(task.originalDueAt??task.dueAt));
    const n=age>=dayMs? Math.floor(age/dayMs)+"d" : age>=3_600_000?Math.floor(age/3_600_000)+"h":"<1h";
    return <span className="ds-due overdue"><CalendarClock size={12}/>{n} overdue</span>;
  }
  const group=dateGroup(task.dueAt,zone);
  if(group==="Today"||group==="Tomorrow") return <span className={"ds-due "+(group==="Today"?"today":"")}>{group}{task.dueHasTime?" "+new Intl.DateTimeFormat("en-IN",{timeZone:zone,hour:"numeric",minute:"2-digit",hour12:true}).format(new Date(task.dueAt)):""}</span>;
  if(group==="This week") return <span className="ds-due">{new Intl.DateTimeFormat("en-GB",{timeZone:zone,weekday:"short",...(task.dueHasTime?{hour:"numeric",minute:"2-digit"}:{})}).format(new Date(task.dueAt))}</span>;
  return <span className="ds-due">{formatDate(task.dueAt,zone)}</span>;
}
export function CopyButton({value,label="Copy"}:{value:string;label?:string}) {
  const {toast}=useConsole();
  return <Button type="button" className="ds-button ghost small icon-btn" aria-label={label} title={label} onClick={async () => {
    try { await navigator.clipboard.writeText(value);toast("Copied to clipboard."); } catch { toast("Clipboard is unavailable."); }
  }}><Copy size={13}/></Button>;
}
export function ContactButtons({contact,phone,whatsapp,email,compact=false}:{
  contact?:Contact;phone?:PhoneEntry;whatsapp?:string;email?:string;compact?:boolean;
}) {
  const entry=phone??contact?.phones[0];
  const wa=whatsapp??(entry?.whatsapp?entry.e164:undefined);
  const mail=email??contact?.email;
  const dnd=contact?.dnd;
  const reason=contact?.dndReason??"This contact is marked Do Not Disturb.";
  return <span className="contact-actions">
    {entry&&(dnd?<Button className="ds-button secondary small" aria-label="Call" aria-disabled="true" title={reason}><Phone size={14}/>{!compact&&"Call"}</Button>:<a className="ds-button secondary small" aria-label="Call" href={"tel:"+entry.e164}><Phone size={14}/>{!compact&&"Call"}</a>)}
    {wa&&(dnd?<Button className="ds-button secondary small" aria-label="WhatsApp" aria-disabled="true" title={reason}><MessageCircle size={14}/>{!compact&&"WhatsApp"}</Button>:<a className="ds-button secondary small" aria-label="WhatsApp" href={"https://wa.me/"+wa.replace(/\D/g,"")} target="_blank" rel="noreferrer"><MessageCircle size={14}/>{!compact&&"WhatsApp"}</a>)}
    {mail&&<a className="ds-button secondary small" aria-label="Email" href={"mailto:"+mail}><Mail size={14}/>{!compact&&"Email"}</a>}
    {dnd&&<span className="meta">{reason}</span>}
  </span>;
}
export function Empty({title,detail,action,label="Add a record"}:{title:string;detail?:string;action?:()=>void;label?:string}) {
  return <div className="ds-empty"><ClipboardList size={24}/><strong>{title}</strong>{detail&&<span>{detail}</span>}{action&&<Button type="button" className="ds-button secondary small" onClick={action}>{label}</Button>}</div>;
}
export function SearchBox({value,onChange,placeholder="Search",label=placeholder,className=""}:{value:string;onChange:(value:string)=>void;placeholder?:string;label?:string;className?:string}) {
  return <label className={"ds-search "+className}><Search size={15}/><TextInput aria-label={label} placeholder={placeholder} value={value} className="search-input" onChange={e=>onChange(e.target.value)}/>{value&&<Button type="button" className="ds-button ghost small icon-btn" aria-label="Clear search" onClick={()=>onChange("")}><X size={13}/></Button>}</label>;
}
export function External({value}:{value:string}) {
  let host=value;
  try { const parsed=new URL(value); host=parsed.hostname.replace(/^www\./,"")+(parsed.pathname!=="/"?parsed.pathname:""); } catch {}
  return <span className="ds-inline"><a className="ds-link" href={value} target="_blank" rel="noreferrer">{host}<ArrowUpRight size={12}/></a><CopyButton value={value}/></span>;
}
export function CheckToggle({task}:{task:Task}) {
  const {repo,data,run}=useConsole();
  const hasPermission=taskEditable(data.user,task,data.users);
  return <Checkbox disabled={!hasPermission || task.status==="Cancelled"} checked={task.status==="Done"}
    aria-label={(task.status==="Done"?"Reopen ":"Complete ")+task.title} className="check-toggle"
    onCheckedChange={done => run(() => repo.saveTask({title:task.title,status:done?"Done":"To do"},task.id),done?"Task complete.":"Task reopened.")}/>;
}
export const taskOrder=(a:Task,b:Task)=>Number(isOpen(b.status))-Number(isOpen(a.status))||(a.dueAt??"\uffff").localeCompare(b.dueAt??"\uffff");
export const noteOrder=(a:{pinned:boolean;occurredAt:string},b:{pinned:boolean;occurredAt:string})=>Number(b.pinned)-Number(a.pinned)||b.occurredAt.localeCompare(a.occurredAt);
export const entityIcons={account:Scissors,task:ClipboardList,note:FileText,contact:UserRound,visit:CalendarClock};
