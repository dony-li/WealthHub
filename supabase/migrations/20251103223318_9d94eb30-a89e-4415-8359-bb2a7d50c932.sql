-- Update discussion-images bucket size limit to 100KB
UPDATE storage.buckets 
SET file_size_limit = 102400 
WHERE id = 'discussion-images';