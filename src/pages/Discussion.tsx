import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import Navbar from "@/components/Navbar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/LanguageContext";
import { DiscussionTopicCard } from "@/components/DiscussionTopicCard";
import { CreateTopicDialog } from "@/components/CreateTopicDialog";

interface Topic {
  id: string;
  user_id: string;
  title: string;
  content: string;
  image_url: string | null;
  created_at: string;
  profiles: { full_name: string | null };
  reactions: { reaction_type: string; user_id: string }[];
  comment_count?: number;
}

const Discussion = () => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth");
        return;
      }
      setCurrentUserId(session.user.id);
      fetchTopics();
      setLoading(false);
    };
    checkAuth();
  }, [navigate]);

  useEffect(() => {
    if (!currentUserId) return;

    const channel = supabase
      .channel("discussion_topics")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "discussion_topics",
        },
        () => fetchTopics()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "discussion_reactions",
        },
        () => fetchTopics()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "discussion_comments",
        },
        () => fetchTopics()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUserId]);

  const fetchTopics = async () => {
    const { data: topicsData, error: topicsError } = await supabase
      .from("discussion_topics")
      .select(`
        *,
        profiles(full_name),
        reactions:discussion_reactions(reaction_type, user_id)
      `)
      .order("created_at", { ascending: false });

    if (topicsError) {
      toast.error(t.discussion.toasts.fetchError);
      return;
    }

    // Fetch comment counts for each topic
    const topicsWithCounts = await Promise.all(
      (topicsData || []).map(async (topic) => {
        const { count } = await supabase
          .from("discussion_comments")
          .select("*", { count: "exact", head: true })
          .eq("topic_id", topic.id);

        return {
          ...topic,
          comment_count: count || 0,
        };
      })
    );

    setTopics(topicsWithCounts as any);
  };

  const handleReaction = async (topicId: string, reactionType: string) => {
    if (!currentUserId) return;

    const topic = topics.find((t) => t.id === topicId);
    const existingReaction = topic?.reactions.find((r) => r.user_id === currentUserId);

    if (existingReaction?.reaction_type === reactionType) {
      const { error } = await supabase
        .from("discussion_reactions")
        .delete()
        .eq("topic_id", topicId)
        .eq("user_id", currentUserId);

      if (error) {
        toast.error(t.discussion.toasts.reactionError);
      } else {
        fetchTopics();
      }
    } else {
      const { error } = await supabase.from("discussion_reactions").upsert(
        {
          topic_id: topicId,
          user_id: currentUserId,
          reaction_type: reactionType,
        },
        { onConflict: "topic_id,user_id" }
      );

      if (error) {
        toast.error(t.discussion.toasts.reactionError);
      } else {
        fetchTopics();
      }
    }
  };

  const handleDelete = async (topicId: string, imageUrl: string | null) => {
    if (imageUrl) {
      const fileName = imageUrl.split("/discussion-images/")[1];
      if (fileName) {
        await supabase.storage.from("discussion-images").remove([fileName]);
      }
    }

    const { error } = await supabase
      .from("discussion_topics")
      .delete()
      .eq("id", topicId);

    if (error) {
      toast.error(t.discussion.toasts.deleteError);
    } else {
      toast.success(t.discussion.toasts.deleteSuccess);
      fetchTopics();
    }
  };

  if (loading) {
    return <div>{t.common.loading}</div>;
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="container mx-auto px-4 py-8">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold">{t.discussion.title}</h1>
          {currentUserId && (
            <CreateTopicDialog
              currentUserId={currentUserId}
              onTopicCreated={fetchTopics}
            />
          )}
        </div>

        <ScrollArea className="h-[calc(100vh-200px)]">
          <div className="space-y-4">
            {topics.length === 0 ? (
              <p className="text-center text-muted-foreground py-12">
                {t.discussion.noTopics}
              </p>
            ) : (
              topics.map((topic) => (
                <DiscussionTopicCard
                  key={topic.id}
                  topic={topic}
                  currentUserId={currentUserId}
                  onReaction={handleReaction}
                  onDelete={handleDelete}
                />
              ))
            )}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
};

export default Discussion;
