"use client";

import { Button } from "./ui";
import { DataTable, type RecordColumn } from "@/vendor/tablecn/data-table";

import { useState } from "react";
import { ArrowUpRight, Link2, Plus, UserRound, UsersRound } from "lucide-react";
import type { Contact } from "@/data/model";
import { canDelete } from "@/data/repository";
import { ContactButtons, CopyButton, Empty, External, SearchBox, Tag, InitialsAvatar, accountsRoute, useConsole } from "./shared";
import { formatDate } from "@/data/time";

export function ContactsList({accountId}:{accountId?:string}) {
  const {data,href,query,open,peek,go}=useConsole();
  const search=href.searchParams.get("contactSearch")??"";
  const [limit,setLimit]=useState(60);
  const visibleIds=accountId?new Set(data.links.filter(l=>l.accountId===accountId).map(l=>l.contactId)):null;
  const contacts=data.contacts.filter(c=>(!visibleIds||visibleIds.has(c.id))&&[c.name,c.email,...c.phones.map(p=>p.e164)].some(x=>x?.toLowerCase().includes(search.toLowerCase())));
  const fields: RecordColumn<Contact>[] = [
    { id:"name", label:"Name", cell: contact => {
      const links = data.links.filter(link => link.contactId === contact.id);
      const active = links.find(link => link.accountId === accountId) ?? links[0];
      return <><button className="entity-name" onClick={() => peek("contact",contact.id)}><InitialsAvatar name={contact.name}/><strong>{contact.name}</strong></button>
        <div className="ds-inline">{active?.isDecisionMaker && <Tag>Decision maker</Tag>}{active?.isPrimary && <Tag>Primary</Tag>}{contact.dnd && <Tag>DND</Tag>}</div>
      </>;
    } },
    { id:"role", label:"Role", cell: contact => data.links.find(link => link.contactId === contact.id && (!accountId || link.accountId === accountId))?.role },
    { id:"phone", label:"Phone", cell: contact => contact.phones[0]?.e164 ?? "—" },
    { id:"email", label:"Email", cell: contact => contact.email ?? "—" },
  ];
  if (!accountId) fields.push({id:"accounts",label:"Accounts",cell:contact => data.links.filter(link => link.contactId === contact.id).map(link =>
    <Button key={link.accountId} className="ds-button ghost small" onClick={() => go(accountsRoute(link.accountId,"contacts"))}>{data.accounts.find(account => account.id === link.accountId)?.name}</Button>
  )});
  fields.push({id:"actions",label:"Actions",cell:contact => <ContactButtons contact={contact} compact/>});
  return <section className={accountId?"":"ds-page"}>
    {!accountId&&<header className="page-heading"><div><div className="heading-line"><span className="page-glyph"><UsersRound size={22}/></span><h1>Contacts</h1></div><p>People, decision makers and ways to reach them.</p></div><Button className="ds-button primary" onClick={()=>open({kind:"contact"})}><Plus size={16}/> New contact</Button></header>}
    <div className="section-tools"><SearchBox value={search} onChange={v=>query({contactSearch:v},true)} placeholder="Search contacts"/>
      {accountId&&<div className="ds-inline"><Button className="ds-button secondary small" onClick={()=>open({kind:"link",accountId})}><Link2 size={14}/> Link existing</Button><Button className="ds-button secondary small" onClick={()=>open({kind:"contact",accountId})}><Plus size={14}/> New contact</Button></div>}</div>
    {!contacts.length?<Empty title="No matching contacts" detail="Add a contact or link someone already in the workspace." action={()=>open({kind:"contact",accountId})} label="New contact"/>:
      <DataTable label="Contacts" records={contacts.slice(0,limit)} fields={fields}/>}
    {contacts.length>limit&&<Button className="ds-button ghost small" onClick={()=>setLimit(x=>x+60)}>Show more contacts</Button>}
  </section>;
}

export function ContactDocument({contact,compact=false}:{contact:Contact;compact?:boolean}) {
  const {data,open,go,peek}=useConsole();
  const links=data.links.filter(l=>l.contactId===contact.id);
  const matchingNotes=data.notes.filter(n=>n.contactIds.includes(contact.id));
  const matchingTasks=data.tasks.filter(t=>t.contactIds.includes(contact.id));
  const events=data.events.filter(e=>e.contactIds.includes(contact.id));
  return <article className={compact?"ds-document compact":"ds-page ds-document"}>
    <header className="page-heading"><div><div className="heading-line"><span className="page-glyph"><UserRound size={20}/></span><h1>{contact.name}</h1></div><p>{contact.language??"Contact"} {contact.dnd&&<Tag>DND</Tag>}</p></div>
      <div className="ds-inline wrap"><Button className="ds-button secondary small" onClick={()=>open({kind:"contact",id:contact.id,accountId:links[0]?.accountId})}>Edit contact</Button>{canDelete(data.user)&&<Button className="ds-button secondary small" onClick={()=>open({kind:"merge",id:contact.id})}>Merge</Button>}</div></header>
    <ContactButtons contact={contact}/>
    <dl className="document-properties">
      <dt>Phone</dt><dd>{contact.phones.length?contact.phones.map(p=><div key={p.e164} className="ds-inline"><span>{p.e164}</span><span className="muted">{p.label}</span><CopyButton value={p.e164}/></div>):"—"}</dd>
      <dt>Email</dt><dd>{contact.email?<span className="ds-inline"><a href={"mailto:"+contact.email}>{contact.email}</a><CopyButton value={contact.email}/></span>:"—"}</dd>
      <dt>Instagram</dt><dd>{contact.instagram?<External value={contact.instagram}/>:"—"}</dd><dt>Preferred channel</dt><dd>{contact.preferredChannel??"—"}</dd>
    </dl>
    <section className="stack-section"><h3>Linked accounts</h3>{links.map(l=><div className="compact-row" key={l.accountId}><button className="text-button" onClick={()=>go(accountsRoute(l.accountId,"contacts"))}>{data.accounts.find(a=>a.id===l.accountId)?.name}<ArrowUpRight size={13}/></button><Tag>{l.role}</Tag>{l.isPrimary&&<Tag>Primary</Tag>}{l.isDecisionMaker&&<Tag>Decision maker</Tag>}</div>)}</section>
    <section className="stack-section"><h3>Notes</h3>{matchingNotes.length?matchingNotes.slice(0,12).map(n=><div className="compact-row" key={n.id}><button className="text-button" onClick={()=>go("/notes/"+n.id)}>{n.title}</button><span className="meta">{formatDate(n.occurredAt,data.timezone)}</span></div>):<p className="muted">No notes yet.</p>}</section>
    <section className="stack-section"><h3>Tasks</h3>{matchingTasks.length?matchingTasks.slice(0,12).map(t=><div className="compact-row" key={t.id}><button className="text-button" onClick={()=>peek("task",t.id)}>{t.title}</button><Tag>{t.status}</Tag></div>):<p className="muted">No tasks yet.</p>}</section>
    <section className="stack-section"><h3>Recent activity</h3>{events.length?events.slice(0,12).map(e=><div className="compact-row" key={e.id}>{e.summary}<span className="meta">{formatDate(e.at,data.timezone)}</span></div>):<p className="muted">No activity yet.</p>}</section>
  </article>;
}
