"use client";

import { Button, ControlPopover, FilterPicker, TextInput } from "./ui";
import { Checkbox } from "@/vendor/dice-ui/ui/checkbox";

import { useState } from "react";
import type { JSONContent } from "@tiptap/core";
import { ArrowUpRight, ChevronDown, FileText, Pin, Plus } from "lucide-react";
import { type Note,noteTypes } from "@/data/model";
import { noteEditable } from "@/data/repository";
import { formatDate,parseDue } from "@/data/time";
import { CheckToggle, Due, Empty, Person, SearchBox, Tag, accountsRoute, noteOrder, useConsole } from "./shared";

function inline(nodes:JSONContent[]|undefined) {
  return nodes?.map((node,i)=>{
    const value=node.type==="hardBreak"?<br/>:node.type==="noteMention"?<span className="editor-mention">{"@"+node.attrs?.label}</span>:node.text??inline(node.content);
    return <span key={i}>{node.marks?.some(m=>m.type==="bold")?<strong>{value}</strong>:node.marks?.some(m=>m.type==="italic")?<em>{value}</em>:value}</span>;
  });
}
function itemText(node:JSONContent):string { return node.type==="noteMention"?"@"+node.attrs?.label:node.text??(node.content??[]).map(itemText).join(""); }
function Marked({value,query}:{value:string;query:string}) {
  if(!query)return value;
  const i=value.toLowerCase().indexOf(query.toLowerCase());
  return i<0?value:<>{value.slice(0,i)}<mark>{value.slice(i,i+query.length)}</mark>{value.slice(i+query.length)}</>;
}
export function NoteContent({note,controls=false}:{note:Note;controls?:boolean}) {
  const {data,repo,run}=useConsole();
  const tasks=data.tasks.filter(t=>t.sourceNoteId===note.id);
  let actionIndex=0;
  const body=(blocks?:JSONContent[]):React.ReactNode=>blocks?.map((n,i)=>{
    if(n.type==="taskList") return <ul className="ds-note-todos" key={i}>{n.content?.map((item,j)=>{
      const ordinal=actionIndex++;
      const blockId=item.attrs?.id||String(ordinal);
      const label=itemText(item);
      const task=tasks.find(t=>t.sourceBlockId===blockId);
      function addTask(){
        let title=label.trim();let dueAt:string|undefined;
        const match=title.match(/(?:^|\s)@(today|tomorrow|next\s+\w+|in\s+\d+\s+days?)(?:\s+(\d{1,2}(?::\d{2})?(?:am|pm)?))?/i);
        if(match){dueAt=parseDue(match[1]+(match[2]?" "+match[2]:""),data.timezone);title=title.replace(match[0],"").trim();}
        const person=data.users.find(u=>title.toLowerCase().includes("@"+u.name.toLowerCase()));
        if(person) title=title.replace(new RegExp("@"+person.name.replace(/[.*+?^\u0024{}()|[\]\\]/g,"\\$&"),"i"),"").trim();
        repo.makeNoteTask(note.id,title,blockId,person?.id,dueAt);
      }
      return <li key={j}>
        {task?<><CheckToggle task={task}/><span>{label}</span><Due task={task}/><Person id={task.assigneeId} short/></>:
          <><span aria-hidden="true">{item.attrs?.checked?"✓":"□"}</span><span>{label}</span>
          {controls&&noteEditable(data.user,note)&&label.trim()&&<Button className="ds-button secondary small" onClick={()=>run(addTask,"Linked task created.")}>Make task</Button>}</>}
      </li>;
    })}</ul>;
    if(n.type==="heading")return <h3 key={i}>{inline(n.content)}</h3>;
    if(n.type==="bulletList")return <ul key={i}>{body(n.content)}</ul>;
    if(n.type==="orderedList")return <ol key={i}>{body(n.content)}</ol>;
    if(n.type==="listItem")return <li key={i}>{body(n.content)}</li>;
    if(n.type==="callout")return <div className="editor-callout" key={i}>{body(n.content)}</div>;
    if(n.type==="noteToggle")return <details className="editor-toggle" key={i}><summary>Details</summary>{body(n.content)}</details>;
    if(n.type==="blockquote")return <blockquote key={i}>{body(n.content)}</blockquote>;
    if(n.type==="horizontalRule")return <hr key={i}/>;
    return <p key={i}>{inline(n.content)}</p>;
  });
  return <div className="note-body">
    {note.visitReport&&<div className="report-outline">
      <strong>{note.visitReport.kind} venue assessment</strong>
      {note.visitReport.kind==="Registered"?<ul>{Object.entries(note.visitReport.sections).map(([section,r])=><li key={section}><b>{section}</b> · {r.score}/10 {r.remarks&&<span> · {r.remarks}</span>}</li>)}</ul>:
        <p>{note.visitReport.contactName} · {note.visitReport.contactRole} · {note.visitReport.interest} interest · {note.visitReport.outcome}</p>}
    </div>}
    {body(note.body.content)}
  </div>;
}
export function NoteRow({note,search="",global=false}:{note:Note;search?:string;global?:boolean}) {
  const {data,go,peek}=useConsole();
  const taskIds=new Set(note.actionItemTaskIds);
  const tasks=data.tasks.filter(t=>taskIds.has(t.id));
  const account=data.accounts.find(a=>a.id===note.accountId);
  return <details className="note-row"><summary><span className="note-summary-line"><ChevronDown size={14} className="details-caret"/><span className="row-icon">{note.pinned?<Pin size={15}/>:<FileText size={16}/>}</span>
    <span className="note-title"><strong><Marked value={note.title} query={search}/></strong>{global&&<small>{account?.name}</small>}</span>
    <Tag>{note.type}</Tag>{tasks.length>0&&<span className="meta">{tasks.filter(t=>t.status==="Done").length}/{tasks.length} actions</span>}
    <Person id={note.authorId} short/><span className="meta">{formatDate(note.occurredAt,data.timezone)}</span>
  </span><span className="note-preview"><Marked value={note.bodyText.replaceAll("\n"," ")} query={search}/></span></summary>
    <div className="expanded-note"><NoteContent note={note} controls/><div className="ds-inline"><Button className="ds-button secondary small" onClick={()=>peek("note",note.id)}>Quick view</Button><Button className="ds-button ghost small" onClick={()=>go("/notes/"+note.id)}>Open as page <ArrowUpRight size={14}/></Button></div></div>
  </details>;
}
export function NotesList({accountId}:{accountId?:string}) {
  const {data,href,query,open}=useConsole();
  const p=href.searchParams;
  const search=p.get("noteSearch")??"";
  const type=p.get("noteType")??"";
  const grouping=p.get("noteGroup")??"month";
  const author=p.get("noteAuthor")??"";
  const from=p.get("noteFrom")??"",to=p.get("noteTo")??"";
  const onlyOpen=p.get("openActions")==="yes";
  const [limit,setLimit]=useState(80);
  const openTasks=new Set(data.tasks.filter(t=>t.status!=="Done"&&t.status!=="Cancelled").map(t=>t.id));
  const notes=data.notes.filter(n=>(!accountId||n.accountId===accountId)&&(!type||n.type===type)&&(!author||n.authorId===author)&&(!from||n.occurredAt.slice(0,10)>=from)&&(!to||n.occurredAt.slice(0,10)<=to)&&(!onlyOpen||n.actionItemTaskIds.some(id=>openTasks.has(id)))&&
    (!search||(n.title+" "+n.bodyText).toLowerCase().includes(search.toLowerCase()))).sort(noteOrder).slice(0,limit);
  const set=(key:string,value:string)=>query({[key]:value},key==="noteSearch");
  const visible=new Map<string,Note[]>();
  for(const n of notes){
    const key=n.pinned?"Pinned":grouping==="type"?n.type:grouping==="author"?data.users.find(x=>x.id===n.authorId)?.name??"Unknown":
      new Intl.DateTimeFormat("en-GB",{month:"long",year:"numeric",timeZone:data.timezone}).format(new Date(n.occurredAt));
    visible.set(key,[...(visible.get(key)??[]),n]);
  }
  return <section className={accountId?"":"ds-page"}>
    {!accountId&&<header className="page-heading"><div><div className="heading-line"><span className="page-glyph"><FileText size={22}/></span><h1>Notes</h1></div><p>Meeting notes, visit reports and action items.</p></div><Button className="ds-button primary" onClick={()=>open({kind:"note"})}><Plus size={16}/> New note</Button></header>}
    <div className="section-tools">
      <div className="db-tools"><SearchBox value={search} onChange={v=>set("noteSearch",v)} placeholder="Search notes"/>
      <FilterPicker label="Group notes" value={grouping} onChange={value => set("noteGroup",value||"month")} options={[{id:"month",name:"Group by month"},{id:"type",name:"Group by type"},{id:"author",name:"Group by author"}]}/>
      <ControlPopover trigger={<Button type="button" className="ds-button secondary small">Filters</Button>}>
        <FilterPicker label="Note type" value={type} onChange={value => set("noteType",value)} options={[{id:"",name:"All types"},...noteTypes]}/>
        <FilterPicker label="Note author" value={author} onChange={value => set("noteAuthor",value)} options={[{id:"",name:"All authors"},...data.users]}/>
        <label>From<TextInput type="date" className="ds-input" value={from} onChange={e=>set("noteFrom",e.target.value)}/></label>
        <label>To<TextInput type="date" className="ds-input" value={to} onChange={e=>set("noteTo",e.target.value)}/></label>
        <label className="ds-inline"><Checkbox checked={onlyOpen} onCheckedChange={checked => set("openActions",checked?"yes":"")}/> Open action items</label>
      </ControlPopover>
      </div>{accountId&&<Button className="ds-button secondary small" onClick={()=>open({kind:"note",accountId})}><Plus size={14}/> New note</Button>}
    </div>
    {!notes.length?<Empty title="No matching notes" detail="Try a different search or add a note."/>:[...visible].map(([title,list])=><section className="stack-section" key={title}><h3>{title}</h3>{list.map(note=><NoteRow key={note.id} note={note} search={search} global={!accountId}/>)}</section>)}
    {notes.length===limit&&<Button className="ds-button ghost small" onClick={()=>setLimit(x=>x+80)}>Show more notes</Button>}
  </section>;
}
export function NoteDocument({note,compact=false}:{note:Note;compact?:boolean}) {
  const {data,repo,go,open,run}=useConsole();
  const account=data.accounts.find(a=>a.id===note.accountId);
  const [showHistory,setShowHistory]=useState(false);
  const canEdit=noteEditable(data.user,note);
  return <article className={compact?"ds-document compact":"ds-page ds-document"}>
    <div className="page-heading"><div><div className="heading-line"><span className="page-glyph"><FileText size={20}/></span><h1>{note.title}</h1></div><p><Tag>{note.type}</Tag> <Tag>{note.visibility}</Tag></p></div>{canEdit&&<Button className="ds-button secondary" onClick={()=>open({kind:"note",id:note.id})}>Edit note</Button>}</div>
    <dl className="document-properties"><dt>Account</dt><dd><button className="text-button" onClick={()=>go(accountsRoute(note.accountId,"notes"))}>{account?.name}</button></dd><dt>Meeting date</dt><dd>{formatDate(note.occurredAt,data.timezone,true)}</dd><dt>Author</dt><dd><Person id={note.authorId}/></dd><dt>Attendees</dt><dd>{note.attendeeUserIds.map(id=><Person key={id} id={id}/>)}</dd>
    {note.outcome&&<><dt>Outcome</dt><dd>{note.outcome}</dd></>}{note.nextStepAt&&<><dt>Next step</dt><dd>{formatDate(note.nextStepAt,data.timezone,true)}</dd></>}</dl>
    <NoteContent note={note} controls/>
    <section className="stack-section"><h3>Comments</h3>{note.comments.map(c=><div className="comment-item" key={c.id}><Person id={c.by}/><span className="meta">{formatDate(c.at,data.timezone,true)}</span><p>{c.text}</p></div>)}
      <form className="inline-task" onSubmit={event=>{event.preventDefault();const value=String(new FormData(event.currentTarget).get("comment")??"");if(run(()=>repo.comment(note.id,value),"Comment added."))event.currentTarget.reset();}}><input className="ds-input" name="comment" required placeholder="Write a comment" aria-label="Comment"/><Button className="ds-button secondary small">Add comment</Button></form></section>
    {note.revisions.length>0&&<section className="stack-section"><Button className="ds-button ghost small" aria-expanded={showHistory} onClick={()=>setShowHistory(x=>!x)}>Version history · {note.revisions.length}</Button>{showHistory&&note.revisions.map((r,i)=><details key={r.at+i}><summary>{formatDate(r.at,data.timezone,true)} · {data.users.find(u=>u.id===r.by)?.name??"User"}</summary><NoteContent note={{...note,body:r.body}}/></details>)}</section>}
  </article>;
}
