"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest } from "@/lib/api/client";
import type { ConversationInput } from "@/lib/validation/schemas";

/** Records an email, text, call or note against a customer. */
export function LogConversationDialog({ customerId }: { customerId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [type, setType] = useState<ConversationInput["type"]>("call");
  const [direction, setDirection] = useState<ConversationInput["direction"]>("inbound");
  const [subject, setSubject] = useState("");
  const [content, setContent] = useState("");

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await apiRequest<{ analyzed: boolean; preferencesFound: number; warning: string | null }>("/api/conversations", "POST", {
        customerId, type, direction: type === "note" ? "internal" : direction, subject: subject || undefined, content,
      } satisfies ConversationInput);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (result.data.warning) toast.warning(result.data.warning);
      else toast.success(`Conversation saved. ${result.data.preferencesFound} preference${result.data.preferencesFound === 1 ? "" : "s"} found.`);
      setOpen(false);
      setSubject("");
      setContent("");
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="size-4" aria-hidden />
          Log conversation
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Log a conversation</DialogTitle>
            <DialogDescription>The original text is stored as-is and can never be edited afterwards.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="conversation-type">Type</Label>
              <Select value={type} onValueChange={(value) => setType(value as ConversationInput["type"])}>
                <SelectTrigger id="conversation-type" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="call">Call</SelectItem>
                  <SelectItem value="email">Email</SelectItem>
                  <SelectItem value="sms">Text message</SelectItem>
                  <SelectItem value="note">Internal note</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {type !== "note" && (
              <div className="flex flex-col gap-2">
                <Label htmlFor="conversation-direction">Direction</Label>
                <Select value={direction} onValueChange={(value) => setDirection(value as ConversationInput["direction"])}>
                  <SelectTrigger id="conversation-direction" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="inbound">From customer</SelectItem>
                    <SelectItem value="outbound">To customer</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          {type === "email" && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="conversation-subject">Subject</Label>
              <Input id="conversation-subject" value={subject} maxLength={200} onChange={(event) => setSubject(event.target.value)} />
            </div>
          )}
          <div className="flex flex-col gap-2">
            <Label htmlFor="conversation-content">What was said</Label>
            <Textarea id="conversation-content" required rows={6} value={content} onChange={(event) => setContent(event.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={pending || content.trim().length === 0}>{pending ? "Saving and analyzing…" : "Save conversation"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
