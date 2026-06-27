import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useIngestMeeting, getGetBoardQueryKey, getGetStatsQueryKey } from "@workspace/api-client-react";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, FileText, CheckCircle2 } from "lucide-react";

interface IngestModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function IngestModal({ open, onOpenChange }: IngestModalProps) {
  const [transcript, setTranscript] = useState("");
  const [success, setSuccess] = useState(false);
  const ingestMeeting = useIngestMeeting();
  const queryClient = useQueryClient();

  const handleIngest = () => {
    if (!transcript.trim()) return;

    ingestMeeting.mutate({
      data: { transcript }
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetBoardQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetStatsQueryKey() });
        setSuccess(true);
        setTimeout(() => {
          onOpenChange(false);
          setSuccess(false);
          setTranscript("");
        }, 2000);
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={(val) => {
      if (!ingestMeeting.isPending) {
        onOpenChange(val);
        if (!val) {
          setTimeout(() => {
            setSuccess(false);
            setTranscript("");
          }, 300);
        }
      }
    }}>
      <DialogContent className="sm:max-w-[600px] bg-card border-border shadow-2xl">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl flex items-center gap-2">
            <FileText className="w-5 h-5 text-primary" />
            Ingest Transcript
          </DialogTitle>
          <DialogDescription className="font-sans text-muted-foreground">
            Paste raw meeting transcript. The intelligence layer will extract action items, summarize decisions, and provision work tickets.
          </DialogDescription>
        </DialogHeader>

        {success ? (
          <div className="py-12 flex flex-col items-center justify-center text-center animate-in fade-in zoom-in duration-300">
            <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4">
              <CheckCircle2 className="w-8 h-8 text-primary" />
            </div>
            <h3 className="text-xl font-serif text-foreground mb-2">Processing Complete</h3>
            <p className="text-muted-foreground">Work items have been extracted and provisioned.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-4 py-4">
            <Textarea 
              placeholder="00:00 Alice: So regarding the new pipeline...&#10;00:05 Bob: I'll take care of the database migration by Friday.&#10;00:10 Alice: Great. Charlie, can you write the API spec?&#10;00:15 Charlie: Will do."
              className="min-h-[250px] font-mono text-sm resize-none bg-secondary/30 border-border/50 focus-visible:ring-primary/50 placeholder:text-muted-foreground/30"
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              disabled={ingestMeeting.isPending}
            />
          </div>
        )}

        {!success && (
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => onOpenChange(false)}
              disabled={ingestMeeting.isPending}
              className="font-mono text-xs uppercase tracking-wider"
            >
              Cancel
            </Button>
            <Button 
              onClick={handleIngest} 
              disabled={!transcript.trim() || ingestMeeting.isPending}
              className="bg-primary hover:bg-primary/90 text-primary-foreground font-mono text-xs uppercase tracking-wider min-w-[120px]"
            >
              {ingestMeeting.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Analyzing
                </>
              ) : (
                "Extract Actions"
              )}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
