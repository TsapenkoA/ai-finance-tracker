import {
  Coffee,
  Bus,
  House,
  Zap,
  Heart,
  Gamepad2,
  ShoppingBag,
  BookOpen,
  Ellipsis,
  Wallet,
  Banknote,
} from "lucide-react";

const icons = {
  Food: Coffee,
  Transport: Bus,
  Housing: House,
  Utilities: Zap,
  Health: Heart,
  Entertainment: Gamepad2,
  Shopping: ShoppingBag,
  Education: BookOpen,
  Other: Ellipsis,
  Salary: Wallet,
  "Other income": Banknote,
};
export function CategoryIcon({ name }: { name: string }) {
  const Icon = icons[name as keyof typeof icons] ?? Ellipsis;
  return <Icon size={18} strokeWidth={1.8} aria-hidden="true" />;
}
