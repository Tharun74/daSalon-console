"use client";

import { Button, DateTimeField, FieldLabel, FormOverlay, LabelField, PhoneField, Picker, PincodeInput, TextInput } from "./ui";
import { ResponsiveDialog, ResponsiveDialogContent, ResponsiveDialogTitle } from "@/vendor/dice-ui/ui/responsive-dialog";
import { usePending } from "@/vendor/dice-ui/components/pending";

import { cloneElement, isValidElement, useId, useState, type ReactElement, type ReactNode } from "react";
import { Check, Plus, X } from "lucide-react";
import {
  contactRoles, defaultView, noteTypes, priorities, qualifications, reasons, roleNames, seatSizes,
  sources, stages, subscriptions, venueTypes, type Account, type Contact, type Phone, type Role, type Stage
} from "@/data/model";
import { canAssign, canDelete, canShare, canStage, DuplicateError, isAdmin, isReport } from "@/data/repository";
import { dayMs, localInput, toUtc } from "@/data/time";
import { accountsRoute, useConsole, type Modal } from "./shared";
import { NoteForm, TaskForm, VisitForm } from "./work-forms";

export const read = (f:FormData,key:string)=>String(f.get(key)??"").trim();
export const optional = (f:FormData,key:string)=>read(f,key)||undefined;
export const many = (f:FormData,key:string)=>f.getAll(key).map(String);
export const choice = <T extends readonly string[]>(f:FormData,key:string,options:T):T[number] => {
  const value=read(f,key);
  if(!options.includes(value)) throw Error("Choose a value for "+key+".");
  return value;
};
export function Row({label,children,wide=false}:{label:string;children:ReactNode;wide?:boolean}) {
  const id = useId();
  const control = isValidElement(children) && typeof children.type === "string"
    ? cloneElement(children as ReactElement<{"aria-labelledby"?: string}>, {"aria-labelledby": id})
    : children;
  return <div className={"form-row "+(wide?"wide":"")}><span id={id}>{label}</span>
    <FieldLabel.Provider value={id}>{control}</FieldLabel.Provider>
  </div>;
}
export function Input({name,value,placeholder,required=false,type="text",readOnly=false,min,max}:{
  name:string;value?:string|number;placeholder?:string;required?:boolean;type?:string;readOnly?:boolean;min?:number;max?:number;
}) {
  if (type === "datetime-local") return <DateTimeField name={name} value={value === undefined ? undefined : String(value)} required={required} readOnly={readOnly}/>;
  return <TextInput name={name} defaultValue={value} placeholder={placeholder} className="ds-input" type={type} required={required} readOnly={readOnly} min={min} max={max}/>;
}
export function Select({name,value,options,empty,required=false,onChange,disabled=false}:{
  name:string;value?:string;options:readonly (string|{id:string;name:string})[];empty?:string;required?:boolean;onChange?:(value:string)=>void;disabled?:boolean;
}) {
  return <Picker name={name} defaultValue={value} options={options} empty={empty} required={required} disabled={disabled} onChange={onChange}/>;
}
export function Footer({label,disabled=false,extra}:{label:string;disabled?:boolean;extra?:ReactNode}) {
  const {close}=useConsole();
  return <div className="form-footer">{extra}<Button type="button" className="ds-button secondary" onClick={close}>Cancel</Button><Button className="ds-button primary" type="submit" disabled={disabled}>{label}</Button></div>;
}
export function Form({submit,children}:{submit:(form:FormData)=>void|Promise<void>;children:ReactNode}) {
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [duplicate,setDuplicate]=useState(false);
  const { pendingProps } = usePending<HTMLFormElement>({ isPending: busy });
  return <form {...pendingProps} className="ds-form" onSubmit={async e=>{
    e.preventDefault();const f=new FormData(e.currentTarget);setError("");setBusy(true);
    try {await submit(f);}
    catch (err) {setError(err instanceof Error?err.message:"Could not save your changes.");setDuplicate(err instanceof DuplicateError);}
    finally {setBusy(false);}
  }}>
    <fieldset disabled={busy}>{children}{error&&<p role="alert" className="form-error">{error}</p>}
      {duplicate&&<label className="ds-inline confirmation"><input name="saveDuplicate" type="checkbox"/> Save anyway after reviewing</label>}
    </fieldset>
  </form>;
}

function ShortAccountForm({modal,account}:{modal:Modal;account:Account}) {
  const {data,repo,toast,close}=useConsole();
  const [stage,setStage]=useState<Stage>((modal.type as Stage)??account.stage);
  if(modal.action==="stage"){
    const gaps=repo.stageGaps(account.id,stage);
    return <Form submit={()=>{repo.setStage(account.id,stage);toast("Stage updated.");close();}}>
      <Row label="Move to"><Select name="stage" options={stages} value={stage} onChange={v=>setStage(v as Stage)}/></Row>
      <div className="stage-guidance"><strong>Stage requirements</strong>{gaps.length?<ul>{gaps.map(g=><li key={g}>{g}</li>)}</ul>:<p className="ds-inline"><Check size={15}/> Ready to move to {stage}.</p>}</div>
      <Footer label="Move account" disabled={gaps.length>0||stage===account.stage}/>
    </Form>;
  }
  if(modal.action==="disqualify")return <Form submit={f=>{repo.saveAccount({...account,qualification:"Disqualified",disqualReason:choice(f,"reason",reasons),disqualNote:optional(f,"comment")},account.id);toast("Qualification updated.");close();}}>
    <Row label="Reason"><Select name="reason" options={reasons} required empty="Choose reason"/></Row><Row label="Notes"><Input name="comment"/></Row><Footer label="Save qualification"/>
  </Form>;
  return <Form submit={f=>{
    const feId=optional(f,"fe");
    const fe=data.users.find(x=>x.id===feId);
    const rmId=fe?.reportsToId??optional(f,"rm")??account.rmId;
    const tcId=data.users.find(u=>u.id===rmId)?.reportsToId??optional(f,"tc")??account.tcId;
    const baId=data.users.find(u=>u.id===tcId)?.reportsToId??account.baId;
    repo.saveAccount({...account,feId,rmId,tcId,baId},account.id,false,f.has("moveTasks"));toast("Assignment updated.");close();
  }}><p className="muted">Choose staff for {account.name}. The FE’s reporting chain sets the assigned RM and TC.</p>
    <Row label="Field Executive"><Select name="fe" options={data.users.filter(x=>x.role==="FIELD_EXECUTIVE"&&x.territoryId===account.territoryId&&(isAdmin(data.user)||isReport(data.users,x.id,data.user.id)))} value={account.feId} empty="Unassigned"/></Row>
    <Row label="Relationship Manager"><Select name="rm" options={data.users.filter(x=>x.role==="RELATIONSHIP_MANAGER"&&x.territoryId===account.territoryId)} value={account.rmId} empty="Use reporting chain"/></Row>
    <Row label="Territory Coordinator"><Select name="tc" options={data.users.filter(x=>x.role==="TERRITORY_COORDINATOR"&&x.territoryId===account.territoryId)} value={account.tcId} empty="Use reporting chain"/></Row>
    <label className="ds-inline confirmation"><input type="checkbox" name="moveTasks"/> Move open tasks to the new owner</label>
    <Footer label="Save assignment"/>
  </Form>;
}
function PhoneFields({phones=[],country}:{phones?:Phone[];country?:string}) {
  const [count,setCount]=useState(Math.max(1,phones.length));
  return <div className="form-wide field-stack">
    {Array.from({length:count},(_,i)=><div key={i} className="phone-fields"><Row label={"Phone "+(i+1)}><PhoneField name={"phone"+i} value={phones[i]?.e164} country={country} placeholder="International or local number"/></Row>
      <Row label="Label"><Select name={"phoneLabel"+i} value={phones[i]?.label??(i===0?"Main":"Other")} options={["Main","Mobile","Landline","Other"]}/></Row>
      <label className="ds-inline"><input name={"phoneWa"+i} type="checkbox" defaultChecked={phones[i]?.whatsapp??false}/> WhatsApp</label></div>)}
    <Button type="button" className="ds-button secondary small" onClick={()=>setCount(n=>n+1)}><Plus size={14}/> Add phone</Button>
  </div>;
}
function phonesFrom(f:FormData):Phone[]{
  return [...f.keys()].filter(k=>/^phone\d+$/.test(k)&&read(f,k)).map(k=>({e164:read(f,k),label:read(f,k.replace("phone","phoneLabel")) as Phone["label"],whatsapp:f.has(k.replace("phone","phoneWa"))}));
}
export function AccountForm({modal}:{modal:Modal}) {
  const {data,repo,go,close,toast}=useConsole();
  const account=data.accounts.find(a=>a.id===modal.id);
  const [recordActivity,setRecordActivity]=useState(false);
  const [phoneCountry, setPhoneCountry] = useState(account?.countryId ?? data.user.countryId ?? "IN");
  if(modal.id&&!account)return <p>This account is outside your current scope.</p>;
  if(account&&modal.action)return <ShortAccountForm modal={modal} account={account}/>;
  const full=!account||canStage(data.user);
  return <Form submit={f=>{
    const countryId=read(f,"country")||account?.countryId||data.user.countryId||"IN";
    const name=full?read(f,"name"):account!.name;
    const state=full?read(f,"state"):account!.state;
    const city=full?read(f,"city"):account!.city;
    const pincode=full?read(f,"pincode"):account!.pincode;
    const fields=full?{
      name,city,state,pincode,venueType:choice(f,"venueType",venueTypes),source:choice(f,"source",sources),
      priority:choice(f,"priority",priorities),qualification:choice(f,"qualification",qualifications),disqualReason:optional(f,"reason") as Account["disqualReason"],
      disqualNote:optional(f,"disqualNote"),partnerAccountId:optional(f,"partner"),subscription:choice(f,"subscription",subscriptions),
      currentSoftware:optional(f,"software"),seatSize:optional(f,"seats") as Account["seatSize"],tier:optional(f,"tier") as Account["tier"],
      labels:read(f,"labels").split(",").map(x=>x.trim()).filter(Boolean),
      geo:optional(f,"lat")&&optional(f,"lng")?{lat:Number(read(f,"lat")),lng:Number(read(f,"lng"))}:undefined,
      openingHours:many(f,"hours").flatMap((x,day)=>{const [open,close]=x.trim().split(/\s*–\s*|\s*-\s*/);return open&&close?[{day,open,close}]:[];}),
    }:account!;
    const result=repo.saveAccount({
      ...fields,countryId,addressLine1:read(f,"address"),addressLine2:optional(f,"address2"),
      phones:phonesFrom(f),email:optional(f,"email"),whatsapp:optional(f,"whatsapp"),website:optional(f,"website"),
      instagram:optional(f,"instagram"),facebook:optional(f,"facebook"),googleBusiness:optional(f,"google"),
      otherSocial:optional(f,"socialLink")?[{label:optional(f,"socialLabel")??"Social",url:read(f,"socialLink")}]:[],
    },account?.id,f.has("saveDuplicate"));
    if(f.has("demoActivity"))repo.recordPartnerActivity(result.id,read(f,"activity") === "sale"?"sale":"appointment");
    close();toast(account?"Account updated.":"Account created.");
    if(!account)go(accountsRoute(result.id));
  }}>
    <div className="form-grid">
      {full&&<><Row label="Account name"><Input name="name" value={account?.name} required/></Row>
        <Row label="Venue type"><Select name="venueType" options={venueTypes} value={account?.venueType??"Unisex salon"}/></Row>
        <Row label="Country"><Select name="country" options={data.countries.filter(c=>data.user.role==="SUPER_ADMIN"?c.live:c.id===data.user.countryId)} value={phoneCountry} onChange={setPhoneCountry} disabled={!!account}/></Row>
        <Row label="Source"><Select name="source" options={sources} value={account?.source??"Field discovery"}/></Row>
        <Row label="City"><Input name="city" value={account?.city} required/></Row><Row label="State or region"><Input name="state" value={account?.state} required/></Row>
        <Row label="Pincode"><PincodeInput value={account?.pincode}/></Row><Row label="Priority"><Select name="priority" options={priorities} value={account?.priority??"Medium"}/></Row>
        <Row label="Qualification"><Select name="qualification" options={qualifications} value={account?.qualification??"Unqualified"}/></Row>
        <Row label="Disqualification reason"><Select name="reason" options={reasons} value={account?.disqualReason} empty="None"/></Row>
        <Row label="Disqualification notes" wide><Input name="disqualNote" value={account?.disqualNote}/></Row></>}
      <Row label="Address" wide><Input name="address" value={account?.addressLine1} required/></Row><Row label="Address line 2" wide><Input name="address2" value={account?.addressLine2}/></Row>
      <PhoneFields phones={account?.phones} country={phoneCountry}/>
      <Row label="WhatsApp override"><PhoneField name="whatsapp" value={account?.whatsapp} country={phoneCountry}/></Row><Row label="Email"><Input type="email" name="email" value={account?.email}/></Row>
      <Row label="Website"><Input name="website" value={account?.website}/></Row><Row label="Instagram"><Input name="instagram" value={account?.instagram} placeholder="@handle or URL"/></Row>
      <Row label="Facebook"><Input name="facebook" value={account?.facebook}/></Row><Row label="Google Business"><Input name="google" value={account?.googleBusiness}/></Row>
      <Row label="Other social label"><Input name="socialLabel" value={account?.otherSocial?.[0]?.label}/></Row><Row label="Other social URL"><Input name="socialLink" value={account?.otherSocial?.[0]?.url}/></Row>
      {full&&<>
        <Row label="Latitude"><input className="ds-input" name="lat" type="number" max="90" min="-90" step="any" defaultValue={account?.geo?.lat}/></Row><Row label="Longitude"><input className="ds-input" name="lng" type="number" max="180" min="-180" step="any" defaultValue={account?.geo?.lng}/></Row>
        <Row label="Seat size"><Select name="seats" options={seatSizes} value={account?.seatSize} empty="Unknown"/></Row><Row label="Current software"><Input name="software" value={account?.currentSoftware}/></Row>
        <Row label="Tier"><Select name="tier" options={["T1","T2","T3"]} value={account?.tier} empty="None"/></Row><Row label="Labels"><LabelField initial={account?.labels}/></Row>
        <Row label="Partner account ID"><Input name="partner" value={account?.partnerAccountId}/></Row><Row label="Subscription"><Select name="subscription" options={subscriptions} value={account?.subscription??"None"}/></Row>
        {account&&<label className="ds-inline form-wide"><input type="checkbox" name="demoActivity" checked={recordActivity} onChange={e=>setRecordActivity(e.target.checked)}/> Record a Partner activity for this demo</label>}
        {recordActivity&&<Row label="Partner activity"><Select name="activity" options={[{id:"appointment",name:"First appointment"},{id:"sale",name:"First sale"}]} value="appointment"/></Row>}
        <details className="form-wide"><summary>Opening hours</summary><div className="form-grid hours-grid">{["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"].map((label,day)=>{
          const value=account?.openingHours?.find(h=>h.day===day);
          return <Row key={day} label={label}><Input name="hours" placeholder="09:00–19:00" value={value?value.open+"–"+value.close:undefined}/></Row>;
        })}</div></details>
      </>}
    </div><Footer label={account?"Save account":"Create account"}/>
  </Form>;
}

export function ContactForm({modal}:{modal:Modal}) {
  const {data,repo,close,toast,go,open}=useConsole();
  const contact=data.contacts.find(x=>x.id===modal.id);
  const association=data.links.find(x=>x.contactId===contact?.id&&x.accountId===modal.accountId)??data.links.find(x=>x.contactId===contact?.id);
  const [dnd,setDnd]=useState(contact?.dnd??false);
  const [contactAccount,setContactAccount]=useState(association?.accountId ?? modal.accountId ?? "");
  const phoneCountry = data.accounts.find(account => account.id === contactAccount)?.countryId ?? data.user.countryId;
  if(modal.kind==="link")return <Form submit={f=>{repo.linkContact(read(f,"contact"),modal.accountId!,choice(f,"role",contactRoles));toast("Contact linked.");close();}}>
    <Row label="Contact"><Select name="contact" options={data.contacts.filter(c=>!data.links.some(l=>l.contactId===c.id&&l.accountId===modal.accountId))} required empty="Choose contact"/></Row>
    <Row label="Role"><Select name="role" options={contactRoles} value="Other"/></Row><Footer label="Link contact"/>
  </Form>;
  if(modal.kind==="merge")return <Form submit={f=>{repo.mergeContacts(modal.id!,read(f,"target"));toast("Contact history merged.");close();go("/contacts/"+read(f,"target"));}}>
    <p>Merge {contact?.name} into the contact you want to keep. Linked records and opt-outs are carried over.</p>
    <Row label="Contact to keep"><Select name="target" options={data.contacts.filter(c=>c.id!==modal.id)} required empty="Choose contact"/></Row><Footer label="Merge contacts"/>
  </Form>;
  return <Form submit={f=>{
    const accountId=association?.accountId??modal.accountId??read(f,"account");
    const result=repo.saveContact({name:read(f,"name"),phones:phonesFrom(f),email:optional(f,"email"),instagram:optional(f,"instagram"),language:optional(f,"language"),
      preferredChannel:optional(f,"channel") as Contact["preferredChannel"],dnd:f.has("dnd"),dndReason:optional(f,"dndReason")},accountId,
      {role:choice(f,"role",contactRoles),isPrimary:f.has("primary"),isDecisionMaker:f.has("decisionMaker")},contact?.id,f.has("saveDuplicate"));
    toast(contact?"Contact updated.":"Contact created.");close();if(!modal.accountId&&!contact)go("/contacts/"+result.id);
  }}>
    <div className="form-grid">
      <Row label="Name"><Input name="name" value={contact?.name} required/></Row>
      <Row label="Account"><Select name="account" options={data.accounts} empty="Choose an account" value={contactAccount} onChange={setContactAccount} required disabled={!!(association?.accountId??modal.accountId)}/></Row>
      <Row label="Role"><Select name="role" options={contactRoles} value={association?.role??"Owner"}/></Row>
      <Row label="Preferred channel"><Select name="channel" options={["Call","WhatsApp","Email"]} empty="None" value={contact?.preferredChannel}/></Row>
      <PhoneFields phones={contact?.phones} country={phoneCountry}/>
      <Row label="Email"><Input name="email" type="email" value={contact?.email}/></Row><Row label="Instagram"><Input name="instagram" value={contact?.instagram}/></Row>
      <Row label="Language"><Input name="language" value={contact?.language}/></Row>
      <label className="ds-inline"><input name="primary" type="checkbox" defaultChecked={association?.isPrimary}/> Primary contact</label>
      <label className="ds-inline"><input name="decisionMaker" type="checkbox" defaultChecked={association?.isDecisionMaker}/> Decision maker</label>
      <label className="ds-inline"><input name="dnd" type="checkbox" checked={dnd} onChange={e=>setDnd(e.target.checked)}/> Do Not Disturb</label>
      {dnd&&<Row label="Do Not Disturb reason" wide><Input name="dndReason" value={contact?.dndReason} required/></Row>}
    </div>
    <Footer label={contact?"Save contact":"Create contact"} extra={contact&&canDelete(data.user)&&<Button className="ds-button ghost" type="button" onClick={()=>open({kind:"bulk",ids:[contact.id],action:"delete-contact"})}>Delete</Button>}/>
  </Form>;
}

function OtherForm({modal}:{modal:Modal}) {
  const {data,repo,href,query,open,go,close,toast}=useConsole();
  const action=modal.action;
  const ids=modal.ids??[];
  if(modal.kind==="settings")return <Form submit={f=>{
    repo.setPreferences({dueDays:Number(read(f,"dueDays")),reminder:Number(read(f,"reminder")),rail:f.has("rail")});toast("Preferences saved.");close();
  }}><div className="form-grid"><Row label="Default due offset (days)"><Input name="dueDays" type="number" min={0} max={30} value={data.preferences.dueDays} required/></Row>
    <Row label="Default reminder (minutes)"><Input name="reminder" type="number" min={0} max={1440} value={data.preferences.reminder} required/></Row>
    <label className="ds-inline form-wide"><input name="rail" type="checkbox" defaultChecked={data.preferences.rail}/> Keep related details visible beside records</label></div><Footer label="Save settings"/></Form>;
  if(modal.kind==="view"){
    const existing=data.views.find(v=>v.id===modal.id&&v.ownerId===data.user.id);
    const p=href.searchParams;
    return <Form submit={f=>{
      const role=optional(f,"shared") as Role|undefined;
      const saved=repo.saveView({name:read(f,"name"),type:(p.get("mode")??existing?.type??"table") as "table",
        stage:p.get("stage")??existing?.stage,priority:p.get("priority")??existing?.priority,group:p.get("group")??existing?.group,
        sort:p.get("sort")??existing?.sort,q:p.get("q")??existing?.q,
        columns:p.has("columns")?p.get("columns")!.split(",").filter(Boolean):existing?.columns,
        sharedWithRoles:role?[role]:undefined},existing?.id);
      close();go("/accounts?view="+saved.id);toast("View saved.");
    }}><Row label="View name"><Input name="name" value={existing?.name??defaultView[data.user.role]+" view"} required/></Row>
      {canShare(data.user)&&<Row label="Share with role"><Select name="shared" options={Object.entries(roleNames).map(([id,name])=>({id,name}))} value={existing?.sharedWithRoles?.[0]} empty="Keep personal"/></Row>}
      <Footer label="Save view"/>
    </Form>;
  }
  if(modal.kind==="finance")return <Form submit={f=>{repo.finance(modal.id!,action==="waive"?"waive":"extend",Number(read(f,"days")||14));toast("Onboarding terms updated.");close();}}>
    {action==="waive"?<p>The account will be marked exempt from the onboarding fee.</p>:<Row label="Extend by days"><Input name="days" type="number" min={1} max={365} value={14}/></Row>}<Footer label={action==="waive"?"Exempt fee":"Extend trial"}/>
  </Form>;
  if(modal.kind==="shortcuts")return <dl className="shortcut-list">
    {[["Open command palette","⌘ / Ctrl K"],["Accounts","G then A"],["My tasks","G then T"],["Notes","G then N"],["Contacts","G then C"],["On an account · new note / task / visit","N / T / V"],["Account tabs","1–6"],["Previous / next record","K / J"],["Toggle related details","]"],["Toggle split view","⌘ / Ctrl Shift \\"],["Queue · done & next / skip","⌘ / Ctrl Enter / S"],["Close overlay","Esc"]].map(([label,key])=><div key={label}><dt>{label}</dt><dd><kbd>{key}</kbd></dd></div>)}
  </dl>;
  return <Form submit={f=>{
    if(action==="stage")repo.bulkAccounts(ids,{stage:choice(f,"stage",stages)});
    if(action==="account-priority")repo.bulkAccounts(ids,{priority:choice(f,"priority",priorities)});
    if(action==="assign-account") {
      const fe=data.users.find(u=>u.id===read(f,"assignee"));
      if(!fe)throw Error("Choose a field executive.");
      const rmId=fe.reportsToId;
      const tcId=data.users.find(u=>u.id===rmId)?.reportsToId;
      const baId=data.users.find(u=>u.id===tcId)?.reportsToId;
      repo.bulkAccounts(ids,{feId:fe.id,rmId,tcId,baId});
    }
    if(action==="assign-task")repo.bulkTasks(ids,{assigneeId:read(f,"assignee")});
    if(action==="reschedule")repo.bulkTasks(ids,{dueAt:toUtc(read(f,"due"),data.timezone),dueHasTime:true});
    if(action==="shift")repo.shiftTasks(ids,Number(read(f,"days")));
    if(action==="task-priority")repo.bulkTasks(ids,{priority:choice(f,"priority",priorities)});
    if(action==="add-tasks")repo.addTasksToAccounts(ids,read(f,"title"));
    if(action?.startsWith("delete-")) {
      const entity=action.slice(7) as "account"|"task"|"contact"|"note"|"visit";
      repo.deleteRecords(entity,ids);
      if(entity==="account")go("/accounts");
      else if(entity==="contact")go("/contacts");
      else if(entity==="note")go("/notes");
    }
    close();toast("Changes saved.");
  }}>
    <p className="muted">{ids.length} {ids.length===1?"record":"records"} selected.</p>
    {action==="stage"&&<Row label="Stage"><Select name="stage" options={stages} value="Contacted"/></Row>}
    {action?.includes("priority")&&<Row label="Priority"><Select name="priority" options={priorities} value="High"/></Row>}
    {action?.startsWith("assign")&&<Row label="Assignee"><Select name="assignee" options={data.users.filter(u=>action!=="assign-account"||u.role==="FIELD_EXECUTIVE")} required empty="Choose assignee"/></Row>}
    {action==="add-tasks"&&<Row label="Task title"><Input name="title" required/></Row>}
    {action==="shift"&&<Row label="Shift due dates by days"><Input name="days" type="number" value={1} min={-365} max={365} required/></Row>}
    {action==="reschedule"&&<><Row label="New due date and time"><Input name="due" type="datetime-local" value={localInput(Date.now()+dayMs,data.timezone)} required/></Row><Button type="button" className="ds-button ghost small" onClick={()=>open({...modal,action:"shift"})}>Shift by days instead</Button></>}
    {action?.startsWith("delete-")&&<p>The selected records will be removed from the workspace.</p>}
    <Footer label={action?.startsWith("delete-")?"Delete records":"Apply changes"}/>
  </Form>;
}
const modalNames:Record<Modal["kind"],string>={account:"Account",task:"Task",contact:"Contact",note:"Note",visit:"Visit",view:"Save view",settings:"Settings",shortcuts:"Keyboard shortcuts",bulk:"Update selected records",finance:"Onboarding terms",link:"Link contact",merge:"Merge contacts"};
export function ModalDialog({modal}:{modal:Modal}) {
  const {close}=useConsole();
  const [overlay,setOverlay] = useState<HTMLDivElement | null>(null);
  let title=modalNames[modal.kind];
  if(modal.action==="stage"&&modal.kind==="account")title="Move account";
  else if(modal.action==="assign")title="Assign account";
  else if(modal.action==="disqualify")title="Disqualify account";
  else if(modal.action==="log")title="Log visit";
  else if(modal.action==="complete")title="Complete visit";
  else if(modal.action==="miss")title="Mark visit missed";
  else if(["account","contact","task","note","visit"].includes(modal.kind))title=modal.id?title:(modal.kind==="visit"?"Schedule visit":"New "+title.toLowerCase());
  return <ResponsiveDialog open onOpenChange={next => { if (!next) close(); }}>
   <ResponsiveDialogContent className={"ds-dialog "+(modal.kind==="note"||modal.kind==="account"&&!modal.action?"large":"")} showCloseButton={false}>
    <header className="dialog-heading"><ResponsiveDialogTitle>{title}</ResponsiveDialogTitle><Button className="ds-button ghost small icon-btn" type="button" onClick={close} aria-label="Close dialog"><X size={18}/></Button></header>
    <div className="dialog-content"><FormOverlay.Provider value={overlay}>
      {modal.kind==="account"?<AccountForm modal={modal}/>:modal.kind==="note"?<NoteForm modal={modal}/>:modal.kind==="task"?<TaskForm modal={modal}/>:modal.kind==="visit"?<VisitForm modal={modal}/>:["contact","link","merge"].includes(modal.kind)?<ContactForm modal={modal}/>:<OtherForm modal={modal}/>}
    </FormOverlay.Provider></div>
    <div ref={setOverlay} className="form-overlay-layer"/>
   </ResponsiveDialogContent>
  </ResponsiveDialog>;
}
