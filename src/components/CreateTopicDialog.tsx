import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Image as ImageIcon, Trash2, Plus } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

interface CreateTopicDialogProps {
  currentUserId: string;
  onTopicCreated: () => void;
}

export const CreateTopicDialog = ({
  currentUserId,
  onTopicCreated,
}: CreateTopicDialogProps) => {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    if (!selectedImage) return null;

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      toast.error(t.discussion.titleContentRequired);
      return;
    }

    const imageUrl = await uploadImage();

    const { error } = await supabase.from("discussion_topics").insert({
      user_id: currentUserId,
      title: title.trim(),
      content: content.trim(),
      image_url: imageUrl,
    });

    if (error) {
      toast.error(t.discussion.toasts.postError);
    } else {
      setTitle("");
      setContent("");
      setSelectedImage(null);
      setImagePreview(null);
      setOpen(false);
      toast.success(t.discussion.topicCreatedSuccess);
      onTopicCreated();
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="lg">
          <Plus className="h-4 w-4 mr-2" />
          {t.discussion.newTopic}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t.discussion.createNewTopic}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t.discussion.topicTitle}
              className="text-lg font-semibold"
            />
          </div>
          <div>
            <Textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={t.discussion.contentPlaceholder}
              className="resize-none min-h-[150px]"
            />
          </div>

          {imagePreview && (
            <div className="relative w-32 h-32">
              <img
                src={imagePreview}
                alt="Preview"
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
              onClick={() => fileInputRef.current?.click()}
            >
              <ImageIcon className="h-4 w-4 mr-2" />
              {t.discussion.addImage}
            </Button>
            <Button type="submit" className="ml-auto">
              {t.discussion.createTopic}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
