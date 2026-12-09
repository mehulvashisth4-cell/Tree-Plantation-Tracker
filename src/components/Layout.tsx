import { useState, type ReactNode } from 'react';
import {
  BarChart3,
  CalendarCheck2,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Plus,
  PlusCircle,
  ShieldCheck,
  Sprout,
  Trees,
  Users,
  X,
} from 'lucide-react';
import { getRolePermissions } from '../services/api.js';
import type { AppPage, AuthUser } from '../types/models';

interface LayoutProps {
  currentPage: AppPage;
  selectedTreeTag?: string | null;
  user: AuthUser;
  onNavigate: (page: AppPage) => void;
  onSignOut: () => void;
  children: ReactNode;
}

const ALL_NAV_ITEMS: {
  id: AppPage;
  label: string;
  icon: typeof LayoutDashboard;
  requiresCreateTree?: boolean;
  requiresManageUsers?: boolean;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'map-list', label: 'Tree Map & Register', icon: MapPin },
  { id: 'analytics', label: 'Survival Analytics', icon: BarChart3 },
  {
    id: 'add-tree',
    label: 'Register New Tree',
    icon: PlusCircle,
    requiresCreateTree: true,
  },
  { id: 'care-schedule', label: 'Care Management', icon: CalendarCheck2 },
  { id: 'care-assistant', label: 'Tree Care Assistant', icon: Sprout },
  {
    id: 'users',
    label: 'Users & Roles',
    icon: Users,
    requiresManageUsers: true,
  },
];

const PAGE_LABELS: Record<AppPage, string> = {
  dashboard: 'Survival Dashboard',
  'map-list': 'Tree Map & Register',
  analytics: 'Survival Analytics',
  'add-tree': 'Register New Tree',
  'tree-details': 'Tree Passport & Details',
  'care-schedule': 'Care Management',
  'care-assistant': 'Tree Care Assistant',
  users: 'Users & Roles',
};

export function Layout({
  currentPage,
  selectedTreeTag,
  user,
  onNavigate,
  onSignOut,
  children,
}: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const permissions = getRolePermissions(user.role);

  const visibleNavItems = ALL_NAV_ITEMS.filter((item) => {
    if (item.requiresCreateTree && !permissions.canCreateTree) return false;
    if (item.requiresManageUsers && !permissions.canManageUsers) return false;
    return true;
  });

  const handleNavClick = (page: AppPage) => {
    onNavigate(page);
    setMobileOpen(false);
  };

  const isNavItemActive = (itemId: AppPage) => {
    if (currentPage === 'tree-details' && itemId === 'map-list') {
      return true;
    }
    return currentPage === itemId;
  };

  const userInitials = user.name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-[#F6F4EE] text-[#18241E] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#1B4332] text-[#F6F4EE] border-r border-[#133123] z-30 print:hidden">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-white/10">
          <div className="h-9 w-9 rounded-lg bg-[#2D6A4F] flex items-center justify-center text-white shrink-0">
            <Trees className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <span className="font-display font-semibold text-sm tracking-tight text-white block truncate">
              Tree Plantation Tracker
            </span>
            <span className="text-[10px] text-[#B7E4C7]/90 block truncate">
              Campus Survival &amp; Accountability
            </span>
          </div>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Main navigation">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = isNavItemActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white text-[#1B4332]'
                    : 'text-[#DCE8E0] hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3.5 m-3 rounded-xl bg-[#133123]/85 border border-white/10 space-y-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-lg bg-[#2D6A4F] text-white text-xs font-semibold flex items-center justify-center shrink-0">
              {userInitials}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">
                {user.name}
              </p>
              <p className="text-xs text-[#B7E4C7] truncate inline-flex items-center gap-1">
                <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{user.role}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#DCE8E0] hover:text-white bg-white/10 hover:bg-white/15 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign Out / Switch Role</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Backdrop & Sidebar */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-[#133123]/50 backdrop-blur-[1px] z-40 lg:hidden print:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 w-72 bg-[#1B4332] text-[#F6F4EE] z-50 transform transition-transform duration-200 ease-out lg:hidden flex flex-col print:hidden ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Mobile navigation"
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-[#2D6A4F] flex items-center justify-center text-white shrink-0">
              <Trees className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="font-display font-semibold text-base text-white truncate">
              Tree Plantation Tracker
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="p-2 rounded-lg text-[#DCE8E0] hover:bg-white/10 hover:text-white cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = isNavItemActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white text-[#1B4332]'
                    : 'text-[#DCE8E0] hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 m-3 rounded-xl bg-[#133123]/85 border border-white/10 space-y-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">
              {user.name}
            </p>
            <p className="text-xs text-[#B7E4C7] truncate">
              {user.role} · {user.email}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onSignOut();
            }}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-white bg-white/10 hover:bg-white/15 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64 print:pl-0">
        {/* Clean Top Navigation Bar */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-sm border-b border-[#E3DFD3] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#1B4332] hover:bg-[#F6F4EE] cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-sm min-w-0"
            >
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="text-[#55635B] hover:text-[#1B4332] transition-colors whitespace-nowrap hidden sm:inline cursor-pointer"
              >
                Campus Survival System
              </button>
              <span
                className="text-[#A8B3AC] hidden sm:inline"
                aria-hidden="true"
              >
                /
              </span>
              {currentPage === 'tree-details' ? (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('map-list')}
                    className="text-[#55635B] hover:text-[#1B4332] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Tree Register
                  </button>
                  <span className="text-[#A8B3AC]" aria-hidden="true">
                    /
                  </span>
                  <span className="font-mono font-semibold text-[#18241E] whitespace-nowrap truncate">
                    {selectedTreeTag || 'Tree Passport'}
                  </span>
                </>
              ) : (
                <span className="font-semibold text-[#18241E] whitespace-nowrap truncate">
                  {PAGE_LABELS[currentPage]}
                </span>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs text-[#55635B]">
              Signed in as <strong className="text-[#133123]">{user.role}</strong>
            </span>
            {permissions.canCreateTree && currentPage !== 'add-tree' && (
              <button
                type="button"
                onClick={() => onNavigate('add-tree')}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1B4332] hover:bg-[#133123] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Register Tree</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
