import { BoardCard as BoardCardType, useActOnItem, getGetBoardQueryKey, getGetStatsQueryKey } from "@workspace/api-client-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Clock, MessageSquare, AlertCircle, ChevronRight, MoreHorizontal } from "lucide-react";
import { SiLinear, SiNotion, SiSlack } from "react-icons/si";
import { useState } from "react";
import { ItemDetailModal } from "../item/ItemDetailModal";
import { useQueryClient } from "@tanstack/react-query";
import { DragEvent } from "react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";

interface BoardItemProps {
  item: BoardCardType;
  isDragging?: boolean;
  onDragStart?: (id: string) => void;
  onDragEnd?: () => void;
}

export function BoardItem({
  item,
  isDragging,
  onDragStart,
  onDragEnd,
}: BoardItemProps) {
  const [detailOpen, setDetailOpen] = useState(false);
  const queryClient = useQueryClient();
  const actOnItem = useActOnItem();

  const handleStatusChange = (status: BoardCardType["status"]) => {
    actOnItem.mutate({
      data: {
        workItemId: item.id,
        action: "set_status",
        payload: { status }
      }
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetBoardQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetStatsQueryKey() });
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

  const getStatusColor = (status: string) => {
    switch (status) {
      case "todo": return "text-[hsl(var(--status-todo))]";
      case "in_progress": return "text-[hsl(var(--status-in-progress))]";
      case "in_review": return "text-[hsl(var(--status-in-review))]";
      case "done": return "text-[hsl(var(--status-done))]";
      default: return "text-muted-foreground";
    }
  };

  return (
    <>
      <Card 
        draggable
        onDragStart={(e: DragEvent<HTMLDivElement>) => {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", item.id);
          onDragStart?.(item.id);
        }}
        onDragEnd={() => onDragEnd?.()}
        className={cn(
          "group relative flex flex-col gap-3 p-4 bg-card border border-border shadow-sm hover:border-primary/50 hover:shadow-md transition-all cursor-grab active:cursor-grabbing overflow-hidden",
          isDragging && "opacity-40 ring-1 ring-primary/50",
        )}
        onClick={() => setDetailOpen(true)}
      >
        {/* Priority indicator line */}
        <div className={`absolute top-0 left-0 w-full h-[2px] ${
          item.priority === 'high' ? 'bg-destructive/80' : 
          item.priority === 'medium' ? 'bg-amber-500/80' : 'bg-transparent'
        }`} />

        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap gap-2 mb-1">
            <Badge variant="outline" className={`font-mono text-[10px] uppercase px-1.5 py-0 rounded-sm ${getPriorityColor(item.priority)}`}>
              {item.priority}
            </Badge>
            {item.service && (
              <Badge variant="outline" className="font-mono text-[10px] uppercase px-1.5 py-0 rounded-sm bg-secondary/30 text-muted-foreground border-border">
                {item.service}
              </Badge>
            )}
          </div>
          
          <DropdownMenu>
            <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
              <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-foreground -mr-2 -mt-2">
                <MoreHorizontal className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40 font-mono text-xs">
              <DropdownMenuLabel>Change Status</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleStatusChange("todo"); }}>
                <span className={`w-2 h-2 rounded-full mr-2 bg-[hsl(var(--status-todo))]`} /> Todo
              </DropdownMenuItem>
              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleStatusChange("in_progress"); }}>
                <span className={`w-2 h-2 rounded-full mr-2 bg-[hsl(var(--status-in-progress))]`} /> In Progress
              </DropdownMenuItem>
              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleStatusChange("in_review"); }}>
                <span className={`w-2 h-2 rounded-full mr-2 bg-[hsl(var(--status-in-review))]`} /> In Review
              </DropdownMenuItem>
              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleStatusChange("done"); }}>
                <span className={`w-2 h-2 rounded-full mr-2 bg-[hsl(var(--status-done))]`} /> Done
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <h4 className="font-medium text-sm text-foreground leading-snug line-clamp-2">
          {item.title}
        </h4>

        <div className="flex items-center justify-between mt-1">
          <div className="flex items-center gap-2">
            {item.owner ? (
              <Avatar className="w-6 h-6 border border-border">
                <AvatarFallback className="text-[10px] bg-secondary text-secondary-foreground font-mono">
                  {item.owner.substring(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
            ) : (
              <div className="w-6 h-6 rounded-full border border-dashed border-muted-foreground/50 flex items-center justify-center">
                <AlertCircle className="w-3 h-3 text-muted-foreground/50" />
              </div>
            )}
            
            {item.events.length > 0 && (
              <div className="flex items-center text-xs text-muted-foreground gap-1">
                <MessageSquare className="w-3 h-3" />
                <span className="font-mono">{item.events.length}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 text-muted-foreground/70">
            {item.links.linear && <SiLinear className={`w-3.5 h-3.5 ${item.links.linear.url ? 'text-foreground' : ''}`} />}
            {item.links.notion && <SiNotion className={`w-3.5 h-3.5 ${item.links.notion.url ? 'text-foreground' : ''}`} />}
            {item.links.slack && <SiSlack className={`w-3.5 h-3.5 ${item.links.slack.url ? 'text-foreground' : ''}`} />}
          </div>
        </div>
      </Card>

      <ItemDetailModal 
        item={item} 
        open={detailOpen} 
        onOpenChange={setDetailOpen} 
      />
    </>
  );
}
