import type { ComponentProps } from "react";
import { BoldIcon, Check, CheckIcon, ChevronDown, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, ChevronUpIcon, Clock, CodeIcon, CornerDownLeftIcon, FileArchiveIcon, FileAudioIcon, FileCodeIcon, FileCogIcon, FileIcon, FileTextIcon, FileVideoIcon, Heading1Icon, Heading2Icon, Heading3Icon, ItalicIcon, LinkIcon, ListIcon, ListOrderedIcon, ListTodoIcon, MinusIcon, PilcrowIcon, Redo2Icon, SearchIcon, SquareCodeIcon, Star, StrikethroughIcon, TextQuoteIcon, UnderlineIcon, Undo2Icon, UnlinkIcon, X, XIcon } from "lucide-react";

const icons = { BoldIcon, Check, CheckIcon, ChevronDown, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, ChevronUpIcon, Clock, CodeIcon, CornerDownLeftIcon, FileArchiveIcon, FileAudioIcon, FileCodeIcon, FileCogIcon, FileIcon, FileTextIcon, FileVideoIcon, Heading1Icon, Heading2Icon, Heading3Icon, ItalicIcon, LinkIcon, ListIcon, ListOrderedIcon, ListTodoIcon, MinusIcon, PilcrowIcon, Redo2Icon, SearchIcon, SquareCodeIcon, Star, StrikethroughIcon, TextQuoteIcon, UnderlineIcon, Undo2Icon, UnlinkIcon, X, XIcon };

type IconProps = ComponentProps<"svg"> & {
  lucide: keyof typeof icons;
  tabler?: string;
  hugeicons?: string;
  phosphor?: string;
  remixicon?: string;
};

export function IconPlaceholder({ lucide, tabler: _tabler, hugeicons: _hugeicons, phosphor: _phosphor, remixicon: _remixicon, ...props }: IconProps) {
  const Icon = icons[lucide];
  return <Icon aria-hidden="true" {...props} />;
}
