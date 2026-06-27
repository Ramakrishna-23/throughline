import { BoardCard as BoardCardType, useActOnItem, getGetBoardQueryKey, getGetStatsQueryKey } from "@workspace/api-client-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { SiLinear, SiNotion, SiSlack } from "react-icons/si";
import { Clock, Send, ExternalLink, GitCommit, Target, Hash } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface ItemDetailModalProps {
  item: BoardCardType;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ItemDetailModal({ item, open, onOpenChange }: ItemDetailModalProps) {
  const [commentText, setCommentText] = useState("");
  const actOnItem = useActOnItem();
  const queryClient = useQueryClient();

  const handleStatusChange = (newStatus: string) => {
    actOnItem.mutate({
      data: {
        workItemId: item.id,
        action: "set_status",
        payload: { status: newStatus }
      }
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetBoardQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetStatsQueryKey() });
      }
    });
  };

  const handlePostComment = () => {
    if (!commentText.trim()) return;
    
    actOnItem.mutate({
      data: {
        workItemId: item.id,
        action: "comment_slack",
        payload: { text: commentText }
      }
    }, {
      onSuccess: () => {
        setCommentText("");
        queryClient.invalidateQueries({ queryKey: getGetBoardQueryKey() });
      }
    });
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "high": return "text-destructive border-destructive/30 bg-destructive/10";
      case "medium": return "text-amber-500 border-amber-500/30 bg-amber-500/10";
      case "low": return "text-muted-foreground border-border bg-secondary/50";
      default: return "text-muted-foreground border-border bg-secondary/50";
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[92vw] max-w-2xl max-h-[85vh] bg-card p-0 flex flex-col gap-0 overflow-hidden">
        <ScrollArea className="flex-1 min-h-0">
          <div className="p-6">
            <DialogHeader className="mb-6 text-left">
              <div className="flex items-center justify-between gap-4 mb-4 pr-8">
                <Badge variant="outline" className={`font-mono text-xs uppercase px-2 py-0.5 rounded-sm ${getPriorityColor(item.priority)}`}>
                  {item.priority} Priority
                </Badge>
                
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground font-mono uppercase tracking-wider">Status:</span>
                  <Select value={item.status} onValueChange={handleStatusChange}>
                    <SelectTrigger className="w-[140px] h-8 bg-secondary/50 border-border font-mono text-xs uppercase">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="font-mono text-xs uppercase">
                      <SelectItem value="todo">Todo</SelectItem>
                      <SelectItem value="in_progress">In Progress</SelectItem>
                      <SelectItem value="in_review">In Review</SelectItem>
                      <SelectItem value="done">Done</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <DialogTitle className="text-2xl font-serif leading-tight">
                {item.title}
              </DialogTitle>
              
              <div className="flex items-center gap-4 mt-4 text-sm text-muted-foreground">
                {item.owner && (
                  <div className="flex items-center gap-2">
                    <Avatar className="w-6 h-6 border border-border">
                      <AvatarFallback className="text-[10px] bg-secondary text-secondary-foreground font-mono">
                        {item.owner.substring(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="font-medium">{item.owner}</span>
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <Hash className="w-4 h-4" />
                  <span className="font-mono">{item.id.substring(0, 8)}</span>
                </div>
              </div>
            </DialogHeader>

            <Separator className="bg-border/50 my-6" />

            {/* Content Sections */}
            <div className="space-y-8">
              {/* Acceptance Criteria */}
              {item.acceptance && (
                <section>
                  <h4 className="flex items-center gap-2 text-sm font-mono uppercase tracking-wider text-muted-foreground mb-3">
                    <Target className="w-4 h-4" /> Acceptance Criteria
                  </h4>
                  <div className="bg-secondary/20 border border-border/50 rounded-md p-4 text-sm leading-relaxed prose prose-sm dark:prose-invert">
                    {item.acceptance}
                  </div>
                </section>
              )}

              {/* Tool Links */}
              <section>
                <h4 className="text-sm font-mono uppercase tracking-wider text-muted-foreground mb-3">
                  Provisioned Links
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  {item.links.linear && (
                    <a 
                      href={item.links.linear.url || '#'} 
                      target="_blank" 
                      rel="noreferrer"
                      className={`flex items-center gap-3 p-3 rounded-md border ${item.links.linear.url ? 'border-border/50 bg-secondary/20 hover:bg-secondary/40' : 'border-dashed border-border/30 bg-transparent opacity-50 cursor-default'} transition-colors`}
                    >
                      <SiLinear className="w-5 h-5 text-[#5E6AD2]" />
                      <div className="flex flex-col">
                        <span className="text-sm font-medium">Linear Issue</span>
                        <span className="text-xs text-muted-foreground font-mono">{item.links.linear.status}</span>
                      </div>
                      {item.links.linear.url && <ExternalLink className="w-3 h-3 ml-auto text-muted-foreground" />}
                    </a>
                  )}
                  
                  {item.links.notion && (
                    <a 
                      href={item.links.notion.url || '#'} 
                      target="_blank" 
                      rel="noreferrer"
                      className={`flex items-center gap-3 p-3 rounded-md border ${item.links.notion.url ? 'border-border/50 bg-secondary/20 hover:bg-secondary/40' : 'border-dashed border-border/30 bg-transparent opacity-50 cursor-default'} transition-colors`}
                    >
                      <SiNotion className="w-5 h-5 text-foreground" />
                      <div className="flex flex-col">
                        <span className="text-sm font-medium">Notion Page</span>
                        <span className="text-xs text-muted-foreground font-mono">{item.links.notion.status}</span>
                      </div>
                      {item.links.notion.url && <ExternalLink className="w-3 h-3 ml-auto text-muted-foreground" />}
                    </a>
                  )}

                  {item.links.slack && (
                    <a 
                      href={item.links.slack.url || '#'} 
                      target="_blank" 
                      rel="noreferrer"
                      className={`flex items-center gap-3 p-3 rounded-md border ${item.links.slack.url ? 'border-border/50 bg-secondary/20 hover:bg-secondary/40' : 'border-dashed border-border/30 bg-transparent opacity-50 cursor-default'} transition-colors`}
                    >
                      <SiSlack className="w-5 h-5 text-[#E01E5A]" />
                      <div className="flex flex-col">
                        <span className="text-sm font-medium">Slack Thread</span>
                        <span className="text-xs text-muted-foreground font-mono">{item.links.slack.status}</span>
                      </div>
                      {item.links.slack.url && <ExternalLink className="w-3 h-3 ml-auto text-muted-foreground" />}
                    </a>
                  )}
                </div>
              </section>

              {/* Event History */}
              <section>
                <h4 className="flex items-center gap-2 text-sm font-mono uppercase tracking-wider text-muted-foreground mb-4">
                  <GitCommit className="w-4 h-4" /> Activity Log
                </h4>
                <div className="space-y-4 pl-2 border-l border-border/50 ml-2">
                  {item.events.map((event, i) => (
                    <div key={i} className="relative pl-6">
                      <div className="absolute -left-[5px] top-1.5 w-2 h-2 rounded-full bg-primary/20 border border-primary/50" />
                      <div className="flex items-baseline gap-2 mb-1">
                        <span className="font-medium text-sm text-foreground capitalize">{event.source}</span>
                        <span className="text-xs text-muted-foreground">{event.kind.replace(/_/g, ' ')}</span>
                        <span className="text-[10px] text-muted-foreground/50 font-mono ml-auto">
                          {new Date(event.at).toLocaleString()}
                        </span>
                      </div>
                      {event.payload && Boolean(event.payload.text) && (
                        <div className="text-sm bg-secondary/20 border border-border/30 p-2 rounded mt-1 text-muted-foreground">
                          {event.payload.text as string}
                        </div>
                      )}
                    </div>
                  ))}
                  {item.events.length === 0 && (
                    <div className="pl-6 text-sm text-muted-foreground/50 font-mono italic">
                      No activity recorded yet
                    </div>
                  )}
                </div>
              </section>
            </div>
          </div>
        </ScrollArea>
        
        {/* Comment Input */}
        <div className="p-4 border-t border-border/50 bg-background/50 shrink-0">
          <div className="flex gap-2">
            <Input 
              placeholder="Reply to thread in Slack..." 
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              className="bg-card/50"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handlePostComment();
                }
              }}
            />
            <Button 
              size="icon" 
              onClick={handlePostComment}
              disabled={!commentText.trim() || actOnItem.isPending}
              className="bg-primary hover:bg-primary/90 text-primary-foreground shrink-0"
            >
              <Send className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
