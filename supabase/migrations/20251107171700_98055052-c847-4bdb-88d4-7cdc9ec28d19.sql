-- Create storage bucket for chat images
INSERT INTO storage.buckets (id, name, public)
VALUES ('chat-images', 'chat-images', true);

-- Add image_url column to chat_messages
ALTER TABLE public.chat_messages
ADD COLUMN image_url TEXT;

-- RLS policies for chat-images bucket
CREATE POLICY "Users can upload their own chat images"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'chat-images' AND
  auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can view chat images from their conversations"
ON storage.objects
FOR SELECT
USING (
  bucket_id = 'chat-images' AND
  EXISTS (
    SELECT 1 FROM public.chat_messages
    WHERE (sender_id = auth.uid() OR receiver_id = auth.uid())
    AND image_url LIKE '%' || name || '%'
  )
);

CREATE POLICY "Users can delete their own chat images"
ON storage.objects
FOR DELETE
USING (
  bucket_id = 'chat-images' AND
  auth.uid()::text = (storage.foldername(name))[1]
);