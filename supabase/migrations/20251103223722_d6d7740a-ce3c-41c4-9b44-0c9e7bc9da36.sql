-- Drop the old unique constraint that allows multiple reaction types per user per discussion
ALTER TABLE discussion_reactions 
DROP CONSTRAINT IF EXISTS discussion_reactions_discussion_id_user_id_reaction_type_key;

-- Add new unique constraint to allow only one reaction per user per discussion
ALTER TABLE discussion_reactions 
ADD CONSTRAINT discussion_reactions_discussion_id_user_id_key 
UNIQUE (discussion_id, user_id);