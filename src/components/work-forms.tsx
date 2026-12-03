"use client";

import { useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TaskListExtension from "@tiptap/extension-task-list";
import { ActionItem, Callout, NoteMention, NoteToggle, actionIds } from "./note-blocks";
import { Bold, List, ListOrdered, MapPin, Quote, SquareCheck, Type } from "lucide-react";
import type { JSONContent } from "@tiptap/core";
import {
  noteTypes, priorities, prospectiveSections, reportSections, seatSizes, setupSections, taskStatuses, taskTypes, visitPurposes,
  type Note, type VisitReport, type Contact, type Task, type Visit,
} from "@/data/model";
import { canDelete, isReport, noteEditable, taskEditable } from "@/data/repository";
import { dayMs, formatDate, localDate, localInput, parseDue, toUtc } from "@/data/time";
import { Footer, Form, Input, Row, Select, choice, many, optional, read } from "./forms";
import { Person, Tag, useConsole, type Modal } from "./shared";

function PeopleSelection({label,name,options,selected=[],wide=true}:{label:string;name:string;options:{id:string;name:string}[];selected?:string[];wide?:boolean}) {
  return <Row label={label} wide={wide}><select className="nk-select multiselect" multiple name={name} defaultValue={selected} aria-label={label}>{options.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></Row>;
}
function DatedValue(value:string,zone:string) {
  if(!value.trim())return undefined;
  try{return parseDue(value,zone);}
  catch{throw Error("Enter a date and time, or use a phrase such as tomorrow 4pm.");}
}
export function TaskForm({modal}:{modal:Modal}) {
  const {data,repo,close,toast,open}=useConsole();
  const task=data.tasks.find(t=>t.id===modal.id);
  const [accountId,setAccountId]=useState(task?.accountId??modal.accountId??"");
  if(modal.id&&!task)return <p>This task is unavailable in your scope.</p>;
  const account=data.accounts.find(a=>a.id===accountId);
  const options=data.users.filter(u=>u.id===data.user.id||
    (data.user.role!=="FIELD_EXECUTIVE"&&(["SUPER_ADMIN","ADMIN","COUNTRY_SUPPORT"].includes(data.user.role)||isReport(data.users,u.id,data.user.id))&&(!account||!u.countryId||u.countryId===account.countryId)&&(!account||!u.territoryId||u.territoryId===account.territoryId)));
  const contacts=data.contacts.filter(c=>data.links.some(l=>l.accountId===accountId&&l.contactId===c.id));
  const editable=!task||taskEditable(data.user,task,data.users);
  const due=task?.dueAt?localInput(task.dueAt,data.timezone):task?"":localDate(Date.now()+dayMs*data.preferences.dueDays,data.timezone)+"T10:00";
  if(task&&!editable)return <div className="read-only-task"><h3>{task.title}</h3><Tag>{task.status}</Tag><p>{task.description}</p><Person id={task.assigneeId}/><p>{formatDate(task.dueAt,data.timezone,true)}</p><Tag>View only</Tag></div>;
  return <Form submit={f=>{
    const recurrence=optional(f,"repeat") as "day"|"week"|"month"|undefined;
    const dueInput=read(f,"due");
    const nextStatus=choice(f,"status",taskStatuses);
    const input={title:read(f,"title"),accountId:optional(f,"account"),type:choice(f,"type",taskTypes),status:nextStatus,priority:choice(f,"priority",priorities),
      assigneeId:read(f,"assignee"),dueAt:DatedValue(dueInput,data.timezone),dueHasTime:!!dueInput&&!/^\d{4}-\d{2}-\d{2}$/.test(dueInput),description:optional(f,"description"),
      reminderMinutesBefore:optional(f,"reminder")?Number(read(f,"reminder")):undefined,
      contactIds:many(f,"contacts"),watcherIds:many(f,"watchers"),
      recurrence:recurrence?{unit:recurrence,every:Number(read(f,"every")||1)}:undefined};
    repo.saveTask(input,task?.id);close();toast(task?"Task updated.":"Task created.");
  }}>
    <div className="form-grid">
      <Row label="Title" wide><Input name="title" value={task?.title} required/></Row>
      <Row label="Account"><Select name="account" options={data.accounts} empty="Personal to-do" value={accountId} onChange={setAccountId}/></Row>
      <Row label="Assignee"><Select name="assignee" options={options} value={task?.assigneeId??data.user.id} required empty="Choose assignee"/></Row>
      <Row label="Type"><Select name="type" options={task?.systemRule?taskTypes:taskTypes.slice(0,6)} value={task?.type??"To-do"}/></Row>
      <Row label="Status"><Select name="status" options={taskStatuses} value={task?.status??"To do"}/></Row>
      <Row label="Priority"><Select name="priority" options={priorities} value={task?.priority??"Medium"}/></Row>
      <Row label="Due date or phrase"><Input name="due" value={due} placeholder="Tomorrow 4pm or 2027-01-15T10:00"/></Row>
      <Row label="Reminder (minutes before)"><Input name="reminder" type="number" min={0} max={1440} value={task?.reminderMinutesBefore??data.preferences.reminder}/></Row>
      <Row label="Repeat"><Select name="repeat" options={[{id:"day",name:"Daily"},{id:"week",name:"Weekly"},{id:"month",name:"Monthly"}]} empty="Never" value={task?.recurrence?.unit}/></Row>
      <Row label="Repeat interval"><Input name="every" type="number" min={1} max={90} value={task?.recurrence?.every??1}/></Row>
      <PeopleSelection label="Related contacts" name="contacts" options={contacts} selected={task?.contactIds}/>
      <PeopleSelection label="Watchers" name="watchers" options={options} selected={task?.watcherIds}/>
      <Row label="Description" wide><textarea name="description" className="nk-textarea" rows={3} defaultValue={task?.description}/></Row>
    </div>
    <Footer label={task?"Save task":"Create task"} extra={task&&canDelete(data.user)&&<button type="button" className="nk-btn ghost" onClick={()=>open({kind:"bulk",ids:[task.id],action:"delete-task"})}>Delete</button>}/>
  </Form>;
}

const sampleContent:Record<string,string>={"Field visit":"Visit objective\n\nObservations\n\nNext action","Follow-up call":"Reason for the call\n\nAgreed outcome","Demo":"What was demonstrated\n\nQuestions and follow-up","Training":"Topics covered\n\nNext practice task","Internal review":"Discussion\n\nDecisions and owners","Blank":""};
function docText(body:string):JSONContent {
  return {type:"doc",content:body.split("\n\n").map(text=>({type:"paragraph",content:text?[{type:"text",text}]:undefined}))};
}
function NumberControl({name,value,max,min=0}:{name:string;value?:number;max:number;min?:number}) {
  return <Input name={name} value={value??min} type="number" min={min} max={max} required/>;
}
function ReportFields({kind,report,contact}:{kind:"Registered"|"Prospective";report?:VisitReport;contact?:Contact}) {
  if(kind==="Registered"){
    const prev=report?.kind==="Registered"?report:undefined;
    return <div className="visit-assessment"><h3>Registered venue assessment</h3>
      {reportSections.map((label,i)=><div className="assessment-row" key={label}><Row label={label+" score / 10"}><NumberControl name={"score"+i} value={prev?.sections[label].score??7} max={10}/></Row><Row label="Remarks"><Input name={"remarks"+i} value={prev?.sections[label].remarks}/></Row></div>)}
      <strong>Setup checklist</strong><div className="form-grid">{setupSections.map((label,i)=><label className="ds-inline" key={label}><input type="checkbox" name={"setup"+i} defaultChecked={prev?.setupChecklist[label]??false}/>{label}</label>)}</div>
    </div>;
  }
  const prev=report?.kind==="Prospective"?report:undefined;
  return <div className="visit-assessment"><h3>Prospective venue assessment</h3><div className="form-grid">
    <Row label="Contact met"><Input name="contactMet" value={prev?.contactName??contact?.name} required/></Row>
    <Row label="Contact role"><Select name="contactRole" options={["Owner","Manager","Staff"]} value={prev?.contactRole??"Owner"}/></Row>
    <Row label="Current software"><Input name="currentSoftware" value={prev?.currentSoftware}/></Row>
    <Row label="Seat size"><Select name="seatSize" options={seatSizes} value={prev?.seatSize??"4–7"}/></Row>
    <Row label="Interest"><Select name="interest" options={["Low","Medium","High"]} value={prev?.interest??"Medium"}/></Row>
    <Row label="Onboarding outcome"><Select name="reportOutcome" options={["Onboarded","Not onboarded"]} value={prev?.outcome??"Not onboarded"}/></Row>
    <label className="ds-inline form-wide"><input type="checkbox" name="decisionMaker" defaultChecked={prev?.decisionMaker??true}/> Decision maker</label>
    {prospectiveSections.map((label,i)=><Row label={label+" need / 5"} key={label}><NumberControl name={"need"+i} value={prev?.needs[label]??3} min={1} max={5}/></Row>)}
  </div></div>;
}
function toReport(f:FormData,kind:"Registered"|"Prospective"):VisitReport {
  if(kind==="Registered")return {kind,sections:Object.fromEntries(reportSections.map((label,i)=>[label,{score:Number(read(f,"score"+i)),remarks:optional(f,"remarks"+i)}])) as Extract<VisitReport,{kind:"Registered"}>["sections"],setupChecklist:Object.fromEntries(setupSections.map((label,i)=>[label,f.has("setup"+i)]))};
  return {kind,contactName:read(f,"contactMet"),decisionMaker:f.has("decisionMaker"),contactRole:choice(f,"contactRole",["Owner","Manager","Staff"] as const),
    currentSoftware:optional(f,"currentSoftware"),seatSize:choice(f,"seatSize",seatSizes),needs:Object.fromEntries(prospectiveSections.map((label,i)=>[label,Number(read(f,"need"+i))])),
    interest:choice(f,"interest",["Low","Medium","High"] as const),outcome:choice(f,"reportOutcome",["Onboarded","Not onboarded"] as const)};
}
async function fileImages(f:FormData) {
  const images=f.getAll("photos").filter((file):file is File=>file instanceof File&&file.size>0);
  if(images.length>6||images.some(f=>f.size>2_000_000||!/^image\/(jpeg|png|webp|gif)$/.test(f.type)))throw Error("Choose up to six photos in PNG, JPEG, GIF or WebP format, up to 2 MB each.");
  return Promise.all(images.map(file=>new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(Error("Could not read the photo."));reader.readAsDataURL(file);
  })));
}

export function NoteForm({modal}:{modal:Modal}) {
  const {data,repo,open,close,go,toast}=useConsole();
  const note=data.notes.find(n=>n.id===modal.id);
  const visit=data.visits.find(v=>v.id===modal.type);
  const [accountId,setAccountId]=useState(note?.accountId??modal.accountId??visit?.accountId??"");
  const [kind,setKind]=useState<Note["type"]>(note?.type??(modal.action==="complete-visit"?"Field visit":"Blank"));
  const account=data.accounts.find(a=>a.id===accountId);
  const contacts=data.contacts.filter(c=>data.links.some(l=>l.contactId===c.id&&l.accountId===accountId));
  const defaultReport=note?.visitReport?.kind??(account&&["Onboarded","Activated","Subscribed"].includes(account.stage)?"Registered":"Prospective");
  const [reportOverride,setReportOverride]=useState<"Registered"|"Prospective"|null>(null);
  const reportKind=reportOverride??defaultReport;
  const [commands,setCommands]=useState(false);
  const [mentionType,setMentionType]=useState<"person"|"contact"|"account"|"date"|null>(null);
  const editor=useEditor({extensions:[StarterKit,TaskListExtension,ActionItem,Callout,NoteToggle,NoteMention],content:note?actionIds(note.body,true):docText(sampleContent[kind]),immediatelyRender:false,
    editorProps:{attributes:{"aria-label":"Note content","role":"textbox","aria-multiline":"true"},handleKeyDown:(_view,event)=>{
      if(event.key==="/"&&!event.ctrlKey&&!event.metaKey){setCommands(true);return true;}
      return false;
    }}});
  if(note && !noteEditable(data.user,note))return <p>This note is read-only for your role.</p>;
  if(modal.id&&!note)return <p>This note is unavailable in your scope.</p>;
  return <Form submit={async f=>{
    const photos=visit?await fileImages(f):[];
    const value=actionIds(editor?.getJSON()??docText(""));
    const scoped=accountId||read(f,"account");
    const linked=visit?.id;
    const saved=repo.saveNote({
      title:read(f,"title"),type:kind,accountId:scoped,body:value,bodyText:editor?.getText()??"",
      occurredAt:toUtc(read(f,"occurredAt"),data.timezone)!,contactIds:many(f,"contacts"),attendeeUserIds:many(f,"attendees"),
      visibility:linked?"Team":choice(f,"visibility",["Team","Private"] as const),pinned:f.has("pinned"),
      outcome:optional(f,"outcome"),nextStepAt:toUtc(read(f,"nextStepAt"),data.timezone),visitReport:kind==="Field visit"?toReport(f,reportKind):undefined,
    },note?.id,linked,photos);
    close();
    if(!modal.accountId||linked)go("/notes/"+saved.id);
    toast(linked?"Visit completed.":note?"Note saved.":"Note created.");
  }}>
    <div className="form-grid">
      <Row label="Title" wide><Input name="title" value={note?.title??(visit?visit.purpose+" visit":undefined)} required/></Row>
      <Row label="Account"><Select name="account" options={data.accounts} value={accountId} onChange={setAccountId} disabled={!!(note||visit||modal.accountId)} required empty="Choose account"/></Row>
      <Row label="Template"><Select name="type" options={noteTypes} value={kind} disabled={!!visit} onChange={value=>{setKind(value as Note["type"]);if(!note && !editor?.getText().trim())editor?.commands.setContent(docText(sampleContent[value]));}}/></Row>
      <Row label="Meeting date and time"><Input name="occurredAt" type="datetime-local" value={localInput(note?.occurredAt??Date.now(),data.timezone)} required/></Row>
      <Row label="Visibility"><Select name="visibility" options={["Team","Private"]} value={note?.visibility??"Team"} disabled={!!visit}/></Row>
      <PeopleSelection label="Contacts met" name="contacts" options={contacts} selected={note?.contactIds}/>
      <PeopleSelection label="Attendees" name="attendees" options={data.users} selected={note?.attendeeUserIds??[data.user.id]}/>
      <Row label="Outcome"><Input name="outcome" value={note?.outcome}/></Row>
      <Row label="Next step date and time"><Input name="nextStepAt" type="datetime-local" value={note?.nextStepAt?localInput(note.nextStepAt,data.timezone):undefined}/></Row>
      <label className="ds-inline form-wide"><input type="checkbox" name="pinned" defaultChecked={note?.pinned}/> Pin this note</label>
    </div>
    {kind==="Field visit"&&<><Row label="Assessment type"><Select name="reportKind" value={reportKind} options={["Registered","Prospective"]} key={reportKind} onChange={value=>setReportOverride(value as "Registered"|"Prospective")}/></Row>
      <ReportFields key={reportKind+accountId} kind={reportKind} report={note?.visitReport} contact={contacts[0]}/></>}
    {visit&&<Row label="Visit photos"><input type="file" name="photos" accept="image/jpeg,image/png,image/webp,image/gif" multiple/></Row>}
    <div className="block-editor ds-field"><strong>Meeting notes</strong>
      <div className="editor-toolbar" onMouseDown={event=>event.preventDefault()}>
        <button type="button" className="nk-btn ghost small icon-btn" aria-label="Bold" onClick={()=>editor?.chain().focus().toggleBold().run()}><Bold size={15}/></button>
        <button type="button" className="nk-btn ghost small icon-btn" aria-label="Heading" onClick={()=>editor?.chain().focus().toggleHeading({level:2}).run()}><Type size={15}/></button>
        <button type="button" className="nk-btn ghost small icon-btn" aria-label="Bullet list" onClick={()=>editor?.chain().focus().toggleBulletList().run()}><List size={15}/></button>
        <button type="button" className="nk-btn ghost small icon-btn" aria-label="Numbered list" onClick={()=>editor?.chain().focus().toggleOrderedList().run()}><ListOrdered size={15}/></button>
        <button type="button" className="nk-btn ghost small icon-btn" aria-label="Action item" onClick={()=>editor?.chain().focus().toggleTaskList().run()}><SquareCheck size={15}/></button>
        <button type="button" className="nk-btn ghost small icon-btn" aria-label="Quote" onClick={()=>editor?.chain().focus().toggleBlockquote().run()}><Quote size={15}/></button>
        <button type="button" className="nk-btn ghost small" onClick={()=>setCommands(x=>!x)}>/ Blocks</button>
      </div>
      {commands&&<div className="editor-commands" role="group" aria-label="Block menu">
        {["Heading","Action item","Divider","Quote","Callout","Toggle","Mention person","Mention contact","Mention account","Mention date"].map(option=><button type="button" key={option} className="nk-btn ghost small" onClick={()=>{
          const chain=editor?.chain().focus();
          if(option==="Heading")chain?.toggleHeading({level:2}).run();
          else if(option==="Action item")chain?.toggleTaskList().run();
          else if(option==="Divider")chain?.setHorizontalRule().run();
          else if(option==="Quote")chain?.toggleBlockquote().run();
          else if(option==="Callout")chain?.insertContent({type:"callout",content:[{type:"paragraph",content:[{type:"text",text:"Action required"}]}]}).run();
          else if(option==="Toggle")chain?.insertContent({type:"noteToggle",content:[{type:"paragraph",content:[{type:"text",text:"Details"}]}]}).run();
          else setMentionType(option.split(" ")[1] as "person"|"contact"|"account"|"date");
          setCommands(false);
        }}>{option}</button>)}
      </div>}
      {mentionType&&<div className="editor-commands">
        <select className="nk-select" aria-label={"Select "+mentionType+" mention"} defaultValue="" onChange={event=>{
          const opt=event.currentTarget.selectedOptions[0];
          if(!opt?.value)return;
          editor?.chain().focus().insertContent([{type:"noteMention",attrs:{label:opt.text,value:opt.value,object:mentionType}},{type:"text",text:" "}]).run();
          setMentionType(null);
        }}><option value="">Choose {mentionType}</option>{(mentionType==="person"?data.users:mentionType==="contact"?contacts:mentionType==="account"?data.accounts:[
          {id:"today",name:"today"},{id:"tomorrow",name:"tomorrow"},
        ]).map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select>
        <button type="button" className="nk-btn ghost small" onClick={()=>setMentionType(null)}>Cancel</button>
      </div>}
      <EditorContent className="nk-block-host" editor={editor}/>
      <small className="meta">Use action items to create linked tasks after saving. Add @name or @tomorrow to specify an owner or due date.</small>
    </div>
    <Footer label={visit?"Complete and save report":note?"Save note":"Create note"} extra={note&&canDelete(data.user)&&<button type="button" className="nk-btn ghost" onClick={()=>open({kind:"bulk",ids:[note.id],action:"delete-note"})}>Delete</button>}/>
  </Form>;
}

export function VisitForm({modal}:{modal:Modal}) {
  const {data,repo,open,close,run,toast,go}=useConsole();
  const visit=data.visits.find(v=>v.id===modal.id);
  const [accountId,setAccountId]=useState(visit?.accountId??modal.accountId??"");
  const account=data.accounts.find(a=>a.id===accountId);
  const [loading,setLoading]=useState(false);
  if(modal.id&&!visit)return <p>This visit is unavailable in your scope.</p>;
  if(modal.action==="miss"&&visit)return <Form submit={f=>{repo.missVisit(visit.id,read(f,"reason"));toast("Visit marked missed. A reschedule task was created.");close();}}>
    <Row label="Reason"><Input name="reason" required/></Row><Footer label="Mark missed"/>
  </Form>;
  if(modal.action==="complete"&&visit){
    const notes=data.notes.filter(n=>n.accountId===accountId&&n.type==="Field visit"&&n.visitReport&&n.visibility==="Team");
    return <Form submit={async f=>{const photos=await fileImages(f);repo.completeVisit(visit.id,read(f,"report"),photos);close();toast("Visit completed.");}}>
      <Row label="Field visit report"><Select name="report" options={notes.map(n=>({id:n.id,name:n.title+" · "+formatDate(n.occurredAt,data.timezone)}))} required empty="Choose report"/></Row>
      <Row label="Visit photos"><input type="file" name="photos" accept="image/jpeg,image/png,image/webp,image/gif" multiple/></Row>
      <button type="button" className="nk-btn secondary small" onClick={()=>open({kind:"note",accountId,action:"complete-visit",type:visit.id})}>Write a new visit report</button>
      <Footer label="Complete visit" disabled={!notes.length}/>
    </Form>;
  }
  if(visit&&modal.action!=="reschedule"){
    const pending=["Scheduled","Checked in"].includes(visit.status);
    const actionable=pending && data.user.role!=="COUNTRY_SUPPORT"&&(data.user.role!=="FIELD_EXECUTIVE"||data.user.id===visit.assigneeId);
    return <div className="visit-detail">
      <h3>{visit.purpose}</h3><p>{account?.name} · {formatDate(visit.scheduledAt,data.timezone,true)}</p><div className="ds-inline"><Tag>{visit.status}</Tag><Person id={visit.assigneeId}/>{visit.rmJoins&&<Tag>Joint visit</Tag>}</div>
      {visit.remarks&&<p>{visit.remarks}</p>}
      {visit.missedReason&&<p>Missed because {visit.missedReason}</p>}
      {visit.checkIn&&<p>Checked in {formatDate(visit.checkIn.at,data.timezone,true)}{visit.checkIn.geo?" · "+visit.checkIn.geo.lat.toFixed(4)+", "+visit.checkIn.geo.lng.toFixed(4):""}</p>}
      {visit.photos.length>0&&<ul className="visit-photos">{visit.photos.map((src,i)=><li key={i}><img src={src} alt={"Visit photo "+(i+1)}/></li>)}</ul>}
      <div className="ds-inline wrap">
        {visit.noteId&&data.notes.some(n=>n.id===visit.noteId)&&<button className="nk-btn secondary" onClick={()=>{close();go("/notes/"+visit.noteId);}}>Open report</button>}
        {actionable&&<><button className="nk-btn secondary small" onClick={()=>open({...modal,action:"reschedule"})}>Reschedule</button>
          {visit.status==="Scheduled"&&<><button className="nk-btn secondary small" disabled={loading} onClick={()=>{
            if(!navigator.geolocation){toast("Location is unavailable. Use demo check-in.");return;}
            setLoading(true);navigator.geolocation.getCurrentPosition(p=>{
              run(()=>repo.checkIn(visit.id,{lat:p.coords.latitude,lng:p.coords.longitude,accuracyM:p.coords.accuracy}),"Checked in.");setLoading(false);
            },()=>{toast("Location is unavailable. Use demo check-in.");setLoading(false);},{timeout:6000});
          }}><MapPin size={14}/> {loading?"Finding location":"Check in with location"}</button>
          <button className="nk-btn secondary small" onClick={()=>run(()=>repo.checkIn(visit.id),"Demo check-in recorded.")}>Demo check-in</button></>}
          <button className="nk-btn secondary small" onClick={()=>open({...modal,action:"miss"})}>Mark missed</button>
          <button className="nk-btn primary small" onClick={()=>open({...modal,action:"complete"})}>Complete visit</button></>}
      </div>
    </div>;
  }
  const now=Date.now();
  const isLog=modal.action==="log";
  const actors=data.users.filter(u=>u.role==="FIELD_EXECUTIVE"&&(!account||u.territoryId===account.territoryId)&&
    (u.id===data.user.id||["SUPER_ADMIN","ADMIN"].includes(data.user.role)||(data.user.role!=="FIELD_EXECUTIVE"&&isReport(data.users,u.id,data.user.id))));
  const defaultFe=visit?.assigneeId??(data.user.role==="FIELD_EXECUTIVE"?data.user.id:account?.feId??actors[0]?.id);
  return <Form submit={f=>{
    const account=accountId||read(f,"account");
    const v=repo.saveVisit({accountId:account,assigneeId:read(f,"assignee"),purpose:choice(f,"purpose",visitPurposes),
      rmJoins:f.has("rmJoins"),scheduledAt:toUtc(read(f,"when"),data.timezone)!,remarks:optional(f,"remarks")},visit?.id);
    if(isLog)open({kind:"note",accountId:account,action:"complete-visit",type:v.id});
    else {close();toast(visit?"Visit rescheduled.":"Visit scheduled.");}
  }}>
    <div className="form-grid">
      <Row label="Account"><Select name="account" options={data.accounts} value={accountId} onChange={setAccountId} required disabled={!!(visit||modal.accountId)} empty="Choose account"/></Row>
      <Row label="Field Executive"><Select key={accountId} name="assignee" options={actors} value={defaultFe} required empty="Choose FE"/></Row>
      <Row label="Purpose"><Select name="purpose" options={visitPurposes} value={visit?.purpose??"New onboarding"}/></Row>
      <Row label="Date and time"><Input name="when" type="datetime-local" value={localInput(visit?.scheduledAt??(isLog?now:now+dayMs),data.timezone)} required/></Row>
      <label className="ds-inline form-wide"><input name="rmJoins" type="checkbox" defaultChecked={visit?.rmJoins}/> RM joins this visit</label>
      <Row label="Remarks" wide><textarea name="remarks" rows={3} className="nk-textarea" defaultValue={visit?.remarks}/></Row>
    </div><Footer label={isLog?"Continue to visit report":visit?"Reschedule visit":"Schedule visit"}/>
  </Form>;
}
