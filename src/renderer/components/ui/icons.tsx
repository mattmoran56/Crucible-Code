/**
 * Every icon the app draws, all from Lucide. Import from here, never from
 * `lucide-react` directly and never as a pasted <svg>: that is how the same
 * concept ended up with three different glyphs.
 *
 * Sizes: 12 inside text and badges, 14 in buttons and rows, 16 in the activity
 * bar and toolbars. Default 14.
 */
import React from 'react'
import * as L from 'lucide-react'
import type { LucideIcon, LucideProps } from 'lucide-react'

export type IconProps = Pick<LucideProps, 'size' | 'className' | 'strokeWidth' | 'aria-label' | 'style'>
export type IconComponent = React.ComponentType<IconProps>

function icon(Glyph: LucideIcon): IconComponent {
  function Icon({ size = 14, strokeWidth = 1.75, className = '', ...rest }: IconProps) {
    return (
      <Glyph
        size={size}
        strokeWidth={strokeWidth}
        className={`shrink-0 ${className}`}
        aria-hidden={rest['aria-label'] ? undefined : true}
        {...rest}
      />
    )
  }
  Icon.displayName = Glyph.displayName
  return Icon
}

// Actions
export const PlusIcon = icon(L.Plus)
export const CloseIcon = icon(L.X)
export const CheckIcon = icon(L.Check)
export const EditIcon = icon(L.Pencil)
export const TrashIcon = icon(L.Trash2)
export const CopyIcon = icon(L.Copy)
export const SearchIcon = icon(L.Search)
export const RefreshIcon = icon(L.RefreshCw)
export const RestartIcon = icon(L.RotateCw)
export const UndoIcon = icon(L.Undo2)
export const DownloadIcon = icon(L.Download)
export const UploadIcon = icon(L.Upload)
export const ExternalLinkIcon = icon(L.ExternalLink)
export const MoreIcon = icon(L.Ellipsis)
export const SortIcon = icon(L.ArrowDownNarrowWide)
export const FilterIcon = icon(L.ListFilter)
export const PlayIcon = icon(L.Play)
export const PauseIcon = icon(L.Pause)
export const StopIcon = icon(L.Square)
export const PowerIcon = icon(L.Power)
export const SendIcon = icon(L.ArrowUp)
export const MicIcon = icon(L.Mic)
export const MicOffIcon = icon(L.MicOff)
/** Voice chat (a cloud session's voice call). */
export const VoiceIcon = icon(L.AudioLines)
export const EyeIcon = icon(L.Eye)
export const MenuIcon = icon(L.Menu)
export const ScanIcon = icon(L.ScanLine)
export const UnlinkIcon = icon(L.Unlink)

// Direction
export const ChevronDownIcon = icon(L.ChevronDown)
export const ChevronLeftIcon = icon(L.ChevronLeft)
export const ChevronRightIcon = icon(L.ChevronRight)
export const ArrowLeftIcon = icon(L.ArrowLeft)
export const ArrowRightIcon = icon(L.ArrowRight)
export const ArrowUpIcon = icon(L.ArrowUp)
export const ArrowDownIcon = icon(L.ArrowDown)
export const ExpandIcon = icon(L.Maximize2)
export const CollapseIcon = icon(L.Minimize2)

// Places in the app
export const AgentIcon = icon(L.MessageSquare)
export const WorktreeIcon = icon(L.GitCommitHorizontal)
export const ReviewIcon = icon(L.ScanEye)
export const ReviewLoopIcon = icon(L.Repeat)
export const TerminalIcon = icon(L.SquareTerminal)
export const CodeIcon = icon(L.Code)
export const NotesIcon = icon(L.NotebookText)
export const UsageIcon = icon(L.Gauge)
export const SandboxIcon = icon(L.Box)
export const SettingsIcon = icon(L.Settings)
export const RemoteIcon = icon(L.Smartphone)
export const BrowserIcon = icon(L.Globe)
export const SplitIcon = icon(L.Columns2)
export const PanelLeftIcon = icon(L.PanelLeft)
export const PanelBottomIcon = icon(L.PanelBottom)

// Things
export const BranchIcon = icon(L.GitBranch)
export const PullRequestIcon = icon(L.GitPullRequest)
export const PullRequestDraftIcon = icon(L.GitPullRequestDraft)
export const PullRequestClosedIcon = icon(L.GitPullRequestClosed)
export const PullRequestNewIcon = icon(L.GitPullRequestCreate)
export const MergeIcon = icon(L.GitMerge)
export const CompareIcon = icon(L.GitCompareArrows)
export const CommitIcon = icon(L.GitCommitHorizontal)
export const FolderIcon = icon(L.Folder)
export const FolderOpenIcon = icon(L.FolderOpen)
export const FileIcon = icon(L.File)
export const FileTextIcon = icon(L.FileText)
export const FilePlusIcon = icon(L.FilePlus)
export const FolderPlusIcon = icon(L.FolderPlus)
export const ImageIcon = icon(L.Image)
export const CloudIcon = icon(L.Cloud)
export const TeleportIcon = icon(L.CloudDownload)
export const DispatchIcon = icon(L.CornerDownRight)
export const OrchestratorIcon = icon(L.Network)
/** The project's main checkout: an agent with no worktree of its own. */
export const RepoIcon = icon(L.House)
/** Start an agent there. */
export const RepoNewIcon = icon(L.HousePlus)
export const TicketIcon = icon(L.Ticket)
export const BellIcon = icon(L.Bell)
export const ClockIcon = icon(L.Clock)
export const CommentIcon = icon(L.MessageCircle)
export const UserIcon = icon(L.User)
export const SparkleIcon = icon(L.Sparkles)
export const WrenchIcon = icon(L.Wrench)
export const KeyIcon = icon(L.Key)
export const PaletteIcon = icon(L.Palette)
export const ButtonsIcon = icon(L.LayoutGrid)
export const ListIcon = icon(L.List)
export const ZapIcon = icon(L.Zap)
export const RocketIcon = icon(L.Rocket)
export const BugIcon = icon(L.Bug)
export const PaperPlaneIcon = icon(L.Send)
export const DatabaseIcon = icon(L.Database)
export const StarIcon = icon(L.Star)
export const HeartIcon = icon(L.Heart)
export const HammerIcon = icon(L.Hammer)
export const FoldIcon = icon(L.AlignLeft)
export const UnfoldIcon = icon(L.UnfoldVertical)

// Status
export const SuccessIcon = icon(L.CircleCheck)
export const ErrorIcon = icon(L.CircleX)
export const WarningIcon = icon(L.TriangleAlert)
export const InfoIcon = icon(L.Info)
export const SkippedIcon = icon(L.CircleSlash)
export const PendingIcon = icon(L.CircleDashed)
