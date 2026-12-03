import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import ScrollProgress from "@/components/ui/ScrollProgress";
import BackToTop from "@/components/ui/BackToTop";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "framer-motion";
import { pageTransitionVariants } from "@/lib/motion";

import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import ScrollToTop from "./components/ScrollToTop";

import AdminLayout from "./pages/admin/AdminLayout";
import AdminLogin from "./pages/admin/AdminLogin";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminProperties from "./pages/admin/AdminProperties";
import AdminBlogs from "./pages/admin/AdminBlogs";
import AdminSubmissions from "./pages/admin/AdminSubmissions";
import AdminInquiries from "./pages/admin/AdminInquiries";
import AdminChats from "./pages/admin/AdminChats";
import AdminChatDashboard from "./pages/admin/AdminChatDashboard";
import AdminProfile from "./pages/admin/AdminProfile";
import AdminContactSettings from "./pages/admin/AdminContactSettings";
import AdminTeam from "./pages/admin/AdminTeam";
import AdminAnalytics from "./pages/admin/AdminAnalytics";
import AdminUsers from "./pages/admin/AdminUsers";

import PropertiesPage from "./pages/PropertiesPage";
import PropertyDetailPage from "./pages/PropertyDetailPage";
import BlogsPage from "./pages/BlogsPage";
import BlogDetailPage from "./pages/BlogDetailPage";
import AboutPage from "./pages/About";
import ContactPage from "./pages/Contact";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import TermsOfService from "./pages/TermsOfService";
import Chat from "./components/chat/Chat";
import ChatLauncher from "./components/chat/ChatLauncher";
import AuthRedirectHandler from "./components/AuthRedirectHandler";
import ContentLandingPage from "./pages/ContentLandingPage";
import PropertyCategoryPage from "./pages/PropertyCategoryPage";


const queryClient = new QueryClient();

function AnimatedRoutes() {
  const location = useLocation();
  const reducedMotion = useReducedMotion();
  const pageKey = `${location.pathname}${location.search}`;

  return (
    <div className="relative isolate min-h-screen">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={pageKey}
          variants={pageTransitionVariants}
          initial={reducedMotion ? false : "initial"}
          animate="enter"
          exit="exit"
          className="min-h-screen"
        >
        <Routes location={location}>
          <Route path="/" element={<Index />} />
          <Route path="/properties" element={<PropertiesPage />} />
          <Route path="/properties/:category" element={<PropertyCategoryPage />} />
          <Route path="/locations/:location" element={<PropertyCategoryPage locationPage />} />
          <Route path="/property/:slug" element={<PropertyDetailPage />} />
          <Route path="/blogs" element={<BlogsPage />} />
          <Route path="/blog/:slug" element={<BlogDetailPage />} />
          <Route path="/our-services" element={<ContentLandingPage kind="services" />} />
          <Route path="/services/:slug" element={<ContentLandingPage kind="service" />} />
          <Route path="/buyers" element={<ContentLandingPage kind="audience" />} />
          <Route path="/property-sellers" element={<ContentLandingPage kind="audience" />} />
          <Route path="/investors" element={<ContentLandingPage kind="audience" />} />
          <Route path="/property-developers" element={<ContentLandingPage kind="audience" />} />
          <Route path="/diaspora-investors" element={<ContentLandingPage kind="audience" />} />
          <Route path="/property-guides" element={<ContentLandingPage kind="guides" />} />
          <Route path="/property-guides/:slug" element={<ContentLandingPage kind="guide" />} />
          <Route path="/frequently-asked-questions" element={<ContentLandingPage kind="faq" />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/privacy-policy" element={<PrivacyPolicy />} />
          <Route path="/terms-of-service" element={<TermsOfService />} />
          <Route path="/chat" element={<Chat />} />
          <Route path="/admin" element={<LegacyAdminRedirect />} />
          <Route path="/admin/*" element={<LegacyAdminRedirect />} />
          <Route path="/staff/login" element={<AdminLogin />} />
          <Route path="/staff" element={<AdminLayout />}>
            <Route index element={<AdminDashboard />} />
            <Route path="properties" element={<AdminProperties />} />
            <Route path="blogs" element={<AdminBlogs />} />
            <Route path="analytics" element={<AdminAnalytics />} />
            <Route path="submissions" element={<AdminSubmissions />} />
            <Route path="inquiries" element={<AdminInquiries />} />
            <Route path="chats" element={<AdminChatDashboard />} />
            <Route path="profile" element={<AdminProfile />} />
            <Route path="settings" element={<AdminContactSettings />} />
            <Route path="team" element={<AdminTeam />} />
              <Route path="users" element={<AdminUsers />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function LegacyAdminRedirect() {
  const location = useLocation();
  return <Navigate to={`${location.pathname.replace(/^\/admin/, "/staff")}${location.search}${location.hash}`} replace />;
}

const App = () => (
  <HelmetProvider>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <ScrollProgress />
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <ScrollToTop />
          <AuthRedirectHandler />
          <MotionConfig reducedMotion="user">
            <AnimatedRoutes />
          </MotionConfig>
          <ChatLauncher />
        </BrowserRouter>
        <BackToTop />
      </TooltipProvider>
    </QueryClientProvider>
  </HelmetProvider>
);

export default App;
