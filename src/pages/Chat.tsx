import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Send, UserPlus, Check, X, Trash2, Ban, Image } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

interface Message {
  id: string;
  sender_id: string;
  receiver_id: string;
  message: string;
  image_url?: string;
  created_at: string;
  sender?: { full_name: string };
}

interface User {
  id: string;
  full_name: string;
}

interface Connection {
  id: string;
  requester_id: string;
  recipient_id: string;
  status: 'pending' | 'accepted' | 'rejected' | 'blocked';
  created_at: string;
  requester?: { full_name: string };
  recipient?: { full_name: string };
}

const Chat = () => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [availableUsers, setAvailableUsers] = useState<User[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [checkingAccess, setCheckingAccess] = useState(true);
  const [hasPro, setHasPro] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [viewingImage, setViewingImage] = useState<string | null>(null);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth");
        return;
      }
      
      const { data: profile } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", session.user.id)
        .single();
      
      if (profile) {
        const user = { id: profile.id, full_name: profile.full_name || "Unknown" };
        setCurrentUser(user);
        
        // Check PRO access
        await checkProAccess(session.user.id);
        
        // Fetch connections
        await fetchConnectionsForUser(user);
      }
      
      setLoading(false);
    };
    checkAuth();
  }, [navigate]);

  const checkProAccess = async (userId: string) => {
    // Check if user has either 'pro' or 'admin' role (admins bypass subscription)
    const { data: roles } = await supabase
      .from("user_roles" as any)
      .select("role")
      .eq("user_id", userId)
      .in("role", ["pro", "admin"]);

    if (roles && roles.length > 0) {
      setHasPro(true);
    }
    setCheckingAccess(false);
  };

  useEffect(() => {
    if (!currentUser) return;

    const connectionsChannel = supabase
      .channel("chat_connections_changes")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chat_connections",
        },
        () => {
          fetchConnections();
          if (searchTerm) {
            searchUsers(searchTerm);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(connectionsChannel);
    };
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser || !selectedUser) return;

    fetchMessages();

    const messagesChannel = supabase
      .channel("chat_messages")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chat_messages",
        },
        () => {
          fetchMessages();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(messagesChannel);
    };
  }, [currentUser, selectedUser]);

  const fetchConnectionsForUser = async (user: User) => {
    const { data: connectionsData, error } = await supabase
      .from("chat_connections")
      .select("*")
      .or(`requester_id.eq.${user.id},recipient_id.eq.${user.id}`);

    if (error) {
      console.error("Error fetching connections:", error);
      toast.error(t.chat.toasts.loadConnectionsError);
      return;
    }

    if (connectionsData) {
      // Fetch user details separately
      const userIds = connectionsData.flatMap(conn => [conn.requester_id, conn.recipient_id]);
      const uniqueUserIds = [...new Set(userIds)].filter(id => id !== user.id);
      
      const { data: profilesData } = await supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", uniqueUserIds);

      // Merge the data
      const enrichedConnections = connectionsData.map(conn => ({
        ...conn,
        requester: profilesData?.find(p => p.id === conn.requester_id),
        recipient: profilesData?.find(p => p.id === conn.recipient_id)
      }));

      setConnections(enrichedConnections as any);
    }
  };

  const fetchConnections = async () => {
    if (!currentUser) return;
    await fetchConnectionsForUser(currentUser);
  };

  const searchUsers = async (query: string) => {
    if (!currentUser || !query.trim()) {
      setAvailableUsers([]);
      return;
    }

    const { data: allUsers, error: usersError } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .neq("id", currentUser.id)
      .ilike("email", `%${query}%`);

    if (usersError) {
      console.error("Error searching users:", usersError);
      toast.error(t.chat.toasts.searchUsersError);
      return;
    }

    const { data: existingConnections, error: connectionsError } = await supabase
      .from("chat_connections")
      .select("requester_id, recipient_id")
      .or(`requester_id.eq.${currentUser.id},recipient_id.eq.${currentUser.id}`);

    if (connectionsError) {
      console.error("Error fetching existing connections:", connectionsError);
      return;
    }

    if (allUsers && existingConnections) {
      const connectedUserIds = new Set(
        existingConnections.flatMap(conn => [conn.requester_id, conn.recipient_id])
      );
      const available = allUsers.filter(u => !connectedUserIds.has(u.id));
      setAvailableUsers(available);
    }
  };

  const fetchMessages = async () => {
    if (!currentUser || !selectedUser) return;

    const { data, error } = await supabase
      .from("chat_messages")
      .select(`
        *,
        sender:profiles!sender_id(full_name)
      `)
      .or(
        `and(sender_id.eq.${currentUser.id},receiver_id.eq.${selectedUser.id}),and(sender_id.eq.${selectedUser.id},receiver_id.eq.${currentUser.id})`
      )
      .order("created_at", { ascending: true });

    if (error) {
      console.error("Error fetching messages:", error);
      toast.error(t.chat.toasts.loadMessagesError);
      return;
    }

    if (data) {
      setMessages(data as any);
    }
  };

  const sendInvite = async (userId: string) => {
    if (!currentUser) return;

    const { error } = await supabase.from("chat_connections").insert({
      requester_id: currentUser.id,
      recipient_id: userId,
    });

    if (error) {
      toast.error(t.chat.toasts.inviteError);
    } else {
      toast.success(t.chat.toasts.inviteSent);
      fetchConnections();
      if (searchTerm) {
        searchUsers(searchTerm);
      }
    }
  };

  const updateConnectionStatus = async (connectionId: string, status: string) => {
    const { error } = await supabase
      .from("chat_connections")
      .update({ status })
      .eq("id", connectionId);

    if (error) {
      toast.error(t.chat.toasts.connectionUpdateError);
    } else {
      toast.success(`${t.chat.toasts.connectionUpdated} ${status}`);
      fetchConnections();
      if (status === 'blocked' || status === 'rejected') {
        setSelectedUser(null);
      }
    }
  };

  const deleteConnection = async (connectionId: string) => {
    const { error } = await supabase
      .from("chat_connections")
      .delete()
      .eq("id", connectionId);

    if (error) {
      toast.error(t.chat.toasts.connectionDeleteError);
    } else {
      toast.success(t.chat.toasts.connectionDeleted);
      setSelectedUser(null);
      fetchConnections();
      if (searchTerm) {
        searchUsers(searchTerm);
      }
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentUser || !selectedUser) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast.error(t.chat.toasts.invalidImageType);
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast.error(t.chat.toasts.imageSizeLimitError);
      return;
    }

    setUploading(true);

    try {
      // Upload to storage
      const fileExt = file.name.split('.').pop();
      const fileName = `${currentUser.id}/${Date.now()}.${fileExt}`;
      
      const { error: uploadError, data } = await supabase.storage
        .from('chat-images')
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      // Get public URL
      const { data: { publicUrl } } = supabase.storage
        .from('chat-images')
        .getPublicUrl(fileName);

      // Send message with image
      const { error: messageError } = await supabase.from("chat_messages").insert({
        sender_id: currentUser.id,
        receiver_id: selectedUser.id,
        message: "",
        image_url: publicUrl,
      });

      if (messageError) throw messageError;

      toast.success(t.chat.toasts.imageSent);
    } catch (error) {
      console.error("Error uploading image:", error);
      toast.error(t.chat.toasts.imageSendError);
    } finally {
      setUploading(false);
      // Reset file input
      e.target.value = '';
    }
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !currentUser || !selectedUser) return;

    const { error } = await supabase.from("chat_messages").insert({
      sender_id: currentUser.id,
      receiver_id: selectedUser.id,
      message: newMessage.trim(),
    });

    if (error) {
      toast.error(t.chat.toasts.messageSendError);
    } else {
      setNewMessage("");
    }
  };

  const acceptedConnections = connections.filter(c => c.status === 'accepted');
  const pendingReceived = connections.filter(
    c => c.status === 'pending' && c.recipient_id === currentUser?.id
  );
  const pendingSent = connections.filter(
    c => c.status === 'pending' && c.requester_id === currentUser?.id
  );

  const getConnectionUser = (conn: Connection) => {
    if (conn.requester_id === currentUser?.id) {
      return { id: conn.recipient_id, full_name: conn.recipient?.full_name || "Unknown" };
    }
    return { id: conn.requester_id, full_name: conn.requester?.full_name || "Unknown" };
  };

  const selectedConnection = connections.find(
    c => c.status === 'accepted' && 
    (c.requester_id === selectedUser?.id || c.recipient_id === selectedUser?.id)
  );

  if (loading || checkingAccess) {
    return <div>{t.common.loading}</div>;
  }

  if (!hasPro) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5">
        <Navbar />
        <div className="container max-w-2xl mx-auto py-16 px-4 text-center">
          <div className="mb-8">
            <h1 className="text-4xl font-bold mb-4">{t.chat.proFeature}</h1>
            <p className="text-xl text-muted-foreground mb-2">
              {t.chat.proFeatureDescription}
            </p>
            <p className="text-muted-foreground">
              {t.chat.proFeatureUpgrade}
            </p>
          </div>
          <Button size="lg" onClick={() => navigate("/subscription")}>
            {t.chat.upgradeToPro}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="container mx-auto px-4 py-8">
        <h1 className="text-3xl font-bold mb-8">{t.chat.title}</h1>

        <div className="grid md:grid-cols-[350px,1fr] gap-6 h-[600px]">
          {/* Connections Panel */}
          <Card>
            <CardContent className="p-0">
              <Tabs defaultValue="connections" className="w-full">
                <TabsList className="w-full">
                  <TabsTrigger value="connections" className="flex-1">
                    {t.chat.connections}
                    {acceptedConnections.length > 0 && (
                      <Badge variant="secondary" className="ml-2">{acceptedConnections.length}</Badge>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="invites" className="flex-1">
                    {t.chat.invites}
                    {pendingReceived.length > 0 && (
                      <Badge variant="destructive" className="ml-2">{pendingReceived.length}</Badge>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="find" className="flex-1">{t.chat.find}</TabsTrigger>
                </TabsList>

                {/* Accepted Connections */}
                <TabsContent value="connections" className="p-4">
                  <ScrollArea className="h-[500px]">
                    {acceptedConnections.length === 0 ? (
                      <p className="text-muted-foreground text-center py-4 text-sm">
                        {t.chat.noConnections}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {acceptedConnections.map((conn) => {
                          const user = getConnectionUser(conn);
                          return (
                            <div key={conn.id} className="flex items-center gap-2">
                              <Button
                                variant={selectedUser?.id === user.id ? "secondary" : "ghost"}
                                className="flex-1 justify-start"
                                onClick={() => setSelectedUser(user)}
                              >
                                <Avatar className="h-8 w-8 mr-2">
                                  <AvatarFallback>
                                    {user.full_name?.charAt(0).toUpperCase() || "U"}
                                  </AvatarFallback>
                                </Avatar>
                                {user.full_name}
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => updateConnectionStatus(conn.id, 'blocked')}
                                title={t.chat.block}
                              >
                                <Ban className="h-4 w-4" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => deleteConnection(conn.id)}
                                title={t.chat.delete}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </ScrollArea>
                </TabsContent>

                {/* Invites Tab */}
                <TabsContent value="invites" className="p-4">
                  <ScrollArea className="h-[500px]">
                    <div className="space-y-4">
                      {/* Received Invites */}
                      {pendingReceived.length > 0 && (
                        <div>
                          <h3 className="text-sm font-semibold mb-2">{t.chat.received}</h3>
                          <div className="space-y-2">
                            {pendingReceived.map((conn) => (
                              <div key={conn.id} className="flex items-center gap-2 p-2 border rounded">
                                <Avatar className="h-8 w-8">
                                  <AvatarFallback>
                                    {conn.requester?.full_name?.charAt(0).toUpperCase() || "U"}
                                  </AvatarFallback>
                                </Avatar>
                                <span className="flex-1 text-sm">{conn.requester?.full_name}</span>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="text-green-600"
                                  onClick={() => updateConnectionStatus(conn.id, 'accepted')}
                                  title={t.chat.accept}
                                >
                                  <Check className="h-4 w-4" />
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="text-red-600"
                                  onClick={() => updateConnectionStatus(conn.id, 'rejected')}
                                  title={t.chat.reject}
                                >
                                  <X className="h-4 w-4" />
                                </Button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Sent Invites */}
                      {pendingSent.length > 0 && (
                        <div>
                          <h3 className="text-sm font-semibold mb-2">{t.chat.sent}</h3>
                          <div className="space-y-2">
                            {pendingSent.map((conn) => (
                              <div key={conn.id} className="flex items-center gap-2 p-2 border rounded">
                                <Avatar className="h-8 w-8">
                                  <AvatarFallback>
                                    {conn.recipient?.full_name?.charAt(0).toUpperCase() || "U"}
                                  </AvatarFallback>
                                </Avatar>
                                <span className="flex-1 text-sm">{conn.recipient?.full_name}</span>
                                <Badge variant="secondary">{t.chat.pending}</Badge>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {pendingReceived.length === 0 && pendingSent.length === 0 && (
                        <p className="text-muted-foreground text-center py-4 text-sm">
                          {t.chat.noPendingInvites}
                        </p>
                      )}
                    </div>
                  </ScrollArea>
                </TabsContent>

                {/* Find Users Tab */}
                <TabsContent value="find" className="p-4">
                  <div className="space-y-4">
                    <Input
                      placeholder={t.chat.searchByEmail}
                      value={searchTerm}
                      onChange={(e) => {
                        setSearchTerm(e.target.value);
                        searchUsers(e.target.value);
                      }}
                    />
                    <ScrollArea className="h-[450px]">
                      {!searchTerm ? (
                        <p className="text-muted-foreground text-center py-4 text-sm">
                          {t.chat.enterEmailToSearch}
                        </p>
                      ) : availableUsers.length === 0 ? (
                        <p className="text-muted-foreground text-center py-4 text-sm">
                          {t.chat.noUsersFound}
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {availableUsers.map((user) => (
                            <div key={user.id} className="flex items-center gap-2 p-2 border rounded">
                              <Avatar className="h-8 w-8">
                                <AvatarFallback>
                                  {user.full_name?.charAt(0).toUpperCase() || "U"}
                                </AvatarFallback>
                              </Avatar>
                              <div className="flex-1">
                                <p className="text-sm font-medium">{user.full_name}</p>
                                <p className="text-xs text-muted-foreground">{(user as any).email}</p>
                              </div>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => sendInvite(user.id)}
                              >
                                <UserPlus className="h-4 w-4 mr-1" />
                                {t.chat.invite}
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </ScrollArea>
                  </div>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          {/* Chat Area */}
          <Card>
            <CardHeader>
              <CardTitle>
                {selectedUser
                  ? `${t.chat.chatWith} ${selectedUser.full_name}`
                  : t.chat.selectConnection}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col h-[500px]">
              {selectedUser && selectedConnection ? (
                <>
                  <ScrollArea className="flex-1 mb-4">
                    <div className="space-y-4">
                      {messages.map((message) => (
                        <div
                          key={message.id}
                          className={`flex ${
                            message.sender_id === currentUser?.id
                              ? "justify-end"
                              : "justify-start"
                          }`}
                        >
                          <div
                            className={`max-w-[70%] rounded-lg px-4 py-2 ${
                              message.sender_id === currentUser?.id
                                ? "bg-primary text-primary-foreground"
                                : "bg-secondary text-secondary-foreground"
                            }`}
                          >
                            {message.image_url && (
                              <img 
                                src={message.image_url} 
                                alt={t.chat.sharedImage}
                                className="rounded-lg mb-2 max-w-full h-auto cursor-pointer hover:opacity-90 transition-opacity"
                                onClick={() => setViewingImage(message.image_url!)}
                              />
                            )}
                            {message.message && <p>{message.message}</p>}
                            <p className="text-xs opacity-70 mt-1">
                              {new Date(message.created_at).toLocaleTimeString()}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>

                  <form onSubmit={sendMessage} className="flex gap-2">
                    <Input
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      placeholder={t.chat.typeMessage}
                    />
                    <label htmlFor="image-upload">
                      <Button 
                        type="button" 
                        size="icon" 
                        variant="outline"
                        disabled={uploading}
                        onClick={() => document.getElementById('image-upload')?.click()}
                      >
                        <Image className="h-4 w-4" />
                      </Button>
                    </label>
                    <input
                      id="image-upload"
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                    <Button type="submit" size="icon" disabled={uploading}>
                      <Send className="h-4 w-4" />
                    </Button>
                  </form>
                </>
              ) : (
                <div className="flex items-center justify-center h-full">
                  <p className="text-muted-foreground">
                    {selectedUser 
                      ? t.chat.needAcceptedConnection
                      : t.chat.selectConnectionFromList}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Image Viewer Dialog */}
        <Dialog open={!!viewingImage} onOpenChange={() => setViewingImage(null)}>
          <DialogContent className="max-w-4xl w-full p-0">
            {viewingImage && (
              <img 
                src={viewingImage} 
                alt={t.chat.fullSizeImage}
                className="w-full h-auto rounded-lg"
              />
            )}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
};

export default Chat;
