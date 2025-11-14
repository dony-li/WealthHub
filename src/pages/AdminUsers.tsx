import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { Loader2, Crown, Shield, User as UserIcon } from "lucide-react";
import Navbar from "@/components/Navbar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

interface UserWithRoles {
  id: string;
  email: string;
  full_name: string;
  created_at: string;
  roles: string[];
  last_activity: string;
  activity_count: number;
  last_login_at: string | null;
}

const AdminUsers = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<UserWithRoles[]>([]);
  const [updating, setUpdating] = useState<string | null>(null);

  useEffect(() => {
    checkAdmin();
  }, []);

  const checkAdmin = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      navigate("/auth");
      return;
    }

    const { data: roles, error } = await supabase
      .from("user_roles" as any)
      .select("role")
      .eq("user_id", user.id)
      .eq("role", "admin");

    if (error || !roles || roles.length === 0) {
      toast.error("Admin access required");
      navigate("/dashboard");
      return;
    }

    fetchUsers();
  };

  const fetchUsers = async () => {
    // Get all profiles
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, email, full_name, created_at, updated_at, last_login_at");

    if (!profiles) {
      setLoading(false);
      return;
    }

    // Get all user roles
    const { data: userRoles } = await supabase
      .from("user_roles" as any)
      .select("user_id, role");

    // Get activity counts for each user
    const usersWithRoles = await Promise.all(
      profiles.map(async (profile) => {
        const roles = (userRoles as any)?.filter((r: any) => r.user_id === profile.id).map((r: any) => r.role) || [];
        
        // Count activities
        const [transactions, events, topics, comments] = await Promise.all([
          supabase.from("transactions").select("id", { count: "exact", head: true }).eq("user_id", profile.id),
          supabase.from("events").select("id", { count: "exact", head: true }).eq("user_id", profile.id),
          supabase.from("discussion_topics").select("id", { count: "exact", head: true }).eq("user_id", profile.id),
          supabase.from("discussion_comments").select("id", { count: "exact", head: true }).eq("user_id", profile.id),
        ]);

        const activityCount = 
          (transactions.count || 0) + 
          (events.count || 0) + 
          (topics.count || 0) + 
          (comments.count || 0);

        return {
          id: profile.id,
          email: profile.email || "N/A",
          full_name: profile.full_name || "Unknown",
          created_at: profile.created_at,
          last_activity: profile.updated_at || profile.created_at,
          activity_count: activityCount,
          last_login_at: profile.last_login_at,
          roles
        };
      })
    );

    setUsers(usersWithRoles);
    setLoading(false);
  };

  const grantRole = async (userId: string, role: "pro" | "admin") => {
    setUpdating(userId);

    const { error } = await supabase
      .from("user_roles" as any)
      .insert({ 
        user_id: userId, 
        role 
      } as any);

    if (error) {
      if (error.code === '23505') {
        toast.error(`User already has ${role} role`);
      } else {
        toast.error("Failed to grant role");
        console.error(error);
      }
    } else {
      toast.success(`${role.toUpperCase()} role granted!`);
      fetchUsers();
    }

    setUpdating(null);
  };

  const revokeRole = async (userId: string, role: string) => {
    if (role === "free") {
      toast.error("Cannot revoke free role");
      return;
    }

    setUpdating(userId);

    const { error } = await supabase
      .from("user_roles" as any)
      .delete()
      .eq("user_id", userId)
      .eq("role", role);

    if (error) {
      toast.error("Failed to revoke role");
      console.error(error);
    } else {
      toast.success(`${role.toUpperCase()} role revoked`);
      fetchUsers();
    }

    setUpdating(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  const getRoleIcon = (role: string) => {
    switch (role) {
      case "admin":
        return <Shield className="h-4 w-4" />;
      case "pro":
        return <Crown className="h-4 w-4" />;
      default:
        return <UserIcon className="h-4 w-4" />;
    }
  };

  const getRoleColor = (role: string) => {
    switch (role) {
      case "admin":
        return "destructive";
      case "pro":
        return "default";
      default:
        return "secondary";
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5">
      <Navbar />
      <div className="container max-w-6xl mx-auto py-8 px-4">
        <div className="mb-8">
          <h1 className="text-4xl font-bold mb-2">User Management</h1>
          <p className="text-muted-foreground">
            Grant or revoke PRO and Admin access to users
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>All Users</CardTitle>
            <CardDescription>
              Admins bypass subscription. PRO users have paid access.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Roles</TableHead>
                  <TableHead>Activity</TableHead>
                  <TableHead>Last Active</TableHead>
                  <TableHead>Last Login</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell className="font-medium">{user.full_name}</TableCell>
                    <TableCell>{user.email}</TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        {user.roles.length === 0 ? (
                          <Badge variant="secondary">free</Badge>
                        ) : (
                          user.roles.map((role) => (
                            <Badge
                              key={role}
                              variant={getRoleColor(role) as any}
                              className="gap-1"
                            >
                              {getRoleIcon(role)}
                              {role}
                            </Badge>
                          ))
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-mono">
                        {user.activity_count}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {new Date(user.last_activity).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {user.last_login_at 
                        ? new Date(user.last_login_at).toLocaleDateString()
                        : "Never"}
                    </TableCell>
                    <TableCell>
                      {new Date(user.created_at).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        {!user.roles.includes("pro") && !user.roles.includes("admin") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => grantRole(user.id, "pro")}
                            disabled={updating === user.id}
                          >
                            {updating === user.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <>
                                <Crown className="h-3 w-3 mr-1" />
                                Grant PRO
                              </>
                            )}
                          </Button>
                        )}
                        {user.roles.includes("pro") && !user.roles.includes("admin") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => revokeRole(user.id, "pro")}
                            disabled={updating === user.id}
                          >
                            Revoke PRO
                          </Button>
                        )}
                        {!user.roles.includes("admin") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => grantRole(user.id, "admin")}
                            disabled={updating === user.id}
                          >
                            {updating === user.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <>
                                <Shield className="h-3 w-3 mr-1" />
                                Grant Admin
                              </>
                            )}
                          </Button>
                        )}
                        {user.roles.includes("admin") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => revokeRole(user.id, "admin")}
                            disabled={updating === user.id}
                          >
                            Revoke Admin
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default AdminUsers;