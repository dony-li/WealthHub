-- Create chat connections table for managing invites and blocks
CREATE TABLE public.chat_connections (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  requester_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'blocked')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(requester_id, recipient_id)
);

-- Enable RLS
ALTER TABLE public.chat_connections ENABLE ROW LEVEL SECURITY;

-- Users can view connections they're involved in
CREATE POLICY "Users can view their connections"
ON public.chat_connections
FOR SELECT
USING (auth.uid() = requester_id OR auth.uid() = recipient_id);

-- Users can create connection requests
CREATE POLICY "Users can create connection requests"
ON public.chat_connections
FOR INSERT
WITH CHECK (auth.uid() = requester_id);

-- Recipients can update connection status
CREATE POLICY "Recipients can update connection status"
ON public.chat_connections
FOR UPDATE
USING (auth.uid() = recipient_id OR auth.uid() = requester_id);

-- Users can delete their connections
CREATE POLICY "Users can delete connections"
ON public.chat_connections
FOR DELETE
USING (auth.uid() = requester_id OR auth.uid() = recipient_id);

-- Create trigger for updated_at
CREATE TRIGGER update_chat_connections_updated_at
BEFORE UPDATE ON public.chat_connections
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_connections;