import { NavLink } from 'react-router-dom';
import { LucideIcon } from 'lucide-react';

export function NavItem({ to, label, icon: Icon, collapsed = false, badgeCount = 0 }: { to: string; label: string; icon: LucideIcon; collapsed?: boolean; badgeCount?: number }) {
  return <NavLink to={to} title={collapsed ? label : undefined} className={({isActive}) => `group relative flex items-center ${collapsed?'justify-center px-2':'gap-3 px-3'} rounded-xl py-2.5 text-[13px] font-semibold transition-all ${isActive?'bg-primary-600 text-white shadow-sm shadow-primary-600/25':'text-subtle hover:bg-muted hover:text-heading'}`}>{({isActive}) => <><Icon className={`h-[18px] w-[18px] shrink-0 ${isActive?'text-white':'text-faint group-hover:text-heading'}`}/>{!collapsed && <span className="truncate">{label}</span>}{badgeCount > 0 && <span className={`${collapsed ? 'absolute right-1 top-1' : 'ml-auto'} flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white`}>{badgeCount > 9 ? '9+' : badgeCount}</span>}</>}</NavLink>;
}
