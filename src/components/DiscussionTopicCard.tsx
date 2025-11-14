import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Heart, ThumbsDown, MessageSquare, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useLanguage } from "@/contexts/LanguageContext";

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

interface DiscussionTopicCardProps {
  topic: Topic;
  currentUserId: string | null;
  onReaction: (topicId: string, reactionType: string) => void;
  onDelete: (topicId: string, imageUrl: string | null) => void;
}

export const DiscussionTopicCard = ({
  topic,
  currentUserId,
  onReaction,
  onDelete,
}: DiscussionTopicCardProps) => {
  const navigate = useNavigate();
  const { t } = useLanguage();

  const likeCount = topic.reactions.filter((r) => r.reaction_type === "like").length;
  const dislikeCount = topic.reactions.filter((r) => r.reaction_type === "dislike").length;
  const userLiked = topic.reactions.some(
    (r) => r.user_id === currentUserId && r.reaction_type === "like"
  );
  const userDisliked = topic.reactions.some(
    (r) => r.user_id === currentUserId && r.reaction_type === "dislike"
  );

  return (
    <Card className="hover:shadow-md transition-shadow cursor-pointer">
      <CardContent className="pt-6">
        <div className="flex items-start gap-4">
          <Avatar>
            <AvatarFallback>
              {topic.profiles?.full_name?.charAt(0).toUpperCase() || "U"}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1">
            <div className="flex items-center justify-between mb-2">
              <div className="flex-1" onClick={() => navigate(`/discussion/${topic.id}`)}>
                <h3 className="font-semibold text-lg hover:text-primary">{topic.title}</h3>
                <p className="text-sm text-muted-foreground">
                  by {topic.profiles?.full_name || t.discussion.unknownUser} •{" "}
                  {new Date(topic.created_at).toLocaleDateString()}
                </p>
              </div>
              {topic.user_id === currentUserId && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(topic.id, topic.image_url);
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
            <div onClick={() => navigate(`/discussion/${topic.id}`)}>
              <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                {topic.content}
              </p>
            </div>
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  onReaction(topic.id, "like");
                }}
                className={userLiked ? "text-primary" : ""}
              >
                <Heart className={`h-4 w-4 mr-1 ${userLiked ? "fill-current" : ""}`} />
                {likeCount}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  onReaction(topic.id, "dislike");
                }}
                className={userDisliked ? "text-destructive" : ""}
              >
                <ThumbsDown
                  className={`h-4 w-4 mr-1 ${userDisliked ? "fill-current" : ""}`}
                />
                {dislikeCount}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate(`/discussion/${topic.id}`)}
              >
                <MessageSquare className="h-4 w-4 mr-1" />
                {topic.comment_count || 0}
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
