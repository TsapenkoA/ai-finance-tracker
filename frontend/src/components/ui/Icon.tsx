import {
  MoveDownRight,
  MoveUpRight,
  Layers,
  Search,
  Tag,
  Tags,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Trash2,
  Coffee,
  ShoppingCart,
  BusFront,
  House,
  Zap,
  BriefcaseMedical,
  Gamepad2,
  ShoppingBag,
  BookOpen,
  WalletCards,
  Ellipsis,
  LayoutDashboard,
  ArrowLeftRight,
  Sparkles,
  Wallet,
  Plus,
  Check,
  TriangleAlert,
  X,
  LoaderCircle,
  Wifi,
  AlignLeft,
  ChartNoAxesColumnIncreasing,
} from "lucide-react";
import type { LucideProps } from "lucide-react";

const icons = {
  layers: Layers,
  income: MoveDownRight,
  expense: MoveUpRight,
  search: Search,
  tag: Tag,
  filter: Tags,
  calendar: CalendarDays,
  calendarRange: CalendarRange,
  down: ChevronDown,
  left: ChevronLeft,
  right: ChevronRight,
  edit: Pencil,
  trash: Trash2,
  coffee: Coffee,
  cart: ShoppingCart,
  car: BusFront,
  home: House,
  bolt: Zap,
  health: BriefcaseMedical,
  game: Gamepad2,
  bag: ShoppingBag,
  book: BookOpen,
  card: WalletCards,
  more: Ellipsis,
  dashboard: LayoutDashboard,
  transactions: ArrowLeftRight,
  assistant: Sparkles,
  wallet: Wallet,
  plus: Plus,
  check: Check,
  alert: TriangleAlert,
  close: X,
  loader: LoaderCircle,
  connection: Wifi,
  description: AlignLeft,
  chart: ChartNoAxesColumnIncreasing,
};
export type IconName = keyof typeof icons;
export const categoryIcons: Record<string, IconName> = {
  Food: "coffee",
  Transport: "car",
  Housing: "home",
  Utilities: "bolt",
  Health: "health",
  Entertainment: "game",
  Shopping: "bag",
  Education: "book",
  Salary: "card",
  "Other income": "card",
  Other: "more",
};
export function Icon({ name, ...props }: LucideProps & { name: IconName }) {
  const Component = icons[name];
  return (
    <Component
      size={20}
      strokeWidth={1.75}
      aria-hidden="true"
      focusable="false"
      {...props}
    />
  );
}
