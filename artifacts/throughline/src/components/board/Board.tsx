import {
  BoardCard as BoardCardType,
  useActOnItem,
  getGetBoardQueryKey,
  getGetStatsQueryKey,
} from "@workspace/api-client-react";
import { BoardColumn } from "./BoardColumn";
import { CircleDashed, Search, RotateCw } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

interface BoardProps {
  items: BoardCardType[];
  isLoading?: boolean;
}

type BoardStatus = BoardCardType["status"];

interface BoardQueryData {
  workItems: BoardCardType[];
}

export function Board({ items, isLoading }: BoardProps) {
  const [search, setSearch] = useState("");
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overStatus, setOverStatus] = useState<BoardStatus | null>(null);
  const queryClient = useQueryClient();
  const actOnItem = useActOnItem();
  const { toast } = useToast();

  const handleDropItem = (itemId: string, newStatus: BoardStatus) => {
    setDraggingId(null);
    setOverStatus(null);

    const item = items.find((i) => i.id === itemId);
    if (!item || item.status === newStatus) return;

    const boardKey = getGetBoardQueryKey();
    const previous = queryClient.getQueryData<BoardQueryData>(boardKey);

    queryClient.setQueryData<BoardQueryData>(boardKey, (old) => {
      if (!old) return old;
      return {
        ...old,
        workItems: old.workItems.map((w) =>
          w.id === itemId ? { ...w, status: newStatus } : w,
        ),
      };
    });

    actOnItem.mutate(
      {
        data: {
          workItemId: itemId,
          action: "set_status",
          payload: { status: newStatus },
        },
      },
      {
        onError: () => {
          if (previous) queryClient.setQueryData(boardKey, previous);
          toast({
            variant: "destructive",
            title: "Update failed",
            description: "Could not move the item. Reverted to previous status.",
          });
        },
        onSettled: () => {
          queryClient.invalidateQueries({ queryKey: getGetBoardQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetStatsQueryKey() });
        },
      },
    );
  };

  const filteredItems = items.filter(
    (item) =>
      item.title.toLowerCase().includes(search.toLowerCase()) ||
      item.owner?.toLowerCase().includes(search.toLowerCase()),
  );

  const todoItems = filteredItems.filter((i) => i.status === "todo");
  const inProgressItems = filteredItems.filter((i) => i.status === "in_progress");
  const inReviewItems = filteredItems.filter((i) => i.status === "in_review");
  const doneItems = filteredItems.filter((i) => i.status === "done");

  if (isLoading) {
    return (
      <div className="h-full flex items-center justify-center text-muted-foreground font-mono">
        <RotateCw className="w-5 h-5 animate-spin mr-2" />
        INITIALIZING.BOARD...
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center border-2 border-dashed border-border/50 rounded-lg bg-card/20 backdrop-blur-sm">
        <div className="w-16 h-16 rounded-full bg-secondary/50 flex items-center justify-center mb-6">
          <CircleDashed className="w-8 h-8 text-muted-foreground" />
        </div>
        <h3 className="text-xl font-serif font-medium text-foreground mb-2">Awaiting Intelligence</h3>
        <p className="text-muted-foreground max-w-sm text-center mb-6">
          The board is empty. Ingest a meeting transcript to extract action items and populate the workspace.
        </p>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="relative w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Filter items..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 bg-card/50 border-border/50 focus-visible:ring-primary/50"
          />
        </div>
      </div>

      <ScrollArea className="flex-1 w-full">
        <div className="flex h-full gap-6 min-w-max pb-4">
          <BoardColumn
            title="Todo"
            status="todo"
            items={todoItems}
            color="hsl(var(--status-todo))"
            draggingId={draggingId}
            isOver={overStatus === "todo"}
            onItemDragStart={setDraggingId}
            onColumnDragOver={setOverStatus}
            onItemDrop={handleDropItem}
          />
          <BoardColumn
            title="In Progress"
            status="in_progress"
            items={inProgressItems}
            color="hsl(var(--status-in-progress))"
            draggingId={draggingId}
            isOver={overStatus === "in_progress"}
            onItemDragStart={setDraggingId}
            onColumnDragOver={setOverStatus}
            onItemDrop={handleDropItem}
          />
          <BoardColumn
            title="In Review"
            status="in_review"
            items={inReviewItems}
            color="hsl(var(--status-in-review))"
            draggingId={draggingId}
            isOver={overStatus === "in_review"}
            onItemDragStart={setDraggingId}
            onColumnDragOver={setOverStatus}
            onItemDrop={handleDropItem}
          />
          <BoardColumn
            title="Done"
            status="done"
            items={doneItems}
            color="hsl(var(--status-done))"
            draggingId={draggingId}
            isOver={overStatus === "done"}
            onItemDragStart={setDraggingId}
            onColumnDragOver={setOverStatus}
            onItemDrop={handleDropItem}
          />
        </div>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </div>
  );
}
