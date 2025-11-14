-- Add foreign key constraint from discussion_topics to profiles
ALTER TABLE public.discussion_topics
DROP CONSTRAINT IF EXISTS discussion_topics_user_id_fkey;

ALTER TABLE public.discussion_topics
ADD CONSTRAINT discussion_topics_user_id_fkey 
FOREIGN KEY (user_id) 
REFERENCES public.profiles(id) 
ON DELETE CASCADE;

-- Add foreign key constraint from discussion_comments to profiles
ALTER TABLE public.discussion_comments
DROP CONSTRAINT IF EXISTS discussion_comments_user_id_fkey;

ALTER TABLE public.discussion_comments
ADD CONSTRAINT discussion_comments_user_id_fkey 
FOREIGN KEY (user_id) 
REFERENCES public.profiles(id) 
ON DELETE CASCADE;