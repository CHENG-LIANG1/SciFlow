import {
  ArrowRight, ArrowUp, Bookmark, Check, ChevronDown, CircleCheck, Copy, Download, Eye, EyeOff,
  FilePlus2, FileText, FileUp, FolderInput, Globe2, KeyRound, ListChecks, LoaderCircle, MessageSquare,
  MoreHorizontal, Pencil, Pin, Plus, RotateCw, Search, Settings, ShieldCheck, Sparkles, SquarePen, Trash2,
  UserRound, X, type LucideIcon,
} from 'lucide-react'

export type IconName = 'upload' | 'document' | 'arrow' | 'send' | 'spark' | 'more' | 'pin' | 'edit' | 'trash' | 'close' | 'search' | 'check' | 'copy' | 'preview' | 'download' | 'chat' | 'plus' | 'compose' | 'settings' | 'key' | 'eyeOff' | 'shield' | 'drop' | 'reasoning' | 'stepDone' | 'stepActive' | 'chevron' | 'profile' | 'bookmark' | 'move' | 'language' | 'refresh'

const iconComponents: Record<IconName, LucideIcon> = {
  upload: FilePlus2, document: FileText, arrow: ArrowRight, send: ArrowUp, spark: Sparkles,
  more: MoreHorizontal, pin: Pin, edit: Pencil, trash: Trash2, close: X, search: Search,
  check: Check, copy: Copy, preview: Eye, download: Download, chat: MessageSquare, plus: Plus,
  compose: SquarePen, settings: Settings, key: KeyRound, eyeOff: EyeOff, shield: ShieldCheck,
  drop: FileUp, move: FolderInput, reasoning: ListChecks, stepDone: CircleCheck,
  stepActive: LoaderCircle, chevron: ChevronDown, profile: UserRound, bookmark: Bookmark,
  language: Globe2,
  refresh: RotateCw,
}

export function Icon({ name }: { name: IconName }) {
  const Component = iconComponents[name]
  return <Component aria-hidden="true" strokeWidth={1.75} />
}
