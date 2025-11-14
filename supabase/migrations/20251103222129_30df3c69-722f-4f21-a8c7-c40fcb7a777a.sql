-- Create discussions table
CREATE TABLE public.discussions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES profiles(id),
  content TEXT NOT NULL,
  image_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.discussions ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Anyone can view discussions" 
ON public.discussions 
FOR SELECT 
USING (true);

CREATE POLICY "Authenticated users can create discussions" 
ON public.discussions 
FOR INSERT 
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own discussions" 
ON public.discussions 
FOR UPDATE 
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own discussions" 
ON public.discussions 
FOR DELETE 
USING (auth.uid() = user_id);

-- Create reactions table
CREATE TABLE public.discussion_reactions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  discussion_id UUID NOT NULL REFERENCES discussions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id),
  reaction_type TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(discussion_id, user_id, reaction_type)
);

-- Enable RLS
ALTER TABLE public.discussion_reactions ENABLE ROW LEVEL SECURITY;

-- Create policies for reactions
CREATE POLICY "Anyone can view reactions" 
ON public.discussion_reactions 
FOR SELECT 
USING (true);

CREATE POLICY "Authenticated users can create reactions" 
ON public.discussion_reactions 
FOR INSERT 
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own reactions" 
ON public.discussion_reactions 
FOR DELETE 
USING (auth.uid() = user_id);

-- Create trigger for discussions updated_at
CREATE TRIGGER update_discussions_updated_at
BEFORE UPDATE ON public.discussions
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create storage bucket for discussion images
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('discussion-images', 'discussion-images', true, 10240);

-- Storage policies
CREATE POLICY "Anyone can view discussion images" 
ON storage.objects 
FOR SELECT 
USING (bucket_id = 'discussion-images');

CREATE POLICY "Authenticated users can upload discussion images" 
ON storage.objects 
FOR INSERT 
WITH CHECK (bucket_id = 'discussion-images' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can update their own discussion images" 
ON storage.objects 
FOR UPDATE 
USING (bucket_id = 'discussion-images' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can delete their own discussion images" 
ON storage.objects 
FOR DELETE 
USING (bucket_id = 'discussion-images' AND auth.uid()::text = (storage.foldername(name))[1]);