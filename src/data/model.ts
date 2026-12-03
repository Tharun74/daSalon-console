import type { JSONContent } from "@tiptap/core";

export const roleNames = {
  SUPER_ADMIN: "Super Admin", ADMIN: "Country Admin", COUNTRY_SUPPORT: "Country Support",
  BUSINESS_ASSOCIATE: "Business Associate", TERRITORY_COORDINATOR: "Territory Coordinator",
  RELATIONSHIP_MANAGER: "Relationship Manager", FIELD_EXECUTIVE: "Field Executive",
} as const;
export type Role = keyof typeof roleNames;
export const pipeline = ["Prospect", "Contacted", "Visited", "Qualified", "Onboarded", "Activated", "Subscribed"] as const;
export const stages = [...pipeline, "Not interested", "On hold", "Churned"] as const;
export type Stage = typeof stages[number];
export const priorities = ["Critical", "High", "Medium", "Low"] as const;
export type Priority = typeof priorities[number];
export const qualifications = ["Unqualified", "Qualified", "Disqualified"] as const;
export type Qualification = typeof qualifications[number];
export const reasons = ["Not interested", "Too small", "Uses competitor", "Closed down", "Duplicate", "Other"] as const;
export const venueTypes = ["Hair salon", "Unisex salon", "Barber", "Spa", "Nail studio", "Brow & lash", "Makeup studio", "Aesthetic clinic", "Skin & hair clinic", "Massage centre", "Wellness centre", "Tattoo studio", "Beauty academy"] as const;
export const sources = ["Pincode list", "Field discovery", "Lead", "Ads", "Inbound", "Referral", "Import"] as const;
export const subscriptions = ["None", "Trial", "Fee pending", "Active", "Expired", "Exempt"] as const;
export const taskTypes = ["To-do", "Call", "WhatsApp", "Visit", "Follow-up", "Training", "Setup (system)", "Growth (system)"] as const;
export const taskStatuses = ["To do", "In progress", "Done", "Cancelled"] as const;
export const noteTypes = ["Field visit", "Follow-up call", "Demo", "Training", "Internal review", "Blank"] as const;
export const contactRoles = ["Owner", "Manager", "Staff", "Receptionist", "Other"] as const;
export const visitPurposes = ["New onboarding", "Activation", "Training", "Follow-up", "Relationship"] as const;
export const seatSizes = ["0–3", "4–7", "8–12", "13–15", "16+"] as const;
export const reportSections = ["Catalog & Staff", "Offers", "Promote usage", "Client engagement", "Venue setup"] as const;
export const prospectiveSections = ["Appointments", "Catalog", "Clients", "Staff", "Vouchers", "Memberships", "Gift cards", "Promo codes", "Social ads", "Creative", "WhatsApp marketing", "Automated messaging"] as const;
export const setupSections = ["Name and logo", "Address and pin", "About", "Off-peak hours", "Verified number", "Social links", "Bank details", "Compliance", "Staff employed"] as const;
export type Permission = "assign" | "delete" | "sharedViews" | "finance" | "stage";
export type Entity = "account" | "task" | "contact" | "note" | "visit";
export type EventType = Entity | "call" | "whatsapp" | "email" | "stage" | "property" | "ticket" | "review" | "subscription" | "partner";

export interface Country { id: string; name: string; currency: string; timezone: string; live: boolean }
export interface Territory { id: string; name: string; countryId: string; baUserId: string; pincodes: string[] }
export interface User {
  id: string; name: string; email: string; role: Role; countryId?: string;
  territoryId?: string; reportsToId?: string; status: "WORKING" | "INACTIVE"; extraPermissions: Permission[];
}
export interface Base { id: string; createdAt: string; createdBy: string; fictional?: true }
export interface Phone { e164: string; label: "Main" | "Mobile" | "Landline" | "Other"; whatsapp: boolean }
export interface Account extends Base {
  displayCode: string; name: string; icon?: string; logoUrl?: string; venueType: typeof venueTypes[number];
  stage: Stage; stageChangedAt: string; priority: Priority; qualification: Qualification;
  disqualReason?: typeof reasons[number]; disqualNote?: string; tier?: "T1" | "T2" | "T3";
  source: typeof sources[number]; phones: Phone[]; whatsapp?: string; email?: string;
  website?: string; instagram?: string; facebook?: string; googleBusiness?: string;
  otherSocial?: { label: string; url: string }[];
  addressLine1: string; addressLine2?: string; city: string; state: string; pincode: string;
  countryId: string; geo?: { lat: number; lng: number };
  openingHours?: { day: number; open: string; close: string }[];
  seatSize?: typeof seatSizes[number]; currentSoftware?: string; subscription: typeof subscriptions[number];
  trialEndsAt?: string; onboardingFeeExempt: boolean; partnerAccountId?: string; healthScore?: number;
  labels: string[]; territoryId?: string; baId?: string; tcId?: string; rmId?: string; feId?: string;
  updatedAt: string;
}
export interface Contact extends Base {
  name: string; phones: Phone[]; email?: string; instagram?: string; preferredChannel?: "Call" | "WhatsApp" | "Email";
  language?: string; dnd: boolean; dndReason?: string; updatedAt: string;
}
export interface AccountContact {
  accountId: string; contactId: string; role: typeof contactRoles[number]; isPrimary: boolean; isDecisionMaker: boolean;
}
export interface Task extends Base {
  title: string; description?: string; type: typeof taskTypes[number]; status: typeof taskStatuses[number]; priority: Priority;
  dueAt?: string; dueHasTime: boolean; originalDueAt?: string; rescheduleCount: number; reminderMinutesBefore?: number;
  assigneeId: string; watcherIds: string[]; accountId?: string; contactIds: string[]; sourceNoteId?: string;
  sourceBlockId?: string; systemRule?: string; recurrence?: { every: number; unit: "day" | "week" | "month" };
  completedAt?: string; completedBy?: string; updatedAt: string;
}
export type VisitReport =
  | { kind: "Registered"; sections: Record<typeof reportSections[number], { score: number; remarks?: string }>; setupChecklist: Record<string, boolean> }
  | { kind: "Prospective"; contactName: string; decisionMaker: boolean; contactRole: "Owner" | "Manager" | "Staff";
      currentSoftware?: string; seatSize: typeof seatSizes[number]; needs: Record<string, number>; interest: "Low" | "Medium" | "High"; outcome: "Onboarded" | "Not onboarded" };
export interface Note extends Base {
  title: string; type: typeof noteTypes[number]; occurredAt: string; durationMin?: number; accountId: string;
  contactIds: string[]; attendeeUserIds: string[]; body: JSONContent; bodyText: string; visitReport?: VisitReport;
  outcome?: string; nextStepAt?: string; pinned: boolean; visibility: "Team" | "Private"; actionItemTaskIds: string[];
  authorId: string; updatedAt: string; revisions: { at: string; by: string; body: JSONContent }[];
  comments: { id: string; at: string; by: string; text: string }[];
}
export interface Visit extends Base {
  accountId: string; assigneeId: string; rmJoins: boolean; rmId?: string; purpose: typeof visitPurposes[number];
  status: "Scheduled" | "Checked in" | "Completed" | "Missed" | "Cancelled"; scheduledAt: string; originalScheduledAt: string;
  checkIn?: { at: string; geo?: { lat: number; lng: number; accuracyM: number } };
  photos: string[]; noteId?: string; missedReason?: string; remarks?: string;
}
export interface ActivityEvent {
  id: string; accountId?: string; contactIds: string[]; type: EventType; verb: string;
  actorId: string; at: string; refId?: string; summary: string;
  changes?: { field: string; from: unknown; to: unknown }[]; audienceId?: string; fictional?: true;
}
export interface PartnerSnapshot {
  profile: boolean; offPeak: boolean; bank: boolean; monthlyTarget: boolean; staff: number; services: number;
  vouchers: number; products: number; share: number; saleAt?: string; appointmentAt?: string; promoAt?: string;
  creativeAt?: string; adsAt?: string; messageAt?: string; featuredAt?: string;
}
export interface SavedView {
  id: string; name: string; type: "table" | "board" | "list" | "calendar"; ownerId: string;
  stage?: string; priority?: string; group?: string; sort?: string; q?: string; columns?: string[]; sharedWithRoles?: Role[];
}
export interface Preferences { favorites: string[]; dueDays: number; reminder: number; rail: boolean }
export interface State {
  countries: Country[]; territories: Territory[]; users: User[]; accounts: Account[]; contacts: Contact[];
  links: AccountContact[]; tasks: Task[]; notes: Note[]; visits: Visit[]; events: ActivityEvent[];
  partner: Record<string, PartnerSnapshot>; views: SavedView[]; preferences: Record<string, Preferences>; deleted: string[];
}
export const defaultPreferences: Preferences = { favorites: [], dueDays: 1, reminder: 30, rail: true };
export const defaultView: Record<Role, string> = {
  SUPER_ADMIN: "All accounts", ADMIN: "Country accounts", COUNTRY_SUPPORT: "Country accounts",
  BUSINESS_ASSOCIATE: "Territory accounts", TERRITORY_COORDINATOR: "Territory coverage",
  RELATIONSHIP_MANAGER: "My team’s accounts", FIELD_EXECUTIVE: "My accounts",
};
export const roleCode: Record<Role, string> = {
  SUPER_ADMIN: "SA", ADMIN: "Admin", COUNTRY_SUPPORT: "Support", BUSINESS_ASSOCIATE: "BA",
  TERRITORY_COORDINATOR: "TC", RELATIONSHIP_MANAGER: "RM", FIELD_EXECUTIVE: "FE",
};
