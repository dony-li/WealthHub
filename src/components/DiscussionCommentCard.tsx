import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Heart, ThumbsDown, Trash2 } from "lucide-react";
import { useState } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useLanguage } from "@/contexts/LanguageContext";

interface Comment {
  id: string;
  user_id: string;
  content: string;
  image_url: string | null;
  created_at: string;
  profiles: { full_name: string | null };
  reactions: { reaction_type: string; user_id: string }[];
}

interface DiscussionCommentCardProps {
  comment: Comment;
  currentUserId: string | null;
  onReaction: (commentId: string, reactionType: string) => void;
  onDelete: (commentId: string, imageUrl: string | null) => void;
}

export const DiscussionCommentCard = ({
  comment,
  currentUserId,
  onReaction,
  onDelete,
}: DiscussionCommentCardProps) => {
  const [viewingImage, setViewingImage] = useState<string | null>(null);
  const { t } = useLanguage();

  const likeCount = comment.reactions.filter((r) => r.reaction_type === "like").length;
  const dislikeCount = comment.reactions.filter((r) => r.reaction_type === "dislike").length;
  const userLiked = comment.reactions.some(
    (r) => r.user_id === currentUserId && r.reaction_type === "like"
  );
  const userDisliked = comment.reactions.some(
    (r) => r.user_id === currentUserId && r.reaction_type === "dislike"
  );

  return (
    <>
      <div className="flex items-start gap-4 py-4 border-b last:border-b-0">
        <Avatar className="h-8 w-8">
          <AvatarFallback>
            {comment.profiles?.full_name?.charAt(0).toUpperCase() || "U"}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1">
            <div className="flex items-center justify-between mb-2">
            <p className="font-medium text-sm">
              {comment.profiles?.full_name || t.discussion.unknownUser}
            </p>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {new Date(comment.created_at).toLocaleString()}
              </span>
              {comment.user_id === currentUserId && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={() => onDelete(comment.id, comment.image_url)}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              )}
            </div>
          </div>
          <p className="text-sm mb-2">{comment.content}</p>
          {comment.image_url && (
            <img
              src={comment.image_url}
              alt={t.discussion.commentAttachment}
              className="max-w-xs rounded mb-2 cursor-pointer hover:opacity-90 transition-opacity"
              onClick={() => setViewingImage(comment.image_url)}
            />
          )}
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2"
              onClick={() => onReaction(comment.id, "like")}
            >
              <Heart
                className={`h-3 w-3 mr-1 ${userLiked ? "fill-current text-primary" : ""}`}
              />
              <span className="text-xs">{likeCount}</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2"
              onClick={() => onReaction(comment.id, "dislike")}
            >
              <ThumbsDown
                className={`h-3 w-3 mr-1 ${
                  userDisliked ? "fill-current text-destructive" : ""
                }`}
              />
              <span className="text-xs">{dislikeCount}</span>
            </Button>
          </div>
        </div>
      </div>

      <Dialog open={!!viewingImage} onOpenChange={() => setViewingImage(null)}>
        <DialogContent className="max-w-4xl w-full p-0">
          {viewingImage && (
            <img src={viewingImage} alt={t.discussion.fullSize} className="w-full h-auto rounded-lg" />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};
