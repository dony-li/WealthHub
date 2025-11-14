import { useEffect, useState, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Heart, ThumbsDown, Trash2, Image as ImageIcon, ArrowLeft } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { DiscussionCommentCard } from "@/components/DiscussionCommentCard";

interface Topic {
  id: string;
  user_id: string;
  title: string;
  content: string;
  image_url: string | null;
  created_at: string;
  profiles: { full_name: string | null };
  reactions: { reaction_type: string; user_id: string }[];
}

interface Comment {
  id: string;
  user_id: string;
  content: string;
  image_url: string | null;
  created_at: string;
  profiles: { full_name: string | null };
  reactions: { reaction_type: string; user_id: string }[];
}

const DiscussionTopic = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [topic, setTopic] = useState<Topic | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState("");
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [viewingImage, setViewingImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth");
        return;
      }
      setCurrentUserId(session.user.id);
      await fetchTopic();
      await fetchComments();
      setLoading(false);
    };
    checkAuth();
  }, [id, navigate]);

  useEffect(() => {
    if (!currentUserId || !id) return;

    const channel = supabase
      .channel(`topic_${id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "discussion_topics",
          filter: `id=eq.${id}`,
        },
        () => fetchTopic()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "discussion_comments",
          filter: `topic_id=eq.${id}`,
        },
        () => fetchComments()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "discussion_reactions",
        },
        () => fetchTopic()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "discussion_comment_reactions",
        },
        () => fetchComments()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUserId, id]);

  const fetchTopic = async () => {
    if (!id) return;

    const { data, error } = await supabase
      .from("discussion_topics")
      .select(`
        *,
        profiles(full_name),
        reactions:discussion_reactions(reaction_type, user_id)
      `)
      .eq("id", id)
      .single();

    if (error) {
      toast.error(t.discussion.toasts.loadTopicError);
      navigate("/discussion");
      return;
    }

    setTopic(data as any);
  };

  const fetchComments = async () => {
    if (!id) return;

    const { data, error } = await supabase
      .from("discussion_comments")
      .select(`
        *,
        profiles(full_name),
        reactions:discussion_comment_reactions(reaction_type, user_id)
      `)
      .eq("topic_id", id)
      .order("created_at", { ascending: true });

    if (error) {
      toast.error(t.discussion.toasts.loadCommentsError);
      return;
    }

    setComments(data as any);
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error(t.discussion.toasts.imageSizeLimitError);
      return;
    }

    setSelectedImage(file);
    const reader = new FileReader();
    reader.onloadend = () => {
      setImagePreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const uploadImage = async (): Promise<string | null> => {
    if (!selectedImage || !currentUserId) return null;

    const fileExt = selectedImage.name.split(".").pop();
    const fileName = `${currentUserId}/${Date.now()}.${fileExt}`;

    const { error } = await supabase.storage
      .from("discussion-images")
      .upload(fileName, selectedImage);

    if (error) {
      toast.error(t.discussion.toasts.uploadError);
      return null;
    }

    const { data } = supabase.storage
      .from("discussion-images")
      .getPublicUrl(fileName);

    return data.publicUrl;
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || !currentUserId || !id) return;

    const imageUrl = await uploadImage();

    const { error } = await supabase.from("discussion_comments").insert({
      topic_id: id,
      user_id: currentUserId,
      content: newComment.trim(),
      image_url: imageUrl,
    });

    if (error) {
      toast.error(t.discussion.toasts.postCommentError);
    } else {
      setNewComment("");
      setSelectedImage(null);
      setImagePreview(null);
      toast.success(t.discussion.commentPosted);
      // Immediately refresh comments list
      await fetchComments();
    }
  };

  const handleTopicReaction = async (reactionType: string) => {
    if (!currentUserId || !topic) return;

    const existingReaction = topic.reactions.find((r) => r.user_id === currentUserId);

    if (existingReaction?.reaction_type === reactionType) {
      await supabase
        .from("discussion_reactions")
        .delete()
        .eq("topic_id", topic.id)
        .eq("user_id", currentUserId);
    } else {
      await supabase.from("discussion_reactions").upsert(
        {
          topic_id: topic.id,
          user_id: currentUserId,
          reaction_type: reactionType,
        },
        { onConflict: "topic_id,user_id" }
      );
    }
    fetchTopic();
  };

  const handleCommentReaction = async (commentId: string, reactionType: string) => {
    if (!currentUserId) return;

    const comment = comments.find((c) => c.id === commentId);
    const existingReaction = comment?.reactions.find((r) => r.user_id === currentUserId);

    if (existingReaction?.reaction_type === reactionType) {
      await supabase
        .from("discussion_comment_reactions")
        .delete()
        .eq("comment_id", commentId)
        .eq("user_id", currentUserId);
    } else {
      await supabase.from("discussion_comment_reactions").upsert(
        {
          comment_id: commentId,
          user_id: currentUserId,
          reaction_type: reactionType,
        },
        { onConflict: "comment_id,user_id" }
      );
    }
    fetchComments();
  };

  const handleDeleteComment = async (commentId: string, imageUrl: string | null) => {
    if (imageUrl) {
      const fileName = imageUrl.split("/discussion-images/")[1];
      if (fileName) {
        await supabase.storage.from("discussion-images").remove([fileName]);
      }
    }

    const { error } = await supabase
      .from("discussion_comments")
      .delete()
      .eq("id", commentId);

    if (error) {
      toast.error(t.discussion.toasts.deleteCommentError);
    } else {
      toast.success(t.discussion.commentDeleted);
      fetchComments();
    }
  };

  if (loading || !topic) {
    return <div>{t.common.loading}</div>;
  }

  const likeCount = topic.reactions.filter((r) => r.reaction_type === "like").length;
  const dislikeCount = topic.reactions.filter((r) => r.reaction_type === "dislike").length;
  const userLiked = topic.reactions.some(
    (r) => r.user_id === currentUserId && r.reaction_type === "like"
  );
  const userDisliked = topic.reactions.some(
    (r) => r.user_id === currentUserId && r.reaction_type === "dislike"
  );

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        <Button
          variant="ghost"
          className="mb-4"
          onClick={() => navigate("/discussion")}
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          {t.discussion.backToTopics}
        </Button>

        <Card className="mb-6">
          <CardContent className="pt-6">
            <div className="flex items-start gap-4">
              <Avatar>
                <AvatarFallback>
                  {topic.profiles?.full_name?.charAt(0).toUpperCase() || "U"}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1">
                <h1 className="text-2xl font-bold mb-2">{topic.title}</h1>
                <p className="text-sm text-muted-foreground mb-4">
                  by {topic.profiles?.full_name || t.discussion.unknownUser} •{" "}
                  {new Date(topic.created_at).toLocaleString()}
                </p>
                <p className="mb-4">{topic.content}</p>
                {topic.image_url && (
                  <img
                    src={topic.image_url}
                    alt={t.discussion.topic}
                    className="max-w-md rounded mb-4 cursor-pointer hover:opacity-90 transition-opacity"
                    onClick={() => setViewingImage(topic.image_url)}
                  />
                )}
                <div className="flex items-center gap-4">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleTopicReaction("like")}
                    className={userLiked ? "text-primary" : ""}
                  >
                    <Heart className={`h-4 w-4 mr-1 ${userLiked ? "fill-current" : ""}`} />
                    {likeCount}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleTopicReaction("dislike")}
                    className={userDisliked ? "text-destructive" : ""}
                  >
                    <ThumbsDown
                      className={`h-4 w-4 mr-1 ${userDisliked ? "fill-current" : ""}`}
                    />
                    {dislikeCount}
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <h2 className="text-xl font-semibold mb-4">
              {t.discussion.comments} ({comments.length})
            </h2>

            <form onSubmit={handleSubmitComment} className="mb-6 space-y-4">
              <Textarea
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder={t.discussion.writeComment}
                className="resize-none"
                rows={3}
              />

              {imagePreview && (
                <div className="relative w-32 h-32">
                  <img
                    src={imagePreview}
                    alt={t.discussion.preview}
                    className="w-full h-full object-cover rounded"
                  />
                  <Button
                    type="button"
                    variant="destructive"
                    size="icon"
                    className="absolute top-1 right-1 h-6 w-6"
                    onClick={() => {
                      setSelectedImage(null);
                      setImagePreview(null);
                    }}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              )}

              <div className="flex gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageSelect}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImageIcon className="h-4 w-4 mr-2" />
                  {t.discussion.addImage}
                </Button>
                <Button type="submit" size="sm" className="ml-auto">
                  {t.discussion.postComment}
                </Button>
              </div>
            </form>

            <ScrollArea className="max-h-[600px]">
              <div>
                {comments.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">
                    {t.discussion.noComments}
                  </p>
                ) : (
                  comments.map((comment) => (
                    <DiscussionCommentCard
                      key={comment.id}
                      comment={comment}
                      currentUserId={currentUserId}
                      onReaction={handleCommentReaction}
                      onDelete={handleDeleteComment}
                    />
                  ))
                )}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>

        <Dialog open={!!viewingImage} onOpenChange={() => setViewingImage(null)}>
          <DialogContent className="max-w-4xl w-full p-0">
            {viewingImage && (
              <img src={viewingImage} alt={t.discussion.fullSize} className="w-full h-auto rounded-lg" />
            )}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
};

export default DiscussionTopic;
