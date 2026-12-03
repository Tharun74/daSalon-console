import { type Account, type Note, type Role, type State, type User, type Visit, type VisitReport, type Task, type Contact, type Stage, noteTypes, visitPurposes, reportSections, prospectiveSections, seatSizes, defaultPreferences } from "./model";
import { dayMs, localDate, toUtc } from "./time";

export const demoUserId = "in-admin";
export const countries = [
  { id: "IN", name: "India", currency: "INR", timezone: "Asia/Kolkata", live: true },
  { id: "SG", name: "Singapore", currency: "SGD", timezone: "Asia/Singapore", live: true },
  { id: "AU", name: "Australia", currency: "AUD", timezone: "Australia/Sydney", live: false },
  { id: "AE", name: "United Arab Emirates", currency: "AED", timezone: "Asia/Dubai", live: false },
  { id: "PT", name: "Portugal", currency: "EUR", timezone: "Europe/Lisbon", live: false },
];
const territories = [
  { id: "north", countryId: "IN", baUserId: "north-ba", name: "Delhi NCR", pincodes: ["110024", "110048", "110016", "122009"] },
  { id: "west", countryId: "IN", baUserId: "west-ba", name: "Mumbai", pincodes: ["400050", "400052", "400053"] },
  { id: "central", countryId: "SG", baUserId: "central-ba", name: "Central Singapore", pincodes: ["238880", "239924", "249732"] },
];
const sampleVenues = [
  "Alba & Fig Studio", "Morrow Beauty House", "Juniper Ink Salon", "Velvet District", "Sunday Ritual Spa",
  "Kanso Cut Room", "Mysa Skin Atelier", "Halcyon Nail Bar", "Lune & Lather", "Sora Brow Studio",
  "Rumi House of Hair", "Olive Thread Studio", "Mica Wellness Room", "Noon & Oak", "The Aster Room"
];
const prefixes = ["Avel", "Serein", "Orlo", "Mallow", "Pebble", "Inara", "Leora", "Pollen", "Tiva", "Brio", "Nami", "Veya", "Ecru", "Cove", "Wren", "Dune", "Alto", "Amble", "Lilt", "Tansa", "Mirae", "Ivory", "Petal", "Muse", "Aster", "Verbena", "Vesper", "Oriel", "Kite", "Aro", "Eris", "Fenn", "Dahl", "Lumen", "Roan", "Vale"];
const suffixes = ["Cut Studio", "Beauty Atelier", "Skin Room", "Nail House", "Hair Collective", "Wellness Space", "Beauty Lounge"];
const locations = ["Lajpat Nagar", "Greater Kailash", "Hauz Khas", "Golf Course Road", "Bandra West", "Khar West", "Andheri West", "Orchard Road", "River Valley", "Tanglin"];
const names = ["Anaya Sen", "Rohan Mehta", "Meera Nair", "Ishaan Rao", "Aditi Bose", "Kabir Shah", "Diya Kapoor", "Arjun Menon", "Nila Das", "Tara Iyer", "Evan Tan", "Chloe Lim", "Ari Ng", "Maya Koh", "Neel Roy", "Sana Mir"];
const taskTitles = ["Confirm the next salon visit", "Share the Partner setup checklist", "Follow up on the pricing discussion", "Plan a staff training session", "Check the first appointment", "Review the service catalog", "Send the meeting recap", "Check trial readiness", "Confirm owner availability", "Review next week’s coverage"];
const sampleNotes = [
  ["Owner walkthrough", "Discussed online bookings and the existing front-desk process. The owner wants a short demo for the reception team.", "Send a setup checklist before the next visit."],
  ["Follow-up on salon setup", "The team has drafted its service menu and wants to confirm appointment durations before publishing.", "Check the catalog and share feedback."],
  ["Staff training and next steps", "Completed a booking walkthrough with the site manager and agreed to run a second session during a quieter shift.", "Confirm the training slot."],
];

function makeUser(id: string, name: string, role: Role, countryId?: string, territoryId?: string, reportsToId?: string): User {
  return { id, name, email: id + "@example.test", role, countryId, territoryId, reportsToId, status: "WORKING", extraPermissions: [] };
}
export function makeSeed(): State {
  const now = Date.now();
  const date = (offset: number) => new Date(now + offset * dayMs).toISOString();
  let randomState = 46783;
  const rand = () => {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    return randomState / 4294967296;
  };
  const pick = <T,>(values: readonly T[]) => values[Math.floor(rand() * values.length)];
  const users = [makeUser("super", "Avery Patel", "SUPER_ADMIN"), makeUser("in-admin", "Anika Raman", "ADMIN", "IN"), makeUser("in-support", "Noor Batra", "COUNTRY_SUPPORT", "IN"), makeUser("sg-admin", "Jordan Teo", "ADMIN", "SG")];
  territories.forEach(({ id, countryId }, t) => {
    const rmCount = id === "central" ? 1 : 2;
    users.push(makeUser(id + "-ba", names[t * 4], "BUSINESS_ASSOCIATE", countryId, id, countryId.toLowerCase() + "-admin"));
    users.push(makeUser(id + "-tc", names[t * 4 + 1], "TERRITORY_COORDINATOR", countryId, id, id + "-ba"));
    for (let m = 0; m < rmCount; m++) {
      users.push(makeUser(id + "-rm" + m, names[t * 4 + 2 + m], "RELATIONSHIP_MANAGER", countryId, id, id + "-tc"));
      for (let f = 0; f < 2; f++) users.push(makeUser(id + "-fe" + (m * 2 + f), names[(t * 7 + m * 2 + f + 6) % names.length], "FIELD_EXECUTIVE", countryId, id, id + "-rm" + m));
    }
  });
  const state: State = { countries, territories, users, contacts: [], accounts: [], links: [], tasks: [], visits: [], notes: [], events: [], partner: {}, views: [], preferences: { [demoUserId]: { ...defaultPreferences, favorites: ["venue-001", "venue-004"] } }, deleted: [] };
  const stageBands: [number, Stage][] = [[.35,"Prospect"],[.5,"Contacted"],[.62,"Visited"],[.7,"Qualified"],[.8,"Onboarded"],[.87,"Activated"],[.95,"Subscribed"],[.98,"Not interested"],[.99,"On hold"],[1,"Churned"]];
  const highlights: Stage[] = ["Qualified","Onboarded","Visited","Prospect","Activated","Contacted","Subscribed","On hold","Prospect","Qualified","Visited","Contacted"];
  for (let i = 0; i < 240; i++) {
    const territory = territories[i < 108 ? 0 : i < 200 ? 1 : 2];
    const t = territories.indexOf(territory);
    const local = Math.floor(rand() * territory.pincodes.length);
    const zone = countries[t === 2 ? 1 : 0].timezone;
    const code = String(i + 1).padStart(3, "0");
    const id = "venue-" + code;
    const stage = highlights[i] ?? stageBands.find(([limit]) => randomState / 4294967296 < limit)?.[1] ?? "Prospect";
    const f = i < 4 ? 0 : Math.floor(rand() * (t === 2 ? 2 : 4));
    const owner = territory.id + "-fe" + f;
    const name = sampleVenues[i] ?? prefixes[i % prefixes.length] + " " + suffixes[Math.floor(i / prefixes.length)];
    const contactNumber = t === 2 ? "+6580000" + code : "+91999990" + code.padStart(4,"0");
    const createdAt = date(-110 - i % 25);
    const opened = ["Onboarded","Activated","Subscribed"].includes(stage);
    const phone = { e164: contactNumber, label: "Main" as const, whatsapp: true };
    const account: Account = {
      id, displayCode: "V-" + code, name, venueType: pick(["Hair salon","Unisex salon","Spa","Nail studio","Barber","Aesthetic clinic","Brow & lash"]),
      stage, stageChangedAt: date(-i % 22), priority: i < 12 ? (i % 4 === 3 ? "Critical" : "High") : pick(["High","Critical","Medium","Medium","Low"]),
      qualification: ["Qualified","Onboarded","Activated","Subscribed"].includes(stage) ? "Qualified" : "Unqualified",
      tier: pick(["T1","T2","T3"]), source: pick(["Pincode list","Field discovery","Lead","Ads","Inbound","Referral"]),
      phones: [phone], email: "venue" + code + "@example.test",
      website: rand() < .5 ? "https://salon-" + code + ".example.test" : undefined,
      instagram: rand() < .45 ? "https://instagram.com/demo_salon_" + code : undefined,
      googleBusiness: rand() < .3 ? "https://maps.google.com/?q=demo+salon+" + code : undefined,
      addressLine1: String(12 + (i % 50)) + " " + locations[t === 0 ? local : t === 1 ? 4 + local : 7 + local],
      city: t === 0 ? (local === 3 ? "Gurugram" : "New Delhi") : t === 1 ? "Mumbai" : "Singapore",
      state: t === 0 ? (local === 3 ? "Haryana" : "Delhi") : t === 1 ? "Maharashtra" : "Singapore",
      pincode: territory.pincodes[local], countryId: territory.countryId, territoryId: territory.id,
      subscription: stage === "Subscribed" ? "Active" : opened ? "Trial" : "None",
      partnerAccountId: opened ? "partner-demo-" + code : undefined, onboardingFeeExempt: false,
      healthScore: opened || stage === "Qualified" ? Math.round((3 + rand() * 7) * 10) / 10 : undefined,
      seatSize: pick(seatSizes), currentSoftware: pick(["Paper diary","Spreadsheet","Other booking software","None"]),
      labels: i < 4 ? ["Follow up"] : [], baId: territory.baUserId, tcId: territory.id + "-tc", rmId: territory.id + "-rm" + Math.floor(f / 2),
      feId: stage === "Prospect" && i > 6 && i % 7 === 0 ? undefined : owner,
      fictional: true, createdAt, updatedAt: date(-i % 12), createdBy: owner,
    };
    state.accounts.push(account);
    state.partner[id] = { profile: i % 8 !== 0, offPeak: i % 9 !== 1, bank: i % 6 !== 1, monthlyTarget: i % 6 !== 0, staff: i % 8, services: i % 19, vouchers: i % 5, products: i % 6, share: i % 4, saleAt: i % 4 ? date(-3) : date(-20), appointmentAt: i % 7 ? date(-2) : date(-12), promoAt: date(-(i % 90)), creativeAt: date(-(i % 45)), adsAt: date(-(i % 80)), messageAt: date(-(i % 40)), featuredAt: date(-(i % 90)) };
    for (let j = 0; j < (i < 40 ? 3 : 2); j++) {
      const contactId = id + "-c" + j;
      const contact: Contact = {
        id: contactId, name: names[(i + j * 5 + 2) % names.length], phones: j === 0 ? [phone] : [],
        email: "contact-" + code + "-" + j + "@example.test", preferredChannel: j ? "Email" : "WhatsApp",
        language: t === 2 ? "English" : pick(["Hindi","English","Marathi"]),
        dnd: (i + j) % 33 === 12, dndReason: "Contact requested no calls or WhatsApp",
        fictional: true, createdAt, updatedAt: createdAt, createdBy: owner,
      };
      state.contacts.push(contact);
      state.links.push({ accountId: id, contactId, role: j === 0 ? "Owner" : j === 1 ? "Manager" : "Staff", isPrimary: j === 0, isDecisionMaker: j === 0 && (i < 5 || i % 5 !== 0) });
    }
    for (let j = 0; j < (i < 100 ? 5 : 4); j++) {
      const dueOffset = j === 0 && i < 4 ? [-3,1,-1,2][i] : rand() < .14 ? -1 - i % 9 : rand() < .12 ? 0 : 1 + i % 24;
      const due = i > 4 && (i + j) % 10 === 0 ? undefined : toUtc(localDate(now + dueOffset * dayMs, zone) + (dueOffset === 0 ? "T23:55" : "T10:00"), zone);
      const status: Task["status"] = j === 0 ? "To do" : pick(["To do","To do","In progress","Done","Done"] as const);
      const task: Task = {
        id: id + "-t" + j, title: taskTitles[(i + j * 2) % taskTitles.length], type: pick(["To-do","Call","WhatsApp","Training","Follow-up"]),
        status, priority: j === 0 ? account.priority : "Medium", dueAt: due, dueHasTime: Boolean(due),
        originalDueAt: dueOffset < 0 && i % 5 === 0 ? date(dueOffset - 3) : due, rescheduleCount: dueOffset < 0 && i % 5 === 0 ? 1 : 0,
        assigneeId: owner, watcherIds: [], accountId: id, contactIds: [id + "-c0"], createdAt: date(-20 - j),
        completedAt: status === "Done" ? date(-j) : undefined, completedBy: status === "Done" ? owner : undefined,
        updatedAt: date(-j), createdBy: owner, fictional: true, reminderMinutesBefore: 30,
      };
      state.tasks.push(task);
      state.events.push({ id: task.id + "-event", accountId: id, contactIds: task.contactIds, actorId: owner, type: "task", verb: status === "Done" ? "task.completed" : "task.created", refId: task.id, at: task.completedAt ?? task.createdAt, summary: (status === "Done" ? "Completed " : "Created task ") + task.title, fictional: true });
    }
    for (let j = 0; j < (i === 0 ? 7 : i < 215 ? 3 : 2); j++) {
      const example = sampleNotes[(i + j) % sampleNotes.length];
      const taskId = id + "-t" + (j % 3);
      const linked = (i + j) % 3 === 0;
      const occurredAt = date(-2 - j * 4 - i % 4);
      const type = j === 0 ? "Field visit" : noteTypes[(i + j) % noteTypes.length];
      const noteId = id + "-n" + j;
      const visitReport: VisitReport | undefined = type !== "Field visit" ? undefined : opened || stage === "Qualified"
        ? { kind: "Registered", sections: Object.fromEntries(reportSections.map(k => [k, { score: 6 + i % 4, remarks: "Reviewed with the venue team." }])) as Extract<VisitReport, {kind:"Registered"}>["sections"], setupChecklist: { "Name and logo": true, "Address and pin": true } }
        : { kind: "Prospective", contactName: names[(i + 2) % names.length], decisionMaker: true, contactRole: "Owner", seatSize: account.seatSize!, needs: Object.fromEntries(prospectiveSections.map(k => [k, 3])), interest: "High", outcome: "Not onboarded" };
      const note: Note = {
        id: noteId, title: example[0], type, occurredAt, accountId: id, contactIds: [id + "-c0"],
        attendeeUserIds: [owner], authorId: owner, bodyText: example[1] + "\n" + example[2],
        body: { type: "doc", content: [{ type: "paragraph", content: [{type:"text",text:example[1]}] }, {
          type:"taskList", content:[{ type:"taskItem", attrs:{checked:false}, content:[{type:"paragraph",content:[{type:"text",text:example[2]}]}] }]
        }] }, visitReport, pinned: i === 0 && j === 1, visibility: i % 23 === 11 && j === 2 ? "Private" : "Team",
        actionItemTaskIds: linked ? [taskId] : [], createdAt: occurredAt, updatedAt: occurredAt, createdBy: owner,
        revisions: [], comments: [], fictional: true,
      };
      if (linked) {
        const task = state.tasks.find(x => x.id === taskId);
        if (task) { task.sourceNoteId = noteId; task.sourceBlockId = "0"; }
      }
      state.notes.push(note);
      state.events.push({ id: noteId + "-event", accountId: id, contactIds: note.contactIds, actorId: owner, type: type === "Follow-up call" ? "call" : "note", verb: "note.created", refId: noteId, audienceId: note.visibility === "Private" ? owner : undefined, at: occurredAt, summary: "Added note " + note.title, fictional: true });
    }
    for (let j = 0; j < (i < 180 ? 4 : 3); j++) {
      const scheduledAt = date(j === 0 ? 1 + i % 14 : -(j * 8 + i % 46));
      const status = j === 0 ? "Scheduled" : (i + j) % 9 === 0 ? "Missed" : "Completed";
      const visit: Visit = {
        id: id + "-v" + j, accountId: id, assigneeId: owner, rmJoins: i % 5 === 0, rmId: account.rmId,
        purpose: visitPurposes[(i + j) % visitPurposes.length], status, scheduledAt, originalScheduledAt: scheduledAt,
        noteId: status === "Completed" ? id + "-n0" : undefined, photos: [], fictional: true, createdAt: date(-60), createdBy: owner,
      };
      state.visits.push(visit);
      state.events.push({ id: visit.id + "-event", accountId: id, contactIds: [id + "-c0"], actorId: owner, type: "visit", verb: "visit." + status.toLowerCase(), refId: visit.id, at: j === 0 ? date(-1) : scheduledAt, summary: status + " visit · " + visit.purpose, fictional: true });
    }
    state.events.push({ id: id + "-event", accountId: id, contactIds: [], actorId: owner, type: "stage", verb: "stage.changed", at: account.stageChangedAt, summary: "Moved to " + account.stage, fictional: true });
  }
  return state;
}
