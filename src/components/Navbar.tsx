import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { User } from "@supabase/supabase-js";
import { TrendingUp, LogOut, Shield, Wallet, Users, UserCircle, Settings } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { useLanguage } from "@/contexts/LanguageContext";

const Navbar = () => {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [lastLogin, setLastLogin] = useState<string | null>(null);
  const navigate = useNavigate();
  const { t } = useLanguage();

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        checkAdminStatus(session.user.id);
        fetchLastLogin(session.user.id);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        checkAdminStatus(session.user.id);
        fetchLastLogin(session.user.id);
      } else {
        setIsAdmin(false);
        setLastLogin(null);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const checkAdminStatus = async (userId: string) => {
    const { data } = await supabase
      .from("user_roles" as any)
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin");
    
    setIsAdmin(data && data.length > 0);
  };

  const fetchLastLogin = async (userId: string) => {
    console.log("Fetching last login for user:", userId);
    const { data, error } = await supabase
      .from("profiles")
      .select("last_login_at")
      .eq("id", userId)
      .single();
    
    console.log("Last login data:", data, "error:", error);
    if (data?.last_login_at) {
      setLastLogin(data.last_login_at);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/");
  };

  return (
    <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
      <div className="container mx-auto px-4 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 font-bold text-xl">
          <TrendingUp className="text-accent" />
          <span className="bg-gradient-primary bg-clip-text text-transparent">
            WealthHub
          </span>
        </Link>

        <div className="flex items-center gap-4">
          {user ? (
            <>
              <Link to="/dashboard">
                <Button variant="ghost">{t.nav.dashboard}</Button>
              </Link>
              <Link to="/accounts">
                <Button variant="ghost">{t.nav.accounts}</Button>
              </Link>
              <Link to="/transactions">
                <Button variant="ghost">{t.nav.transactions}</Button>
              </Link>
              <Link to="/portfolio">
                <Button variant="ghost">{t.nav.portfolio}</Button>
              </Link>
              <Link to="/calendar">
                <Button variant="ghost">{t.nav.calendar}</Button>
              </Link>
              <Link to="/discussion">
                <Button variant="ghost">{t.nav.discussion}</Button>
              </Link>
              <Link to="/chat">
                <Button variant="ghost">{t.nav.chat}</Button>
              </Link>
              {isAdmin && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost">
                      <Shield className="mr-2 h-4 w-4" />
                      Admin
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild>
                      <Link to="/admin/users" className="flex items-center cursor-pointer">
                        <Users className="mr-2 h-4 w-4" />
                        Manage Users
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to="/admin/crypto" className="flex items-center cursor-pointer">
                        <Wallet className="mr-2 h-4 w-4" />
                        Crypto Settings
                      </Link>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost">
                    <UserCircle className="h-5 w-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64">
                  <DropdownMenuLabel>{t.nav.profile}</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <div className="px-2 py-2 text-sm">
                    <p className="font-medium">{user.email}</p>
                    {lastLogin && (
                      <p className="text-muted-foreground text-xs mt-1">
                        {t.profile.lastLoginText}: {new Date(lastLogin).toLocaleString()}
                      </p>
                    )}
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link to="/profile" className="flex items-center cursor-pointer">
                      <Settings className="mr-2 h-4 w-4" />
                      {t.nav.settings}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleLogout} className="cursor-pointer">
                    <LogOut className="mr-2 h-4 w-4" />
                    {t.nav.logout}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <>
              <Link to="/auth">
                <Button>Get Started</Button>
              </Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
