import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContextValue";

const AuthRedirectHandler: React.FC = () => {
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const prevUserRef = useRef<typeof user>(null);

  useEffect(() => {
    // Keep authenticated users on the public route they requested. Only send an
    // existing admin session from the staff sign-in screen to the dashboard.
    if (!prevUserRef.current && user) {
      if (isAdmin && location.pathname === "/staff/login") {
        navigate("/staff", { replace: true });
      }
    }

    prevUserRef.current = user;
  }, [user, isAdmin, navigate, location.pathname]);

  return null;
};

export default AuthRedirectHandler;
