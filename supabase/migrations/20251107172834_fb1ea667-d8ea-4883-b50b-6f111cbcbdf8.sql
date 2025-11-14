-- Rename discussions table to discussion_topics and add title
ALTER TABLE public.discussions RENAME TO discussion_topics;
ALTER TABLE public.discussion_topics ADD COLUMN title TEXT;
UPDATE public.discussion_topics SET title = LEFT(content, 50) WHERE title IS NULL;
ALTER TABLE public.discussion_topics ALTER COLUMN title SET NOT NULL;

-- Rename the foreign key constraint
ALTER TABLE public.discussion_topics 
  DROP CONSTRAINT IF EXISTS discussions_user_id_fkey;
ALTER TABLE public.discussion_topics 
  ADD CONSTRAINT discussion_topics_user_id_fkey 
  FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Rename discussion_reactions FK
ALTER TABLE public.discussion_reactions 
  RENAME COLUMN discussion_id TO topic_id;
ALTER TABLE public.discussion_reactions
  DROP CONSTRAINT IF EXISTS discussion_reactions_discussion_id_fkey;
ALTER TABLE public.discussion_reactions
  ADD CONSTRAINT discussion_reactions_topic_id_fkey
  FOREIGN KEY (topic_id) REFERENCES public.discussion_topics(id) ON DELETE CASCADE;

-- Create discussion_comments table
CREATE TABLE public.discussion_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id UUID NOT NULL REFERENCES public.discussion_topics(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  content TEXT NOT NULL,
  image_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on discussion_comments
ALTER TABLE public.discussion_comments ENABLE ROW LEVEL SECURITY;

-- RLS policies for discussion_comments
CREATE POLICY "Anyone can view comments"
ON public.discussion_comments
FOR SELECT
USING (true);

CREATE POLICY "Authenticated users can create comments"
ON public.discussion_comments
FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own comments"
ON public.discussion_comments
FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own comments"
ON public.discussion_comments
FOR DELETE
USING (auth.uid() = user_id);

-- Create discussion_comment_reactions table
CREATE TABLE public.discussion_comment_reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  comment_id UUID NOT NULL REFERENCES public.discussion_comments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  reaction_type TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(comment_id, user_id)
);

-- Enable RLS on discussion_comment_reactions
ALTER TABLE public.discussion_comment_reactions ENABLE ROW LEVEL SECURITY;

-- RLS policies for discussion_comment_reactions
CREATE POLICY "Anyone can view comment reactions"
ON public.discussion_comment_reactions
FOR SELECT
USING (true);

CREATE POLICY "Authenticated users can create comment reactions"
ON public.discussion_comment_reactions
FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own comment reactions"
ON public.discussion_comment_reactions
FOR DELETE
USING (auth.uid() = user_id);

-- Add updated_at trigger for comments
CREATE TRIGGER update_discussion_comments_updated_at
BEFORE UPDATE ON public.discussion_comments
FOR EACH ROW
EXECUTE FUNCTION public.handle_updated_at();

-- Enable realtime for new tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.discussion_comments;
ALTER PUBLICATION supabase_realtime ADD TABLE public.discussion_comment_reactions;