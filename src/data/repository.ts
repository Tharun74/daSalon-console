import {
  type Account, type AccountContact, type ActivityEvent, type Contact, type Entity, type Note, type Role,
  type SavedView, type State, type Task, type User, type Visit, type Stage, type Preferences,
  defaultPreferences, pipeline, stages,
} from "./model";
import { makeSeed, demoUserId } from "./seed";
import { dayMs, isOpen, localDate, overdue, toUtc } from "./time";

export type { Stage } from "./model";
export const restricted = ["SUPER_ADMIN","ADMIN"] as Role[];
const assignmentRoles: Role[] = [...restricted, "BUSINESS_ASSOCIATE","TERRITORY_COORDINATOR"];
const visitManagers: Role[] = [...assignmentRoles,"RELATIONSHIP_MANAGER"];
export const isAdmin = (user: User) => restricted.includes(user.role);
const id = () => crypto.randomUUID();
const stamp = () => new Date().toISOString();

export interface AccountSummary extends Account {
  nextTask?: Task; lastTouch?: ActivityEvent; openTaskCount: number; overdueTaskCount: number;
}
export interface ScopedRecords {
  user: User; users: User[]; accounts: AccountSummary[]; contacts: Contact[]; links: AccountContact[];
  tasks: Task[]; notes: Note[]; visits: Visit[]; events: ActivityEvent[]; views: SavedView[];
  countries: State["countries"]; territories: State["territories"]; preferences: Preferences; timezone: string;
}
type AccountInput = Partial<Account> & Pick<Account,"name"|"addressLine1"|"city"|"state"|"pincode"|"countryId"|"venueType"|"source">;
type TaskInput = Partial<Task> & Pick<Task,"title">;
type NoteInput = Pick<Note,"title"|"type"|"accountId"|"body"|"bodyText"|"occurredAt"|"contactIds"|"attendeeUserIds"|"visibility"> & Partial<Note>;
type ContactInput = Pick<Contact,"name"|"dnd"|"phones"> & Partial<Contact>;
type VisitInput = Pick<Visit,"accountId"|"scheduledAt"|"purpose"|"assigneeId"|"rmJoins"> & Partial<Visit>;

export interface AccountsRepo {
  saveAccount(input: AccountInput, existingId?: string, allowDuplicate?: boolean, moveTasks?: boolean): Account;
  stageGaps(accountId: string, stage: Stage): string[];
  claim(accountId: string): void;
  finance(accountId: string, action: "waive" | "extend", days?: number): void;
}
export interface TasksRepo { saveTask(input: TaskInput, existingId?: string): Task; bulkTasks(ids: string[], patch: Partial<Task>): void }
export interface NotesRepo { saveNote(input: NoteInput, existingId?: string): Note; makeNoteTask(noteId: string, title: string, blockId: string, assigneeId?: string, dueAt?: string): Task }
export interface ContactsRepo { saveContact(input: ContactInput, accountId: string, link: Partial<AccountContact>, existingId?: string, allowDuplicate?: boolean): Contact; mergeContacts(source: string, target: string): void }
export interface VisitsRepo { saveVisit(input: VisitInput, existingId?: string): Visit; checkIn(visitId: string, geo?: NonNullable<Visit["checkIn"]>["geo"]): void; completeVisit(visitId: string, noteId: string, photos?: string[]): void; missVisit(visitId: string, reason: string): void }

export function isReport(users: User[], staff?: string, manager?: string) {
  if (!staff || !manager) return false;
  const seen = new Set<string>();
  for (let cursor: string | undefined = staff; cursor && !seen.has(cursor);) {
    if (cursor === manager) return true;
    seen.add(cursor);
    cursor = users.find(x => x.id === cursor)?.reportsToId;
  }
  return false;
}
function accountScope(state: State, actor: User, a: Account) {
  if (actor.status !== "WORKING") return false;
  if (actor.role === "SUPER_ADMIN") return true;
  if (a.countryId !== actor.countryId) return false;
  switch (actor.role) {
    case "ADMIN": case "COUNTRY_SUPPORT": return true;
    case "BUSINESS_ASSOCIATE": return a.territoryId === actor.territoryId || a.baId === actor.id;
    case "TERRITORY_COORDINATOR": return a.territoryId === actor.territoryId && (a.tcId === actor.id || isReport(state.users,a.rmId,actor.id) || isReport(state.users,a.feId,actor.id));
    case "RELATIONSHIP_MANAGER": return a.rmId === actor.id || isReport(state.users,a.feId,actor.id);
    case "FIELD_EXECUTIVE": return a.feId === actor.id || (!a.feId && a.stage === "Prospect" && a.territoryId === actor.territoryId);
  }
}
export function taskEditable(user: User, task: Task, users: User[]) {
  return isAdmin(user) || task.assigneeId === user.id || task.createdBy === user.id
    || (visitManagers.includes(user.role) && isReport(users,task.assigneeId,user.id));
}
export function noteEditable(user: User, note: Note) {
  return note.authorId === user.id || (isAdmin(user) && note.visibility !== "Private");
}
export const canAssign = (user: User) => assignmentRoles.includes(user.role) || user.extraPermissions.includes("assign");
export const canStage = (user: User) => user.role !== "COUNTRY_SUPPORT" || user.extraPermissions.includes("stage");
export const canDelete = (user: User) => isAdmin(user) || user.extraPermissions.includes("delete");
export const canPlan = (user: User) => user.role !== "COUNTRY_SUPPORT";
export const canShare = (user: User) => assignmentRoles.includes(user.role) || user.extraPermissions.includes("sharedViews");
const contactFields = new Set(["phones","whatsapp","email","website","instagram","facebook","googleBusiness","otherSocial","addressLine1","addressLine2","geo"]);
const assignmentFields = ["baId","tcId","rmId","feId"] as const;
const sortDate = (left?: string, right?: string) => (left ?? "\uffff").localeCompare(right ?? "\uffff");

export class DuplicateError extends Error {}
export function normalizedUrl(raw: string | undefined, instagram = false) {
  if (!raw?.trim()) return undefined;
  let trimmed = raw.trim();
  if (instagram && /^@?[\w.]+$/.test(trimmed)) trimmed = "instagram.com/" + trimmed.replace(/^@/,"");
  let url: URL;
  try { url = new URL(/^[\w+.-]+:/.test(trimmed) && !/^[\w.-]+:\d+/.test(trimmed) ? trimmed : "https://" + trimmed); }
  catch { throw Error("Enter a valid website or social link."); }
  if (!["https:", "http:"].includes(url.protocol) || !url.hostname.includes(".")) throw Error("Enter a valid website or social link.");
  url.protocol = "https:";
  return url.href;
}
export function normalizedPhone(input: string, country: string) {
  const compact = input.trim().replace(/[()\s-]/g,"");
  const value = compact.startsWith("+") ? compact : (country === "SG" ? "+65" : "+91") + compact;
  if (!/^\+[1-9]\d{7,14}$/.test(value)) throw Error("Enter a phone number in international format.");
  return value;
}
function compare(a: unknown,b: unknown) { return JSON.stringify(a) === JSON.stringify(b); }
function changesBetween(before: Record<string,unknown>, after: Record<string,unknown>) {
  return Object.keys(after).filter(k => !["updatedAt","createdAt","id"].includes(k) && !compare(before[k],after[k]))
    .map(field => ({field,from:before[field],to:after[field]}));
}
function addEvent(state: State, actorId: string, type: ActivityEvent["type"], verb: string, summary: string, accountId?: string, refId?: string, extra: Partial<ActivityEvent> = {}) {
  state.events.unshift({ id: id(), actorId, type, verb, summary, accountId, refId, at: stamp(), contactIds: [], ...extra });
}
function required<T>(value: T | undefined, reason = "This record is outside your scope or no longer available."): T {
  if (value === undefined) throw Error(reason);
  return value;
}
function assignedUsers(state: State, actor: User) {
  return state.users.filter(u => u.status === "WORKING" && (actor.role === "SUPER_ADMIN" || u.countryId === actor.countryId));
}
function scopedAccount(state: State, actor: User, accountId: string) {
  return required(state.accounts.find(a => a.id === accountId && !state.deleted.includes(a.id) && accountScope(state,actor,a)));
}
function getNote(state: State, actor: User, noteId: string) {
  const n = required(state.notes.find(n => n.id === noteId && !state.deleted.includes(n.id) && (n.visibility !== "Private" || n.authorId === actor.id)));
  scopedAccount(state,actor,n.accountId);
  return n;
}
function getTask(state: State, actor: User, taskId: string) {
  const t = required(state.tasks.find(t => t.id === taskId && !state.deleted.includes(t.id)));
  if (t.sourceNoteId) getNote(state,actor,t.sourceNoteId);
  if (t.accountId) scopedAccount(state,actor,t.accountId);
  else if (!taskEditable(actor,t,state.users)) throw Error("This is a personal task.");
  return t;
}
function getVisit(state: State, actor: User, visitId: string) {
  const v = required(state.visits.find(v => v.id === visitId && !state.deleted.includes(v.id)));
  scopedAccount(state,actor,v.accountId);
  if (!canPlan(actor) || (actor.role === "FIELD_EXECUTIVE" && v.assigneeId !== actor.id)) throw Error("You can only manage your assigned visits.");
  return v;
}
function validatePeople(state: State, actor: User, account: Account, requested: Partial<Account>) {
  const expected = { baId:"BUSINESS_ASSOCIATE",tcId:"TERRITORY_COORDINATOR",rmId:"RELATIONSHIP_MANAGER",feId:"FIELD_EXECUTIVE" } as const;
  for (const field of assignmentFields) {
    if (!(field in requested) || !account[field]) continue;
    const u = required(state.users.find(u => u.id === account[field] && u.role === expected[field] && u.countryId === account.countryId && u.status === "WORKING"), "Choose an eligible assignee.");
    if (u.territoryId !== account.territoryId || (!isAdmin(actor) && !isReport(state.users,u.id,actor.id))) throw Error("Choose an assignee in the account’s territory and your team.");
  }
  if (account.feId && account.rmId && !isReport(state.users,account.feId,account.rmId)) throw Error("The FE must report to the selected RM.");
  if (account.rmId && account.tcId && !isReport(state.users,account.rmId,account.tcId)) throw Error("The RM must report to the selected TC.");
}
function stageRequirements(state: State, account: Account, next: Stage) {
  const from = pipeline.findIndex(s=>s===account.stage);
  const to = pipeline.findIndex(s=>s===next);
  if (to < 0 || to <= from) return [];
  const result: string[] = [];
  const crosses = (value:Stage) => {
    const idx = pipeline.findIndex(s=>s===value);
    return idx > from && idx <= to;
  };
  if (crosses("Visited") && !state.visits.some(v=>v.accountId===account.id && v.status==="Completed" && !state.deleted.includes(v.id))) result.push("Complete a visit");
  if (crosses("Qualified")) {
    if (!state.links.some(l=>l.accountId===account.id && l.isDecisionMaker && !state.deleted.includes(l.contactId))) result.push("Add a decision-maker contact");
    if (account.qualification !== "Qualified") result.push("Set qualification to Qualified");
  }
  if (crosses("Onboarded") && !account.partnerAccountId) result.push("Link a Partner account");
  if (crosses("Activated") && !state.partner[account.id]?.saleAt && !state.partner[account.id]?.appointmentAt) result.push("Record a first Partner appointment or sale");
  if (crosses("Subscribed") && account.subscription !== "Active") result.push("Set subscription to Active");
  return result;
}
function chooseAssignee(state: State, actor: User, assigneeId: string, account?: Account) {
  const u = required(assignedUsers(state,actor).find(x=>x.id===assigneeId),"Choose an eligible assignee.");
  if (u.id !== actor.id) {
    if (actor.role === "FIELD_EXECUTIVE" || ((!isAdmin(actor) && actor.role !== "COUNTRY_SUPPORT") && !isReport(state.users,u.id,actor.id))) throw Error("You can only assign work within your scope.");
    if (account && u.countryId && u.countryId !== account.countryId) throw Error("The assignee must cover this account’s country.");
    if (account && u.territoryId && u.territoryId !== account.territoryId) throw Error("The assignee must cover this account’s territory.");
  }
  return u;
}
function validateContacts(state: State, accountId: string | undefined, ids: string[]) {
  if (ids.some(contactId=>state.deleted.includes(contactId) || !state.links.some(l=>l.accountId===accountId && l.contactId===contactId))) throw Error("Select contacts linked to this account.");
}

function buildTask(state: State, actorId: string, input: TaskInput): Task {
  const now = stamp();
  const task: Task = {
    id:id(), title:input.title.trim(), description:input.description, type:input.type ?? "To-do",
    status:input.status ?? "To do", priority:input.priority ?? "Medium", dueAt:input.dueAt,
    dueHasTime:input.dueHasTime ?? Boolean(input.dueAt), originalDueAt:input.dueAt, rescheduleCount:0,
    assigneeId:input.assigneeId ?? actorId, watcherIds:input.watcherIds ?? [],
    accountId:input.accountId, contactIds:input.contactIds ?? [], reminderMinutesBefore:input.reminderMinutesBefore,
    sourceNoteId:input.sourceNoteId, sourceBlockId:input.sourceBlockId, systemRule:input.systemRule, recurrence:input.recurrence,
    createdAt:now, updatedAt:now, createdBy:actorId,
    completedAt:input.status === "Done" ? now : undefined, completedBy:input.status === "Done" ? actorId : undefined,
  };
  state.tasks.push(task);
  const note = input.sourceNoteId && state.notes.find(x=>x.id===input.sourceNoteId);
  addEvent(state,actorId,"task","task.created","Created task · "+task.title,task.accountId,task.id,{contactIds:task.contactIds,audienceId:note && note.visibility==="Private" ? note.authorId : undefined});
  return task;
}

function updateTask(state: State, actor: User, previous: Task, input: Partial<Task>) {
  if (!taskEditable(actor,previous,state.users)) throw Error("You do not have permission to edit this task.");
  const t = { ...previous, ...input, id:previous.id, updatedAt:stamp() };
  if (!t.title.trim()) throw Error("Enter a task title.");
  const account = t.accountId ? scopedAccount(state,actor,t.accountId) : undefined;
  if (!account && t.type !== "To-do") throw Error("Link this type of task to an account.");
  if (input.assigneeId && input.assigneeId !== previous.assigneeId) chooseAssignee(state,actor,input.assigneeId,account);
  validateContacts(state,t.accountId,t.contactIds);
  const note = t.sourceNoteId ? state.notes.find(n=>n.id===t.sourceNoteId) : undefined;
  if (note?.visibility==="Private" && t.assigneeId!==note.authorId) throw Error("A private note’s tasks must stay with its author.");
  const diff=changesBetween({...previous},{...t});
  if (!diff.length) return previous;
  const rescheduled = t.dueAt !== previous.dueAt;
  if (rescheduled) {
    t.originalDueAt = previous.originalDueAt ?? previous.dueAt ?? t.dueAt;
    t.rescheduleCount = previous.rescheduleCount + 1;
  }
  const done = t.status === "Done" && previous.status !== "Done";
  if (done) { t.completedAt = stamp(); t.completedBy = actor.id; }
  if (t.status!=="Done") { t.completedAt=undefined; t.completedBy=undefined; }
  state.tasks[state.tasks.indexOf(previous)] = t;
  addEvent(state,actor.id,"task",done?"task.completed":rescheduled?"task.rescheduled":"task.updated",(done?"Completed":rescheduled?"Rescheduled":"Updated") + " task · " + t.title,t.accountId,t.id,{changes:diff,contactIds:t.contactIds,audienceId:note?.visibility === "Private" ? note.authorId : undefined});
  if (done && t.recurrence && t.dueAt) {
    const date=new Date(t.dueAt);
    if(t.recurrence.unit==="month") date.setUTCMonth(date.getUTCMonth()+t.recurrence.every);
    else date.setUTCDate(date.getUTCDate()+t.recurrence.every*(t.recurrence.unit==="week"?7:1));
    buildTask(state,actor.id,{...t,status:"To do",dueAt:date.toISOString(),sourceNoteId:undefined,sourceBlockId:undefined});
  }
  return t;
}
function getZone(state: State, country?: string) { return state.countries.find(c=>c.id===country)?.timezone ?? "Asia/Kolkata"; }

function setMissed(state: State, actorId: string, visit: Visit, reason: string) {
  if (!["Scheduled","Checked in"].includes(visit.status)) throw Error("Only a pending visit can be marked missed.");
  const status = visit.status;
  visit.status = "Missed"; visit.missedReason = reason;
  addEvent(state,actorId,"visit","visit.missed","Missed visit · "+visit.purpose,visit.accountId,visit.id,{changes:[{field:"status",from:status,to:"Missed"}]});
  const account = state.accounts.find(a=>a.id===visit.accountId);
  if (!account) return;
  const dueAt=toUtc(localDate(Date.now()+dayMs,getZone(state,account.countryId))+"T10:00",getZone(state,account.countryId));
  buildTask(state,actorId,{title:"Reschedule visit",type:"Visit",accountId:account.id,assigneeId:visit.assigneeId,priority:"High",dueAt,description:reason});
}

function maintain(state: State) {
  const before=(value: string | undefined, days: number)=>!value||Date.parse(value)<Date.now()-days*dayMs;
  const taskMap=new Map(state.tasks.filter(t=>t.systemRule&&t.accountId&&!state.deleted.includes(t.id)).map(t=>[t.accountId+"|"+t.systemRule,t]));
  const lastVisit=new Map<string,string>();
  for(const v of state.visits) {
    if(state.deleted.includes(v.id)) continue;
    if(v.status==="Completed" && (!lastVisit.has(v.accountId)||v.scheduledAt>lastVisit.get(v.accountId)!)) lastVisit.set(v.accountId,v.scheduledAt);
    if(!["Scheduled","Checked in"].includes(v.status)) continue;
    const a=state.accounts.find(a=>a.id===v.accountId&&!state.deleted.includes(a.id));
    if(a && localDate(v.scheduledAt,getZone(state,a.countryId))<localDate(Date.now(),getZone(state,a.countryId))) setMissed(state,"system",v,"Visit was not completed by the end of the scheduled day.");
  }
  for(const a of state.accounts) {
    if(state.deleted.includes(a.id)) continue;
    const p=state.partner[a.id];
    const registered=["Onboarded","Activated","Subscribed"].includes(a.stage);
    const checks: [string,string,boolean | undefined][]=[
      ["SETUP_INCOMPLETE","Complete the venue profile",p && !p.profile],["OFFPEAK_NOT_SET","Set off-peak hours",p && !p.offPeak],
      ["BANK_MISSING","Add payout bank details",p && !p.bank],["NO_MONTHLY_TARGET","Set a monthly sales target",p && !p.monthlyTarget],
      ["STAFF_LT_2","Add at least two staff members",p && p.staff<2],["SUBSCRIPTION_PENDING","Follow up on the subscription",!["Active","Exempt"].includes(a.subscription)],
      ["NO_SALE_7D","Follow up on low sales activity",p && before(p.saleAt,7)],["NO_APPT_7D","Follow up on low booking activity",p && before(p.appointmentAt,7)],
      ["CATALOG_LT_10","Add at least ten catalog services",p && p.services<10],["VOUCHER_LT_2","Set up two active vouchers",p && p.vouchers<2],
      ["NO_PROMO_60D","Review promo code adoption",p && before(p.promoAt,60)],["PRODUCT_LT_2","Add at least two products",p && p.products<2],
      ["EASYSHARE_LT_2","Set up Easy Share options",p && p.share<2],["NO_CREATIVE_30D","Review Creative Studio adoption",p && before(p.creativeAt,30)],
      ["NO_ADS_60D","Review Ads Manager adoption",p && before(p.adsAt,60)],["NO_MESSAGE_30D","Review Message Centre adoption",p && before(p.messageAt,30)],
      ["NO_FEATURED_60D","Review Get Featured adoption",p && before(p.featuredAt,60)],["NOT_VISITED_30D","Arrange a venue visit",before(lastVisit.get(a.id),30)],
    ];
    checks.forEach(([code,title,fails],i)=>{
      const old=taskMap.get(a.id+"|"+code);
      if(registered && fails && a.feId && (!old || !isOpen(old.status))) {
        const dueAt=toUtc(localDate(Date.now()+dayMs*2,getZone(state,a.countryId))+"T10:00",getZone(state,a.countryId));
        if(!old) buildTask(state,"system",{title,accountId:a.id,assigneeId:a.feId,type:i<6?"Setup (system)":"Growth (system)",priority:i<6?"Critical":"Medium",systemRule:code,dueAt});
        else if(old.completedBy==="system") {
          Object.assign(old,{status:"To do",assigneeId:a.feId,dueAt,originalDueAt:dueAt,completedAt:undefined,completedBy:undefined,updatedAt:stamp()});
          addEvent(state,"system","task","task.reopened","Reopened task · "+old.title,a.id,old.id);
        }
      }
      if(old && isOpen(old.status) && (!registered || fails===false)) {
        Object.assign(old,{status:"Done",completedAt:stamp(),completedBy:"system"});
        addEvent(state,"system","task","task.completed","Resolved system task · "+old.title,a.id,old.id);
      }
    });
  }
}

const DB_NAME="da-salon-console-v1";
function openStore(): Promise<IDBDatabase> {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(DB_NAME,1);
    request.onupgradeneeded=()=>request.result.createObjectStore("workspace");
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}
function readStore(db: IDBDatabase): Promise<State | undefined> {
  return new Promise((resolve,reject)=>{
    const r=db.transaction("workspace").objectStore("workspace").get("records");
    r.onsuccess=()=>resolve(r.result); r.onerror=()=>reject(r.error);
  });
}
export class WorkspaceRepository implements AccountsRepo, TasksRepo, NotesRepo, ContactsRepo, VisitsRepo {
  private state: State;
  private db?: IDBDatabase;
  private currentId: string;
  private persistenceError = "";
  private listeners = new Set<() => void>();
  private revision = 0;
  constructor(state: State, userId = demoUserId, db?: IDBDatabase) {
    this.state=state; this.currentId=userId; this.db=db;
    maintain(this.state);
  }
  static async open() {
    let db: IDBDatabase | undefined;
    let state: State | undefined;
    let selected: string | null = null;
    try { selected=localStorage.getItem("da-salon-user"); } catch {}
    try { db=await openStore(); state=await readStore(db); } catch {}
    await new Promise(resolve=>setTimeout(resolve,150));
    const repo=new WorkspaceRepository(state ?? makeSeed(),selected ?? demoUserId,db);
    if (!db) repo.persistenceError="Browser storage is unavailable. Changes last until this tab closes.";
    repo.persist();
    return repo;
  }
  get actor() { return this.state.users.find(u=>u.id===this.currentId) ?? this.state.users.find(u=>u.id===demoUserId)!; }
  get error() { return this.persistenceError; }
  personas() { return this.state.users.filter(u=>u.status==="WORKING"); }
  subscribe = (callback: () => void) => { this.listeners.add(callback); return ()=>this.listeners.delete(callback); };
  version = () => this.revision;
  private notify() { this.revision++; this.listeners.forEach(fn=>fn()); }
  private persist() {
    if (!this.db) return;
    try {
      const tx=this.db.transaction("workspace","readwrite");
      tx.objectStore("workspace").put(this.state,"records");
      tx.onerror=()=>{ this.persistenceError="Your changes are in memory. Browser storage could not save them."; this.notify(); };
    } catch { this.persistenceError="Your changes are in memory. Browser storage could not save them."; }
  }
  private change<T>(action:(state:State,actor:User)=>T, refresh=false) {
    const state=structuredClone(this.state);
    const result=action(state,this.actor);
    if(refresh) maintain(state);
    this.state=state; this.persist(); this.notify();
    return result;
  }
  refresh() { this.change(()=>undefined,true); }
  switchUser(userId: string) {
    const user=required(this.personas().find(u=>u.id===userId));
    this.currentId=user.id;
    try {localStorage.setItem("da-salon-user",userId);} catch {}
    this.notify();
  }
  snapshot(): ScopedRecords {
    const s = this.state;
    const user = this.actor;
    const gone = new Set(s.deleted);
    const visible=s.accounts.filter(a=>!gone.has(a.id)&&accountScope(s,user,a));
    const accountIds=new Set(visible.map(a=>a.id));
    const notes=s.notes.filter(n=>!gone.has(n.id)&&accountIds.has(n.accountId)&&(n.visibility!=="Private"||n.authorId===user.id));
    const notesIds=new Set(notes.map(n=>n.id));
    const tasks=s.tasks.filter(t=>!gone.has(t.id)&&(t.accountId?accountIds.has(t.accountId):taskEditable(user,t,s.users))&&(!t.sourceNoteId||notesIds.has(t.sourceNoteId)));
    const events=s.events.filter(e=>e.accountId&&accountIds.has(e.accountId)&&(!e.audienceId||e.audienceId===user.id)).sort((a,b)=>b.at.localeCompare(a.at));
    const taskMap=new Map<string,Task[]>();
    for(const t of tasks) if(t.accountId&&isOpen(t.status)){
      const list=taskMap.get(t.accountId)??[]; list.push(t); taskMap.set(t.accountId,list);
    }
    const activity=new Map<string,ActivityEvent>();
    for(const e of events) if(e.accountId && !activity.has(e.accountId)) activity.set(e.accountId,e);
    const accounts=visible.map(a=>{
      const open=taskMap.get(a.id)??[];
      return {...a,nextTask:open.sort((x,y)=>sortDate(x.dueAt,y.dueAt))[0],lastTouch:activity.get(a.id),openTaskCount:open.length,overdueTaskCount:open.filter(t=>overdue(t.dueAt)).length};
    });
    const links=s.links.filter(l=>accountIds.has(l.accountId)&&!gone.has(l.contactId));
    const contactIds=new Set(links.map(l=>l.contactId));
    const preferences=s.preferences[user.id]??defaultPreferences;
    return {user,users:assignedUsers(s,user),accounts,notes,tasks,links,events,
      visits:s.visits.filter(v=>accountIds.has(v.accountId)&&!gone.has(v.id)),
      contacts:s.contacts.filter(c=>contactIds.has(c.id)),countries:s.countries,
      territories:s.territories.filter(t=>user.role==="SUPER_ADMIN"||(!user.territoryId?t.countryId===user.countryId:t.id===user.territoryId)),
      preferences:{...preferences,favorites:preferences.favorites.filter(id=>accountIds.has(id))},
      views:s.views.filter(v=>v.ownerId===user.id||v.sharedWithRoles?.includes(user.role)),
      timezone:getZone(s,user.countryId),
    };
  }
  stageGaps(accountId: string,next:Stage) { return stageRequirements(this.state,scopedAccount(this.state,this.actor,accountId),next); }
  setStage(accountId:string,stage:Stage) {
    const a=scopedAccount(this.state,this.actor,accountId);
    this.saveAccount({...a,stage},accountId);
  }
  saveAccount(input: AccountInput, existingId?: string, allowDuplicate = false, moveTasks = false) {
    return this.change((s,u)=>{
      const previous=existingId?scopedAccount(s,u,existingId):undefined;
      const now=stamp();
      const countryId=input.countryId;
      if(u.role!=="SUPER_ADMIN" && countryId!==u.countryId) throw Error("Choose a country within your scope.");
      if(previous && previous.countryId!==countryId) throw Error("The account country cannot change in this workflow.");
      if(!input.name.trim() || !input.city.trim() || !input.addressLine1.trim() || !input.state.trim()) throw Error("Name, address, city and state are required.");
      if(!/^\d{6}$/.test(input.pincode)) throw Error("Enter a six-digit postal code.");
      const territory=s.territories.find(t=>t.countryId===countryId&&t.pincodes.includes(input.pincode));
      if(u.territoryId && territory?.id!==u.territoryId) throw Error("Choose a postal code within your territory.");
      const recordId=previous?.id??id();
      const inferred: Partial<Account> = { territoryId:territory?.id,baId:territory?.baUserId };
      if(!previous && territory) {
        const tc=s.users.find(x=>x.territoryId===territory.id&&x.role==="TERRITORY_COORDINATOR");
        if(tc) inferred.tcId=tc.id;
        if(u.role==="RELATIONSHIP_MANAGER") inferred.rmId=u.id;
        if(u.role==="FIELD_EXECUTIVE") { inferred.feId=u.id; inferred.rmId=u.reportsToId; }
      }
      const a:Account={
        id:recordId,displayCode:previous?.displayCode ?? "V-"+String(s.accounts.length+1).padStart(3,"0"),
        stage:"Prospect",stageChangedAt:now,priority:"Medium",qualification:"Unqualified",phones:[],
        subscription:"None",onboardingFeeExempt:false,labels:[],createdAt:now,updatedAt:now,createdBy:u.id,
        ...previous,...inferred,...input,name:input.name.trim(),countryId,
      };
      a.id=recordId; a.updatedAt=now;
      if (previous) { a.createdAt=previous.createdAt; a.createdBy=previous.createdBy; }
      if (!stages.includes(a.stage)) throw Error("Choose a valid stage.");
      a.phones=a.phones.map(p=>({...p,e164:normalizedPhone(p.e164,countryId)}));
      if(a.whatsapp) a.whatsapp=normalizedPhone(a.whatsapp,countryId);
      a.website=normalizedUrl(a.website); a.instagram=normalizedUrl(a.instagram,true);
      a.facebook=normalizedUrl(a.facebook); a.googleBusiness=normalizedUrl(a.googleBusiness);
      a.otherSocial=a.otherSocial?.map(entry=>({label:entry.label,url:normalizedUrl(entry.url)!})).filter(entry=>entry.url);
      if(a.qualification==="Disqualified"&&!a.disqualReason) throw Error("Choose a disqualification reason.");
      if(previous) {
        const details=changesBetween({...previous},{...a});
        if(u.role==="COUNTRY_SUPPORT" && details.some(c=>!contactFields.has(c.field))) throw Error("Country Support can edit account contact details.");
        if(a.stage!==previous.stage && !canStage(u)) throw Error("You cannot change account stage.");
        const changed=assignmentFields.filter(field=>previous[field]!==a[field]);
        if(changed.length && !canAssign(u)) throw Error("You cannot change account assignments.");
        if(changed.includes("baId")&&!isAdmin(u)) throw Error("Only country or platform administrators can assign a BA.");
        validatePeople(s,u,a,Object.fromEntries(changed.map(k=>[k,a[k]])));
        if(a.stage!==previous.stage) {
          const gaps=stageRequirements(s,{...a,stage:previous.stage},a.stage);
          if(gaps.length) throw Error(gaps.join(" · "));
          a.stageChangedAt=now;
        }
        if(a.territoryId!==previous.territoryId && !canAssign(u)) throw Error("You cannot transfer this account.");
        if(a.territoryId!==previous.territoryId) validatePeople(s,u,a,a);
      } else {
        if(a.stage!=="Prospect") throw Error("New accounts start at Prospect.");
        validatePeople(s,u,a,canAssign(u)?input:{});
      }
      if(!accountScope(s,u,a) && (!previous || !isAdmin(u))) throw Error("The resulting account is outside your scope.");
      const phoneSet=new Set(a.phones.map(p=>p.e164));
      const duplicate=s.accounts.find(x=>x.id!==recordId&&!s.deleted.includes(x.id)&&accountScope(s,u,x)&&(
        (x.name.toLowerCase()===a.name.toLowerCase()&&x.pincode===a.pincode)||x.phones.some(p=>phoneSet.has(p.e164))||(a.website&&x.website===a.website)));
      if(duplicate&&!allowDuplicate && (!previous || a.name!==previous.name || a.pincode!==previous.pincode||!compare(a.phones,previous.phones)||a.website!==previous.website)) throw new DuplicateError("Possible duplicate · "+duplicate.name+". Review the record or choose Save anyway.");
      if(previous){
        const diff=changesBetween({...previous},{...a});
        if(!diff.length) return previous;
        s.accounts[s.accounts.indexOf(previous)]=a;
        const stage=previous.stage!==a.stage;
        addEvent(s,u.id,stage?"stage":"property",stage?"stage.changed":"account.updated",stage?"Stage changed · "+previous.stage+" → "+a.stage:"Updated account · "+diff.slice(0,4).map(x=>x.field).join(", "),a.id,a.id,{changes:diff});
        if(moveTasks && previous.feId!==a.feId && a.feId) for(const task of s.tasks.filter(t=>t.accountId===a.id&&t.assigneeId===previous.feId&&isOpen(t.status)&&!s.deleted.includes(t.id))) {
          const linked=task.sourceNoteId?s.notes.find(n=>n.id===task.sourceNoteId):undefined;
          if(linked?.visibility==="Private") continue;
          task.assigneeId=a.feId; task.updatedAt=now;
          addEvent(s,u.id,"task","task.reassigned","Reassigned task · "+task.title,a.id,task.id,{changes:[{field:"assigneeId",from:previous.feId,to:a.feId}]});
        }
      } else {
        s.accounts.unshift(a);
        addEvent(s,u.id,"account","account.created","Created account · "+a.name,a.id,a.id);
      }
      return a;
    },true);
  }
  bulkAccounts(ids: string[], patch: Partial<Account>) {
    const draft=new WorkspaceRepository(structuredClone(this.state),this.actor.id);
    for(const recordId of ids){
      const a=scopedAccount(draft.state,draft.actor,recordId);
      draft.saveAccount({...a,...patch},recordId);
    }
    this.state=draft.state; this.persist(); this.notify();
  }
  claim(accountId: string) {
    this.change((s,u)=>{
      const a=scopedAccount(s,u,accountId);
      if(!u.territoryId||a.feId||a.stage!=="Prospect") throw Error("Only an unassigned prospect can be claimed.");
      if(u.role==="FIELD_EXECUTIVE"){a.feId=u.id;a.rmId=u.reportsToId;}
      else {
        const fe=s.users.find(x=>x.role==="FIELD_EXECUTIVE"&&x.territoryId===a.territoryId&&isReport(s.users,x.id,u.id));
        if(!fe) throw Error("No available field executive reports to you.");
        a.feId=fe.id; a.rmId=fe.reportsToId;
      }
      addEvent(s,u.id,"property","account.claimed","Claimed prospect · "+a.name,a.id,a.id,{changes:[{field:"feId",from:undefined,to:a.feId}]});
    });
  }
  finance(accountId:string,action:"waive"|"extend",days=14) {
    this.change((s,u)=>{
      if(!isAdmin(u)&&!u.extraPermissions.includes("finance")) throw Error("Only administrators can update onboarding terms.");
      const a=scopedAccount(s,u,accountId);
      if(action==="waive") {
        if (a.onboardingFeeExempt) return;
        a.onboardingFeeExempt=true;
        addEvent(s,u.id,"subscription","account.fee_exempt","Exempted onboarding fee",a.id,a.id,{changes:[{field:"onboardingFeeExempt",from:false,to:true}]});
      } else {
        if(!Number.isInteger(days)||days<1||days>365) throw Error("Choose between 1 and 365 days.");
        const old=a.trialEndsAt;
        a.trialEndsAt=new Date(Math.max(Date.parse(old??"")||0,Date.now())+days*dayMs).toISOString();
        addEvent(s,u.id,"subscription","account.trial_extended","Extended trial by "+days+" days",a.id,a.id,{changes:[{field:"trialEndsAt",from:old,to:a.trialEndsAt}]});
      }
    },true);
  }
  recordPartnerActivity(accountId:string, kind:"appointment"|"sale") {
    this.change((s,u)=>{
      const a=scopedAccount(s,u,accountId);
      if(!canStage(u)||!a.partnerAccountId) throw Error("Link the Partner account before recording activity.");
      const p=s.partner[a.id]??{profile:false,offPeak:false,bank:false,monthlyTarget:false,staff:0,services:0,vouchers:0,products:0,share:0};
      s.partner[a.id]={...p,[kind === "appointment" ? "appointmentAt" : "saleAt"]:stamp()};
      addEvent(s,u.id,"partner","partner."+kind,"Recorded Partner "+kind+" (demo)",a.id,a.id);
    },true);
  }
  saveTask(input: TaskInput, existingId?: string) {
    return this.change((s,u)=>{
      if(existingId) return updateTask(s,u,getTask(s,u,existingId),input);
      if(!input.title.trim()) throw Error("Enter a task title.");
      const account=input.accountId?scopedAccount(s,u,input.accountId):undefined;
      if(!account && input.type && input.type!=="To-do") throw Error("Link this type of task to an account.");
      if(input.sourceNoteId) getNote(s,u,input.sourceNoteId);
      chooseAssignee(s,u,input.assigneeId??u.id,account);
      validateContacts(s,input.accountId,input.contactIds??[]);
      return buildTask(s,u.id,input);
    });
  }
  bulkTasks(ids:string[],patch:Partial<Task>) {
    this.change((s,u)=>{ for(const taskId of ids) updateTask(s,u,getTask(s,u,taskId),patch); });
  }
  shiftTasks(ids:string[],days:number) {
    if(!Number.isInteger(days) || days < -365 || days > 365) throw Error("Choose a whole number from -365 to 365.");
    this.change((s,u)=>{
      for(const taskId of ids) {
        const t=getTask(s,u,taskId);
        const dueAt=new Date((t.dueAt?Date.parse(t.dueAt):Date.now())+days*dayMs).toISOString();
        updateTask(s,u,t,{dueAt,dueHasTime:true});
      }
    });
  }
  addTasksToAccounts(ids:string[],title:string) {
    if(!title.trim()) throw Error("Enter a task title.");
    this.change((s,u)=>{
      for(const accountId of ids) {
        const account=scopedAccount(s,u,accountId);
        const zone=getZone(s,account.countryId);
        const dueAt=toUtc(localDate(Date.now()+dayMs,zone)+"T10:00",zone);
        buildTask(s,u.id,{title,accountId,assigneeId:u.id,dueAt,reminderMinutesBefore:30});
      }
    });
  }
  saveNote(input: NoteInput, existingId?: string, visitId?: string, photos: string[] = []) {
    return this.change((s,u)=>{
      const a=scopedAccount(s,u,input.accountId);
      if(!input.title.trim()) throw Error("Enter a note title.");
      const old=existingId?getNote(s,u,existingId):undefined;
      if(old && (!noteEditable(u,old)||old.accountId!==input.accountId)) throw Error("You cannot edit this note.");
      validateContacts(s,a.id,input.contactIds);
      if(input.attendeeUserIds.some(userId=>!assignedUsers(s,u).some(x=>x.id===userId))) throw Error("Choose attendees in your scope.");
      if(input.visitReport?.kind==="Registered" && Object.values(input.visitReport.sections).some(r=>r.score<0 || r.score>10 || !Number.isFinite(r.score))) throw Error("Visit scores must be between 0 and 10.");
      if(input.visitReport?.kind==="Prospective" && !input.visitReport.contactName.trim()) throw Error("Enter the name of the contact you met.");
      if(input.visibility==="Private"&&old?.actionItemTaskIds.some(taskId=>s.tasks.find(t=>t.id===taskId)?.assigneeId!==old.authorId)) throw Error("Reassign shared action items before making this note private.");
      const now=stamp();
      const revision=old&&!compare(old.body,input.body)?[{at:now,by:u.id,body:old.body},...old.revisions].slice(0,20):old?.revisions??[];
      const n:Note={ pinned:false, actionItemTaskIds:[],comments:[], ...old,...input,id:old?.id??id(),title:input.title.trim(),
        authorId:old?.authorId??u.id,createdAt:old?.createdAt??now,createdBy:old?.createdBy??u.id,updatedAt:now,revisions:revision };
      if(old) s.notes[s.notes.indexOf(old)]=n; else s.notes.unshift(n);
      if(n.visibility==="Private" && old?.visibility!=="Private"){
        for(const event of s.events) if(event.refId===n.id||n.actionItemTaskIds.includes(event.refId??"")) event.audienceId=n.authorId;
      }
      addEvent(s,u.id,n.type==="Follow-up call"?"call":"note",old?"note.updated":"note.created",(old?"Updated note · ":"Added note · ")+n.title,a.id,n.id,{contactIds:n.contactIds,audienceId:n.visibility==="Private"?n.authorId:undefined,changes:old?changesBetween({...old},{...n}).filter(c=>c.field!=="body"):undefined});
      if(n.visitReport?.kind==="Registered"&&n.visibility==="Team") {
        const metrics=Object.values(n.visitReport.sections);
        a.healthScore=Math.round(metrics.reduce((total,x)=>total+x.score,0)/metrics.length*10)/10;
      }
      if(visitId) {
        const v=getVisit(s,u,visitId);
        if(v.accountId!==n.accountId||!["Scheduled","Checked in"].includes(v.status)||n.visibility==="Private"||n.type!=="Field visit"||!n.visitReport) {
          throw Error("Attach a team-visible field visit report for this account.");
        }
        const previous=v.status;
        v.status="Completed";v.noteId=n.id;v.photos=photos;
        addEvent(s,u.id,"visit","visit.completed","Completed visit · "+v.purpose,v.accountId,v.id,{
          contactIds:n.contactIds,changes:[{field:"status",from:previous,to:"Completed"},{field:"noteId",from:undefined,to:n.id}],
        });
      }
      return n;
    },Boolean(visitId));
  }
  makeNoteTask(noteId:string,title:string,blockId:string,assigneeId?:string,dueAt?:string) {
    return this.change((s,u)=>{
      const n=getNote(s,u,noteId);
      if(!noteEditable(u,n)) throw Error("You cannot edit this note.");
      if(!title.trim()) throw Error("Enter an action item.");
      const existing=s.tasks.find(t=>t.sourceNoteId===n.id&&t.sourceBlockId===blockId&&!s.deleted.includes(t.id));
      if(existing) return existing;
      if(n.visibility==="Private" && assigneeId && assigneeId!==u.id) throw Error("A private action item can only be assigned to you.");
      chooseAssignee(s,u,assigneeId??u.id,scopedAccount(s,u,n.accountId));
      const defaultAt=toUtc(localDate(Date.now()+dayMs,getZone(s,u.countryId))+"T10:00",getZone(s,u.countryId));
      const t=buildTask(s,u.id,{title,accountId:n.accountId,contactIds:n.contactIds,assigneeId, dueAt:dueAt??defaultAt,sourceNoteId:n.id,sourceBlockId:blockId,reminderMinutesBefore:30});
      n.actionItemTaskIds.push(t.id);
      return t;
    });
  }
  comment(noteId:string,text:string) {
    this.change((s,u)=>{
      const n=getNote(s,u,noteId);
      if(!text.trim()) return;
      n.comments.push({id:id(),by:u.id,at:stamp(),text:text.trim()});
      addEvent(s,u.id,"note","note.commented","Commented on note · "+n.title,n.accountId,n.id,{audienceId:n.visibility==="Private"?n.authorId:undefined});
    });
  }
  saveContact(input:ContactInput,accountId:string,link:Partial<AccountContact>,existingId?:string,allowDuplicate=false) {
    return this.change((s,u)=>{
      const a=scopedAccount(s,u,accountId);
      const old=existingId?required(s.contacts.find(c=>c.id===existingId&&!s.deleted.includes(c.id))):undefined;
      if(old) {
        const existingLinks=s.links.filter(l=>l.contactId===old.id&&!s.deleted.includes(l.accountId));
        if(!existingLinks.some(l=>l.accountId===a.id)||existingLinks.some(l=>!accountScope(s,u,s.accounts.find(x=>x.id===l.accountId)!))) throw Error("This contact includes associations outside your edit scope.");
      }
      if(!input.name.trim()) throw Error("Enter a contact name.");
      const phones=input.phones.map(p=>({...p,e164:normalizedPhone(p.e164,a.countryId)}));
      const found=s.contacts.find(c=>c.id!==existingId&&!s.deleted.includes(c.id) && s.links.some(l=>l.contactId===c.id&&l.accountId===a.id)&&
        ((input.email&&c.email?.toLowerCase()===input.email.toLowerCase())||c.phones.some(p=>phones.some(x=>x.e164===p.e164))));
      if(found&&!allowDuplicate&&!old) throw new DuplicateError("Possible duplicate · "+found.name+".");
      const now=stamp();
      const c:Contact={...old,...input, name:input.name.trim(),phones,instagram:normalizedUrl(input.instagram,true),id:old?.id??id(),
        createdAt:old?.createdAt??now,updatedAt:now,createdBy:old?.createdBy??u.id};
      if(old)s.contacts[s.contacts.indexOf(old)]=c; else s.contacts.unshift(c);
      const index=s.links.findIndex(l=>l.contactId===c.id&&l.accountId===accountId);
      const baseLink=index<0?{role:"Other" as const,isDecisionMaker:false,isPrimary:false}:s.links[index];
      const association:AccountContact={...baseLink,...link,accountId,contactId:c.id};
      if(association.isPrimary) for(const other of s.links) if(other.accountId===accountId&&other.contactId!==c.id) other.isPrimary=false;
      if(index<0)s.links.push(association);else s.links[index]=association;
      addEvent(s,u.id,"contact",old?"contact.updated":"contact.created",(old?"Updated contact · ":"Added contact · ")+c.name,a.id,c.id,{contactIds:[c.id],changes:old?changesBetween({...old},{...c}):undefined});
      return c;
    });
  }
  linkContact(contactId:string,accountId:string,role:AccountContact["role"]) {
    this.change((s,u)=>{
      const a=scopedAccount(s,u,accountId);
      const c=required(s.contacts.find(c=>c.id===contactId&&!s.deleted.includes(c.id)));
      if(s.links.some(l=>l.accountId===accountId&&l.contactId===contactId)) return;
      if(!s.links.some(l=>l.contactId===contactId&&s.accounts.some(a=>a.id===l.accountId&&!s.deleted.includes(a.id)&&accountScope(s,u,a)))) throw Error("This contact is outside your scope.");
      s.links.push({accountId,contactId,role,isPrimary:false,isDecisionMaker:false});
      addEvent(s,u.id,"contact","contact.linked","Linked contact · "+c.name,a.id,c.id,{contactIds:[c.id]});
    });
  }
  mergeContacts(source:string,target:string) {
    this.change((s,u)=>{
      if(!canDelete(u)||source===target) throw Error("Choose two different contacts. Contact merge requires record deletion permission.");
      const from=required(s.contacts.find(c=>c.id===source&&!s.deleted.includes(c.id)));
      const into=required(s.contacts.find(c=>c.id===target&&!s.deleted.includes(c.id)));
      const all=s.links.filter(l=>[source,target].includes(l.contactId)&&!s.deleted.includes(l.accountId));
      for(const link of all) scopedAccount(s,u,link.accountId);
      into.phones=[...into.phones,...from.phones.filter(a=>!into.phones.some(b=>b.e164===a.e164))];
      into.email??=from.email; into.dnd ||=from.dnd; into.dndReason??=from.dndReason; into.updatedAt=stamp();
      for(const association of all.filter(l=>l.contactId===source)){
        const existing=s.links.find(l=>l.contactId===target&&l.accountId===association.accountId);
        if(existing){existing.isPrimary||=association.isPrimary;existing.isDecisionMaker||=association.isDecisionMaker;}
        else s.links.push({...association,contactId:target});
        addEvent(s,u.id,"contact","contact.merged","Merged contact · "+from.name+" → "+into.name,association.accountId,target,{contactIds:[target]});
      }
      s.links=s.links.filter(l=>l.contactId!==source);
      for(const record of [...s.notes,...s.tasks,...s.events]) if(record.contactIds.includes(source)) record.contactIds=[...new Set(record.contactIds.map(cid=>cid===source?target:cid))];
      s.deleted.push(source);
    });
  }
  saveVisit(input:VisitInput,existingId?:string) {
    return this.change((s,u)=>{
      if(!canPlan(u)) throw Error("You cannot schedule visits.");
      const a=scopedAccount(s,u,input.accountId);
      const existing=existingId?getVisit(s,u,existingId):undefined;
      if(existing&&(!["Scheduled","Checked in"].includes(existing.status)||existing.accountId!==a.id)) throw Error("Only pending visits can be rescheduled.");
      if(!Number.isFinite(Date.parse(input.scheduledAt))) throw Error("Choose a valid visit date and time.");
      const assignee=chooseAssignee(s,u,input.assigneeId,a);
      if(assignee.role!=="FIELD_EXECUTIVE") throw Error("Assign the visit to a field executive.");
      const now=stamp();
      const v:Visit={...existing,...input,id:existing?.id??id(),createdAt:existing?.createdAt??now,createdBy:existing?.createdBy??u.id,
        status:existing?.status??"Scheduled",originalScheduledAt:existing?.originalScheduledAt??input.scheduledAt,photos:existing?.photos??[],rmId:input.rmJoins?a.rmId:undefined};
      if(existing) s.visits[s.visits.indexOf(existing)]=v; else s.visits.push(v);
      addEvent(s,u.id,"visit",existing?"visit.rescheduled":"visit.scheduled",(existing?"Rescheduled visit · ":"Scheduled visit · ")+v.purpose,a.id,v.id,{changes:existing?changesBetween({...existing},{...v}):undefined});
      return v;
    },true);
  }
  checkIn(visitId:string,geo?:NonNullable<Visit["checkIn"]>["geo"]) {
    this.change((s,u)=>{
      const v=getVisit(s,u,visitId);
      if(v.status!=="Scheduled") throw Error("Only a scheduled visit can be checked in.");
      v.status="Checked in";v.checkIn={at:stamp(),geo};
      addEvent(s,u.id,"visit","visit.checked_in","Checked in · "+v.purpose,v.accountId,v.id,{changes:[{field:"status",from:"Scheduled",to:"Checked in"}]});
    });
  }
  completeVisit(visitId:string,noteId:string,photos:string[] = []) {
    this.change((s,u)=>{
      const v=getVisit(s,u,visitId); const n=getNote(s,u,noteId);
      if(!["Scheduled","Checked in"].includes(v.status)||v.accountId!==n.accountId||n.type!=="Field visit"||n.visibility==="Private"||!n.visitReport) throw Error("Attach a team-visible field visit report for this account.");
      const old=v.status;v.status="Completed";v.noteId=n.id;v.photos=photos;
      addEvent(s,u.id,"visit","visit.completed","Completed visit · "+v.purpose,v.accountId,v.id,{contactIds:n.contactIds,changes:[{field:"status",from:old,to:"Completed"},{field:"noteId",from:undefined,to:n.id}]});
    },true);
  }
  missVisit(visitId:string,reason:string) {
    this.change((s,u)=>{ if(!reason.trim())throw Error("Enter a reason for the missed visit.");setMissed(s,u.id,getVisit(s,u,visitId),reason); });
  }
  deleteRecords(entity:Entity, ids:string[]) {
    this.change((s,u)=>{
      if(!canDelete(u)) throw Error("You do not have permission to delete records.");
      for(const recordId of ids){
        let accountId:string|undefined; let title:string;
        let audienceId:string|undefined;
        if(entity==="account"){const a=scopedAccount(s,u,recordId);accountId=a.id;title=a.name;}
        else if(entity==="task"){const t=getTask(s,u,recordId);accountId=t.accountId;title=t.title;audienceId=s.notes.find(n=>n.id===t.sourceNoteId&&n.visibility==="Private")?.authorId;}
        else if(entity==="note"){const n=getNote(s,u,recordId);accountId=n.accountId;title=n.title;audienceId=n.visibility==="Private"?n.authorId:undefined;}
        else if(entity==="visit"){const v=getVisit(s,u,recordId);accountId=v.accountId;title=v.purpose;}
        else {
          const c=required(s.contacts.find(x=>x.id===recordId&&!s.deleted.includes(x.id)));
          const links=s.links.filter(l=>l.contactId===c.id&&!s.deleted.includes(l.accountId));
          for(const l of links)scopedAccount(s,u,l.accountId);
          accountId=links[0]?.accountId;title=c.name;
        }
        s.deleted.push(recordId);addEvent(s,u.id,entity,entity+".deleted","Deleted "+entity+" · "+title,accountId,recordId,{audienceId});
      }
    });
  }
  setPreferences(patch:Partial<Preferences>) { this.change((s,u)=>{s.preferences[u.id]={...defaultPreferences,...s.preferences[u.id],...patch};}); }
  favorite(accountId:string) {
    scopedAccount(this.state,this.actor,accountId);
    const favorites=this.state.preferences[this.actor.id]?.favorites??[];
    this.setPreferences({favorites:favorites.includes(accountId)?favorites.filter(x=>x!==accountId):[...favorites,accountId]});
  }
  saveView(input:Omit<SavedView,"id"|"ownerId">,viewId?:string) {
    return this.change((s,u)=>{
      if(!input.name.trim()) throw Error("Enter a name for this view.");
      if(input.sharedWithRoles?.length&&!canShare(u)) throw Error("You cannot share views.");
      const old=viewId?s.views.find(v=>v.id===viewId&&v.ownerId===u.id):undefined;
      const view={...input,name:input.name.trim(),id:old?.id??id(),ownerId:u.id};
      if(old)s.views[s.views.indexOf(old)]=view;else s.views.push(view);
      return view;
    });
  }
}
