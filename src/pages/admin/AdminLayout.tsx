import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import {
  Squares2X2Icon,
  HomeIcon,
  DocumentTextIcon,
  CalendarDaysIcon,
  ChatBubbleLeftRightIcon,
  Cog6ToothIcon,
  Bars3Icon,
  XMarkIcon,
  UserIcon,
  ArrowRightOnRectangleIcon,
  ChartBarIcon,
  PhoneIcon,
  UserGroupIcon,
  ShieldCheckIcon,
} from "@heroicons/react/24/outline";
import { motion } from "framer-motion";
import AdminTopProgress from "@/components/ui/AdminTopProgress";
import { Button } from "@/components/ui/button";
import { backend } from "@/lib/backend";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContextValue";

const AdminLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const { user, isAdmin, isStaff, loading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const navItems = [
    { href: "/staff", label: "Dashboard", icon: Squares2X2Icon, permission: "dashboard" },
    { href: "/staff/analytics", label: "Analytics", icon: CalendarDaysIcon, permission: "analytics" },
    { href: "/staff/properties", label: "Listings", icon: HomeIcon, permission: "properties:manage" },
    { href: "/staff/chats", label: "Chat Analytics", icon: ChartBarIcon, permission: "chats" },
    { href: "/staff/blogs", label: "Blog Posts", icon: DocumentTextIcon, permission: "blogs" },
    { href: "/staff/submissions", label: "Submissions", icon: DocumentTextIcon, permission: "submissions" },
    { href: "/staff/inquiries", label: "Leads", icon: ChatBubbleLeftRightIcon, permission: "inquiries" },
    { href: "/staff/profile", label: "Profile", icon: Cog6ToothIcon, permission: "profile" },
    { href: "/staff/settings", label: "Contact Settings", icon: PhoneIcon, permission: "settings" },
    { href: "/staff/team", label: "Team", icon: UserGroupIcon, permission: "team" },
    { href: "/staff/users", label: "Users & Access", icon: ShieldCheckIcon, permission: "users" },
  ];

  const isActive = (href: string) => location.pathname === href;
  const canAccess = (permission: string) => isAdmin || !!user?.permissions?.includes(permission);
  const visibleNavItems = navItems.filter((item) => canAccess(item.permission));
  const fallbackPath = visibleNavItems.find((item) => item.href !== "/staff/profile")?.href || "/staff/profile";

  useEffect(() => {
    // If not authenticated and not loading, redirect to login
    if (!loading && !user) {
      navigate("/staff/login");
    }
    if (!loading && user && !isStaff) {
      navigate("/", { replace: true });
    }
    if (!loading && isStaff) {
      const currentItem = navItems.find((item) => location.pathname === item.href || (item.href !== "/staff" && location.pathname.startsWith(`${item.href}/`)));
      const dashboardAllowed = canAccess("dashboard");
      if (currentItem && !canAccess(currentItem.permission)) navigate(fallbackPath, { replace: true });
      else if (location.pathname === "/staff" && !dashboardAllowed) navigate(fallbackPath, { replace: true });
    }
  }, [user, isAdmin, isStaff, loading, navigate, location.pathname, fallbackPath]);

  // Keyboard shortcut: Ctrl/Cmd+B to toggle sidebar
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setSidebarOpen((s) => !s);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleLogout = async () => {
    await backend.auth.signOut();
    toast({ title: "Logged out", description: "See you next time!" });
    navigate("/staff/login");
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin inline-block w-10 h-10 border-4 border-slate-300 border-t-blue-600 rounded-full mb-4"></div>
          <p className="text-slate-600 dark:text-slate-400">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user || !isStaff) {
    return null; // Will redirect via useEffect
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#f1f4fc] to-[#f8faff] dark:from-slate-950 dark:to-slate-900">
      {/* Sidebar */}
      <motion.aside
        className="fixed left-0 top-0 z-50 flex h-screen flex-col overflow-hidden border-r border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
        animate={{ width: sidebarOpen ? 256 : 80 }}
        transition={{ type: "spring", stiffness: 260, damping: 30 }}
      >
        {/* Header */}
        <div className={`flex items-center justify-between border-b border-slate-200 dark:border-slate-700 ${sidebarOpen ? "gap-2 p-4" : "p-2"}`}>
          <Link to="/staff" aria-label="Numero Ventures LTD dashboard" className={`flex min-w-0 items-center ${sidebarOpen ? "gap-2.5" : ""}`}>
            <img src="/numero-ventures-logo.webp" alt="" className={`${sidebarOpen ? "h-11 w-11" : "h-8 w-8"} shrink-0 rounded-full object-contain`} />
            {sidebarOpen && <span className="text-sm font-bold leading-tight text-[#10234a] dark:text-white">Numero Ventures LTD</span>}
          </Link>
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className={`shrink-0 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 ${sidebarOpen ? "p-1.5" : "h-8 w-8 p-1"}`}
            aria-label="Toggle sidebar"
          >
            {sidebarOpen ? <XMarkIcon className="h-5 w-5" /> : <Bars3Icon className="h-5 w-5" />}
          </button>
        </div>

        {/* Navigation */}
        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                to={item.href}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                  isActive(item.href)
                    ? "bg-[#b51220] text-white font-medium shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                <motion.div whileHover={{ x: -4 }} className="flex-shrink-0">
                  <Icon className="h-5 w-5" />
                </motion.div>
                {sidebarOpen && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* User & Logout */}
        <div className="border-t border-slate-200 p-3 dark:border-slate-700">
          {sidebarOpen && user && (
            <div className="mb-2 flex items-center gap-2.5 px-1">
              <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center">
                <UserIcon className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                  {user.email}
                </p>
                  <p className="text-xs capitalize text-slate-500 dark:text-slate-400">{user.role?.replace(/_/g, " ") || "Staff"}</p>
              </div>
            </div>
          )}
          <button
            onClick={handleLogout}
            type="button"
            aria-label="Log out of Numero Ventures staff account"
            title="Logout"
            className={`w-full text-left p-2 rounded-md text-red-600 hover:text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950 ${
              !sidebarOpen ? "px-3" : ""
            }`}
          >
            <div className="inline-flex items-center gap-3">
              <ArrowRightOnRectangleIcon className="h-5 w-5 flex-shrink-0 text-red-600 dark:text-red-400" />
              {sidebarOpen && <span className="ml-1">Logout</span>}
            </div>
          </button>
        </div>
      </motion.aside>

      {/* Main Content */}
      <motion.main
        className="relative min-w-0 transition-all duration-300"
        animate={{ marginLeft: sidebarOpen ? 256 : 80 }}
        transition={{ type: "spring", stiffness: 260, damping: 30 }}
      >
        <AdminTopProgress />
        <div className="min-w-0 p-4 md:p-6">
          <Outlet />
        </div>
      </motion.main>
    </div>
  );
};

export default AdminLayout;
