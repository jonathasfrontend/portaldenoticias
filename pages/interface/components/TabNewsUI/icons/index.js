import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleSlash,
  CircleX,
  Ellipsis,
  ExternalLink,
  Eye,
  EyeOff,
  FoldVertical,
  House,
  Link,
  List,
  LogOut,
  Menu,
  MessageSquare,
  MessagesSquare,
  Moon,
  Newspaper,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Settings,
  Share2,
  Square,
  Sun,
  Trash2,
  TreePine,
  TriangleAlert,
  UnfoldVertical,
  User,
} from 'lucide-react';

function withDefaultSize(Icon) {
  function WrappedIcon({ size = 16, ...props }) {
    return <Icon size={size} {...props} />;
  }
  WrappedIcon.displayName = Icon.displayName || Icon.name || 'Icon';
  return WrappedIcon;
}

export const CgTab = withDefaultSize(Newspaper);
export const FaPause = withDefaultSize(Pause);
export const FaPlay = withDefaultSize(Play);
export const FaTree = withDefaultSize(TreePine);
export const FaUser = withDefaultSize(User);
export const AlertFillIcon = withDefaultSize(TriangleAlert);
export const ChevronDownIcon = withDefaultSize(ChevronDown);
export const ChevronLeftIcon = withDefaultSize(ChevronLeft);
export const ChevronRightIcon = withDefaultSize(ChevronRight);
export const ChevronUpIcon = withDefaultSize(ChevronUp);
export const CircleSlashIcon = withDefaultSize(CircleSlash);
export const CommentDiscussionIcon = withDefaultSize(MessagesSquare);
export const CommentIcon = withDefaultSize(MessageSquare);
export const EyeClosedIcon = withDefaultSize(EyeOff);
export const EyeIcon = withDefaultSize(Eye);
export const FoldIcon = withDefaultSize(FoldVertical);
export const GearIcon = withDefaultSize(Settings);
export const HomeIcon = withDefaultSize(House);
export const KebabHorizontalIcon = withDefaultSize(Ellipsis);
export const LinkExternalIcon = withDefaultSize(ExternalLink);
export const LinkIcon = withDefaultSize(Link);
export const ListUnorderedIcon = withDefaultSize(List);
export const MoonIcon = withDefaultSize(Moon);
export const PencilIcon = withDefaultSize(Pencil);
export const PersonIcon = withDefaultSize(User);
export const PlusIcon = withDefaultSize(Plus);
export const SearchIcon = withDefaultSize(Search);
export const SignOutIcon = withDefaultSize(LogOut);
export const ShareIcon = withDefaultSize(Share2);
export const SquareFillIcon = withDefaultSize(Square);
export const SunIcon = withDefaultSize(Sun);
export const ThreeBarsIcon = withDefaultSize(Menu);
export const TrashIcon = withDefaultSize(Trash2);
export const UnfoldIcon = withDefaultSize(UnfoldVertical);
export const XCircleFillIcon = withDefaultSize(CircleX);
