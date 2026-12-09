"use client";

import { createContext, useContext, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Menu } from "@base-ui/react/menu";
import { ChevronDown, GripVertical, Upload, X } from "lucide-react";
import { Button as RegistryButton } from "@/vendor/dice-ui/ui/button";
import { Textarea as RegistryTextarea } from "@/vendor/dice-ui/ui/textarea";
import { Input as RegistryInput } from "@/vendor/dice-ui/ui/input";
import {
  Combobox, ComboboxAnchor, ComboboxBadgeItem, ComboboxBadgeList, ComboboxContent,
  ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxTrigger,
} from "@/vendor/dice-ui/ui/combobox";
import { Faceted, FacetedContent, FacetedEmpty, FacetedGroup, FacetedInput, FacetedItem, FacetedItemIndicator, FacetedList, FacetedTrigger } from "@/vendor/dice-ui/ui/faceted";
import { Popover, PopoverContent, PopoverTrigger } from "@/vendor/dice-ui/ui/popover";
import { Kanban, KanbanBoard, KanbanColumn, KanbanItem, KanbanItemHandle } from "@/vendor/dice-ui/ui/kanban";
import { ActionBar, ActionBarGroup, ActionBarItem, ActionBarSelection } from "@/vendor/dice-ui/ui/action-bar";
import { FileUpload, FileUploadDropzone, FileUploadItem, FileUploadItemDelete, FileUploadItemMetadata, FileUploadList, FileUploadTrigger } from "@/vendor/dice-ui/ui/file-upload";
import { PhoneInput, PhoneInputCountrySelect, PhoneInputField } from "@/vendor/dice-ui/ui/phone-input";
import { MaskInput } from "@/vendor/dice-ui/ui/mask-input";
import { TagsInput, TagsInputInput, TagsInputItem, TagsInputList } from "@/vendor/dice-ui/ui/tags-input";
import { TimePicker, TimePickerContent, TimePickerHour, TimePickerInput, TimePickerInputGroup, TimePickerMinute, TimePickerSeparator, TimePickerTrigger } from "@/vendor/dice-ui/ui/time-picker";

export const FieldLabel = createContext<string | undefined>(undefined);
export const FormOverlay = createContext<HTMLDivElement | null>(null);

export function Button({ className = "", type = "submit", ...props }: Omit<ComponentProps<typeof RegistryButton>, "className"> & { className?: string }) {
  const classes = className.split(" ");
  const variant = classes.includes("primary") ? "default" : classes.includes("secondary") ? "outline" : "ghost";
  const size = classes.includes("icon-btn") ? "icon-sm" : classes.includes("small") ? "sm" : "default";
  return <RegistryButton variant={variant} size={size} type={type} className={className} {...props}/>;
}

export function TextInput(props: ComponentProps<typeof RegistryInput>) {
  const labelId = useContext(FieldLabel);
  return <RegistryInput aria-labelledby={props["aria-label"] ? undefined : labelId} {...props}/>;
}

export function TextArea(props: ComponentProps<typeof RegistryTextarea>) {
  const labelId = useContext(FieldLabel);
  return <RegistryTextarea aria-labelledby={props["aria-label"] ? undefined : labelId} {...props}/>;
}

type Choice = string | { id: string; name: string };
export type Choices = readonly Choice[];
function asItems(options: Choices) {
  return options.map(option => typeof option === "string" ? { id: option, name: option } : option);
}
const emptyId = "__no_selection__";
function choiceFilter(items: readonly { id: string; name: string }[]) {
  const labels = new Map(items.map(item => [item.id,item.name.toLocaleLowerCase()]));
  return (ids: string[], text: string) => {
    const query = text.toLocaleLowerCase();
    return ids.filter(id => labels.get(id)?.includes(query));
  };
}

export function Picker({ options, name, value, defaultValue, onChange, empty, required, disabled, label, className }: {
  options: Choices; name?: string; value?: string; defaultValue?: string; onChange?: (value: string) => void;
  empty?: string; required?: boolean; disabled?: boolean; label?: string; className?: string;
}) {
  const labelId = useContext(FieldLabel);
  const items = asItems(options);
  const filter = choiceFilter(empty === undefined ? items : [{id:emptyId,name:empty},...items]);
  const overlay = useContext(FormOverlay);
  const [local, setLocal] = useState(defaultValue || (empty === undefined ? items[0]?.id : "") || "");
  const current = value ?? local;
  const selected = items.find(item => item.id === current);
  const pickerValue = selected?.id ?? (empty !== undefined ? emptyId : "");
  return <Combobox value={pickerValue} disabled={disabled} autoHighlight
    onFilter={filter}
    onValueChange={next => {
      const id = next === emptyId ? "" : next;
      setLocal(id);
      onChange?.(id);
    }} className={className ?? "ds-picker"}>
    {name && <input type="hidden" name={name} value={selected?.id ?? ""} disabled={disabled}/>}
    <ComboboxAnchor>
      <ComboboxInput aria-label={label} aria-labelledby={label ? undefined : labelId}
        required={required && !selected} placeholder={selected?.name ?? empty ?? "Choose an option"}/>
      <ComboboxTrigger aria-label={label ? "Show " + label.toLowerCase() + " options" : "Show options"}/>
    </ComboboxAnchor>
    <ComboboxContent className="picker-list" container={overlay}>
      <ComboboxEmpty>No matching options.</ComboboxEmpty>
      {empty !== undefined && <ComboboxItem value={emptyId} label={empty}>{empty}</ComboboxItem>}
      {items.map(item => <ComboboxItem key={item.id} value={item.id} label={item.name}>{item.name}</ComboboxItem>)}
    </ComboboxContent>
  </Combobox>;
}

export function PeoplePicker({ name, label, options, initial }: {
  name: string; label: string; options: readonly { id: string; name: string }[]; initial: string[];
}) {
  const overlay = useContext(FormOverlay);
  const [value, setValue] = useState(initial);
  const selected = options.filter(option => value.includes(option.id));
  return <Combobox multiple value={selected.map(option => option.id)} onValueChange={setValue} className="ds-picker" autoHighlight
    onFilter={choiceFilter(options)}>
    {selected.map(option => <input key={option.id} type="hidden" name={name} value={option.id}/>)}
    <ComboboxAnchor className="people-picker">
      {selected.length > 0 && <ComboboxBadgeList>{selected.map(option =>
        <ComboboxBadgeItem key={option.id} value={option.id}>{option.name}</ComboboxBadgeItem>
      )}</ComboboxBadgeList>}
      <ComboboxInput aria-label={label} placeholder="Search people"/>
      <ComboboxTrigger aria-label={"Show " + label.toLowerCase() + " options"}/>
    </ComboboxAnchor>
    <ComboboxContent className="picker-list" container={overlay}>
      <ComboboxEmpty>No matching people.</ComboboxEmpty>
      {options.map(option => <ComboboxItem key={option.id} value={option.id} label={option.name}>{option.name}</ComboboxItem>)}
    </ComboboxContent>
  </Combobox>;
}

export function FilterPicker({ label, value, options, onChange, showValue = true, inline = false, triggerContent, triggerClassName }: {
  label: string; value: string; options: Choices; onChange: (value: string) => void; showValue?: boolean; inline?: boolean; triggerContent?: ReactNode; triggerClassName?: string;
}) {
  const items = asItems(options).map(option => ({ value: option.id || emptyId, label: option.name }));
  const selected = items.find(item => item.value === (value || emptyId));
  return <Faceted items={items} value={selected?.value} onValueChange={next => onChange(!next || next === emptyId ? "" : next)}>
    <FacetedTrigger render={<Button type="button" className={triggerClassName ?? (inline ? "ds-button ghost small inline-picker" : "ds-button secondary small")} aria-label={inline ? label + ": " + (selected?.label ?? value) : label}/>}>
      {triggerContent ?? <>{showValue && selected ? selected.label : label}<ChevronDown size={13}/></>}
    </FacetedTrigger>
    <FacetedContent className="picker-list">
      <FacetedInput placeholder={"Search " + label.toLowerCase()}/>
      <FacetedList><FacetedEmpty>No matching options.</FacetedEmpty><FacetedGroup>
        {items.map(item => <FacetedItem key={item.value} value={item.value}>{item.label}<FacetedItemIndicator/></FacetedItem>)}
      </FacetedGroup></FacetedList>
    </FacetedContent>
  </Faceted>;
}

export function ControlPopover({ trigger, children, className }: {
  trigger: React.ReactElement; children: ReactNode; className?: string;
}) {
  return <Popover><PopoverTrigger render={trigger}/><PopoverContent align="end" className={className ?? "control-popover"}>{children}</PopoverContent></Popover>;
}

export function ActionMenu({ trigger, children }: { trigger: React.ReactElement; children: ReactNode }) {
  return <Menu.Root><Menu.Trigger render={trigger}/>
    <Menu.Portal><Menu.Positioner align="end" sideOffset={5} className="action-menu-positioner">
      <Menu.Popup className="action-menu">{children}</Menu.Popup>
    </Menu.Positioner></Menu.Portal>
  </Menu.Root>;
}

export function ActionMenuItem({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return <Menu.Item className="action-menu-item" onClick={onClick}>{children}</Menu.Item>;
}

const pincodeMask = { pattern:"######", validate:(value: string) => /^\d{6}$/.test(value) };

export function PincodeInput({ value }: { value?: string }) {
  const labelId = useContext(FieldLabel);
  return <MaskInput className="ds-input" name="pincode" aria-labelledby={labelId}
    defaultValue={value} mask={pincodeMask} inputMode="numeric" required/>;
}

export function Board<T extends { id: string }, Lane extends string>({ lanes, items, getLane, getLabel, canMove, move, renderLane, renderCard, footer, label }: {
  lanes: readonly Lane[]; items: T[]; getLane: (item: T) => Lane; getLabel: (item: T) => string;
  canMove: (item: T) => boolean; move: (item: T, lane: Lane) => void;
  renderLane: (lane: Lane, count: number) => ReactNode; renderCard: (item: T) => ReactNode;
  footer?: ReactNode; label: string;
}) {
  const byId = new Map(items.map(item => [item.id, item]));
  const columns = Object.fromEntries(lanes.map(lane => [lane, items.filter(item => getLane(item) === lane).map(item => item.id)]));
  return <Kanban value={columns} getItemLabel={id => getLabel(byId.get(id)!)} onDragEnd={({ active, over }) => {
    if (!over) return;
    const item = items.find(entry => entry.id === active.id);
    const lane = lanes.find(entry => entry === over.id || columns[entry]?.includes(String(over.id)));
    if (item && lane && lane !== getLane(item) && canMove(item)) move(item, lane);
  }}>
    <KanbanBoard className="ds-board" aria-label={label}>
      {lanes.map(lane => <KanbanColumn key={lane} value={lane} render={<section/>}>
        {renderLane(lane, columns[lane].length)}
        {columns[lane].map(id => {
          const item = byId.get(id)!;
          return <KanbanItem key={item.id} value={item.id} disabled={!canMove(item)} className="board-record">
          {renderCard(item)}
          {canMove(item) && <KanbanItemHandle className="board-handle" type="button" aria-label={"Move " + getLabel(item)}><GripVertical size={16}/></KanbanItemHandle>}
        </KanbanItem>;
        })}
        {footer}
      </KanbanColumn>)}
    </KanbanBoard>
  </Kanban>;
}

export function BulkActions({ count, children }: { count: number; children: ReactNode }) {
  return <ActionBar open={count > 0} className="bulk-bar" sideOffset={20} aria-label="Selected records">
    <ActionBarSelection>{count} selected</ActionBarSelection><ActionBarGroup>{children}</ActionBarGroup>
  </ActionBar>;
}
export { ActionBarItem };

export function PhoneField({ name, value, label, placeholder, country }: { name: string; value?: string; label?: string; placeholder?: string; country?: string }) {
  const labelId = useContext(FieldLabel);
  const [override, setOverride] = useState<string>();
  return <PhoneInput name={name} defaultValue={value} country={override ?? country ?? "IN"} onCountryChange={setOverride} placeholder={placeholder}>
    <PhoneInputCountrySelect/><PhoneInputField aria-label={label} aria-labelledby={label ? undefined : labelId}/>
  </PhoneInput>;
}

export function DateTimeField({ name, value, required, readOnly }: { name: string; value?: string; required?: boolean; readOnly?: boolean }) {
  const labelId = useContext(FieldLabel);
  const [date, setDate] = useState(value?.slice(0,10) ?? "");
  const [time, setTime] = useState(value?.slice(11,16) || "10:00");
  return <div className="date-time-field">
    <input type="hidden" name={name} value={date && time ? date + "T" + time : ""}/>
    <TextInput type="date" value={date} onChange={event => setDate(event.target.value)} required={required} readOnly={readOnly}/>
    <TimePicker value={time} onValueChange={setTime} locale="en-GB" readOnly={readOnly} aria-labelledby={labelId}>
      <TimePickerInputGroup>
        <TimePickerInput segment="hour"/><TimePickerSeparator/><TimePickerInput segment="minute"/>
        <TimePickerTrigger aria-label="Open time picker"/>
      </TimePickerInputGroup>
      <TimePickerContent><TimePickerHour/><TimePickerMinute/></TimePickerContent>
    </TimePicker>
  </div>;
}

export function LabelField({ initial = [] }: { initial?: string[] }) {
  const labelId = useContext(FieldLabel);
  const [labels, setLabels] = useState(initial);
  const [draft, setDraft] = useState("");
  return <TagsInput value={labels} onValueChange={next => {
    if (next.length > labels.length) setDraft("");
    setLabels(next);
  }} delimiter="," blurBehavior="add">
    <input type="hidden" name="labels" value={[...new Set([...labels,draft.trim()].filter(Boolean))].join(",")}/>
    <TagsInputList>{labels.map(label => <TagsInputItem key={label} value={label}>{label}</TagsInputItem>)}
      <TagsInputInput aria-labelledby={labelId} placeholder="Add a label" value={draft} onChange={e => setDraft(e.target.value)} />
    </TagsInputList>
  </TagsInput>;
}

export function VisitPhotos() {
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const upload = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const form = upload.current?.closest("form");
    if (!form) return;
    function appendFiles(event: FormDataEvent) {
      for (const file of files) event.formData.append("photos", file);
    }
    form.addEventListener("formdata", appendFiles);
    return () => form.removeEventListener("formdata", appendFiles);
  }, [files]);
  return <FileUpload ref={upload} aria-label="Visit photos" accept="image/jpeg,image/png,image/webp,image/gif" multiple maxFiles={6} maxSize={2_000_000}
    value={files} onValueChange={setFiles} onFileAccept={() => setError("")} onFileReject={(_, message) => setError(message)}>
    <FileUploadDropzone className="visit-dropzone">
      <FileUploadTrigger render={<Button type="button" className="ds-button secondary small"/>}><Upload size={15}/> Choose photos</FileUploadTrigger>
      <span className="meta">Up to six photos, 2 MB each</span>
    </FileUploadDropzone>
    <FileUploadList>{files.map((file, index) => <FileUploadItem key={file.name + index} value={file}>
      <FileUploadItemMetadata/><FileUploadItemDelete render={<Button type="button" className="ds-button ghost icon-btn" aria-label={"Remove " + file.name}/>}><X size={14}/></FileUploadItemDelete>
    </FileUploadItem>)}</FileUploadList>
    {error && <p className="form-error" role="alert">{error}</p>}
  </FileUpload>;
}
