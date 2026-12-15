import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  BookOpen,
  PhoneCall,
  CalendarClock,
  CreditCard,
  FolderOpen,
  Sparkles,
  BarChart3,
  Headset,
  Settings,
  Search,
  Plus,
  Bell,
  HelpCircle,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  PhoneIncoming,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import IncomingCallModal from '../components/IncomingCallModal';

const NAV_ITEMS = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard },
  { label: 'Leads', to: '/leads', icon: Users },
  { label: 'Students', to: '/students', icon: GraduationCap },
  { label: 'Courses', to: '/courses', icon: BookOpen },
  { label: 'Call Management', to: '/calls', icon: PhoneCall },
  { label: 'Follow-ups', to: '/followups', icon: CalendarClock },
  { label: 'Payments', to: '/payments', icon: CreditCard },
  { label: 'Documents', to: '/documents', icon: FolderOpen },
  { label: 'AI Assistant', to: '/ai-assistant', icon: Sparkles },
  { label: 'Reports', to: '/reports', icon: BarChart3 },
  { label: 'Telecallers', to: '/telecallers', icon: Headset, adminOnly: true },
  { label: 'Settings', to: '/settings', icon: Settings },
];

const ROUTE_LABELS = {
  '/': 'Dashboard',
  '/leads': 'Leads',
  '/students': 'Students',
  '/courses': 'Courses',
  '/calls': 'Call Management',
  '/followups': 'Follow-ups',
  '/payments': 'Payments',
  '/documents': 'Documents',
  '/ai-assistant': 'AI Assistant',
  '/reports': 'Reports',
  '/telecallers': 'Telecallers',
  '/settings': 'Settings',
};

export default function AppLayout() {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [incomingOpen, setIncomingOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  const basePath = `/${location.pathname.split('/')[1] || ''}`;
  const currentLabel = ROUTE_LABELS[basePath] || 'Workspace';

  function handleSearchSubmit(e) {
    e.preventDefault();
    const q = globalSearch.trim();
    if (!q) return;
    navigate(`/leads?search=${encodeURIComponent(q)}`);
  }

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-navy text-slate-300">
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="w-8 h-8 rounded-lg bg-accent flex items-center justify-center text-white font-bold text-sm shrink-0">
            E
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white tracking-tight leading-none">EDUCALL</p>
              <p className="text-[10px] text-slate-400 tracking-wider uppercase mt-0.5">CRM Platform</p>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1 text-slate-400 hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMobileOpen(false)}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive
                    ? 'bg-accent text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                } ${collapsed ? 'justify-center px-2' : ''}`
              }
            >
              <Icon className="w-[18px] h-[18px] shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/10">
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden lg:flex w-full items-center justify-center gap-2 rounded-lg py-2 text-xs text-slate-400 hover:bg-white/5 hover:text-white transition"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          {!collapsed && <span>Collapse sidebar</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-surface">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-60'
        } sticky top-0 h-screen`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{sidebarContent}</div>
          <div className="flex-1 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-30 h-16 bg-white/90 backdrop-blur border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500">
              <span>EDUCALL</span>
              <span>/</span>
              <span className="font-medium text-slate-900">{currentLabel}</span>
            </div>
            <form onSubmit={handleSearchSubmit} className="relative hidden md:block ml-3 w-64 lg:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search leads by name, phone, ID..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-sm text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15"
              />
            </form>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIncomingOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
              title="Open Inbound Call Lookup"
            >
              <PhoneIncoming className="w-3.5 h-3.5 text-accent" />
              <span>Caller Lookup</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setQuickAddOpen((v) => !v)}
                className="btn-primary py-1.5 px-3 text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Quick Add</span>
              </button>
              {quickAddOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setQuickAddOpen(false)} />
                  <div className="absolute right-0 mt-2 w-48 rounded-xl border border-slate-200 bg-white shadow-modal py-1.5 z-20 text-sm">
                    <button
                      type="button"
                      onClick={() => {
                        setQuickAddOpen(false);
                        navigate('/leads?new=1');
                      }}
                      className="w-full text-left px-3.5 py-2 hover:bg-slate-50 text-slate-700"
                    >
                      New Lead Enquiry
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickAddOpen(false);
                        navigate('/calls?new=1');
                      }}
                      className="w-full text-left px-3.5 py-2 hover:bg-slate-50 text-slate-700"
                    >
                      Log Call
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickAddOpen(false);
                        navigate('/followups?new=1');
                      }}
                      className="w-full text-left px-3.5 py-2 hover:bg-slate-50 text-slate-700"
                    >
                      Schedule Follow-up
                    </button>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => navigate('/followups')}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"
              title="Follow-up reminders"
            >
              <Bell className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/settings')}
              className="hidden sm:inline-flex p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"
              title="Help & system status"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <div className="h-6 w-px bg-slate-200 mx-1 hidden sm:block" />

            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-accent-soft text-accent flex items-center justify-center text-xs font-semibold">
                {(user?.name || 'U').charAt(0).toUpperCase()}
              </div>
              <div className="hidden md:block leading-tight">
                <p className="text-xs font-semibold text-slate-900">{user?.name}</p>
                <span className="inline-block text-[10px] uppercase tracking-wider font-medium text-accent">
                  {user?.role}
                </span>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 transition"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      <IncomingCallModal open={incomingOpen} onClose={() => setIncomingOpen(false)} />
    </div>
  );
}
