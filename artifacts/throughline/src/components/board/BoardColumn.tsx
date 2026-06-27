import { BoardCard as BoardCardType } from "@workspace/api-client-react";
import { BoardItem } from "./BoardItem";
import { ScrollArea } from "@/components/ui/scroll-area";
import { DragEvent } from "react";
import { cn } from "@/lib/utils";

type BoardStatus = BoardCardType["status"];

interface BoardColumnProps {
  title: string;
  status: BoardStatus;
  items: BoardCardType[];
  color: string;
  draggingId: string | null;
  isOver: boolean;
  onItemDragStart: (id: string | null) => void;
  onColumnDragOver: (status: BoardStatus | null) => void;
  onItemDrop: (itemId: string, status: BoardStatus) => void;
}

export function BoardColumn({
  title,
  status,
  items,
  color,
  draggingId,
  isOver,
  onItemDragStart,
  onColumnDragOver,
  onItemDrop,
}: BoardColumnProps) {
  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!draggingId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    onColumnDragOver(status);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    onColumnDragOver(null);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const itemId = e.dataTransfer.getData("text/plain") || draggingId;
    if (itemId) onItemDrop(itemId, status);
  };

  return (
    <div className="flex flex-col w-[350px] flex-shrink-0 max-h-full">
      <div className="flex items-center justify-between mb-4 sticky top-0 bg-background/95 backdrop-blur z-10 pb-2">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
          <h3 className="font-mono text-sm font-semibold tracking-widest uppercase text-muted-foreground">
            {title}
          </h3>
        </div>
        <div className="text-xs font-mono bg-secondary/50 text-muted-foreground px-2 py-0.5 rounded-full">
          {items.length}
        </div>
      </div>

      <ScrollArea className="flex-1 -mx-2 px-2">
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={cn(
            "flex flex-col gap-3 pb-8 min-h-[120px] rounded-lg transition-colors duration-150",
            isOver &&
              "bg-primary/5 outline-dashed outline-1 outline-primary/40",
          )}
        >
          {items.length === 0 ? (
            <div
              className={cn(
                "h-24 border border-dashed border-border/50 rounded-lg flex items-center justify-center text-muted-foreground/50 text-xs font-mono uppercase transition-colors",
                isOver && "border-primary/50 text-primary/70",
              )}
            >
              {isOver ? "Drop Here" : "No Items"}
            </div>
          ) : (
            items.map((item, index) => (
              <div
                key={item.id}
                className="animate-stagger-3"
                style={{ animationDelay: `${0.1 + index * 0.05}s` }}
              >
                <BoardItem
                  item={item}
                  isDragging={draggingId === item.id}
                  onDragStart={onItemDragStart}
                  onDragEnd={() => {
                    onItemDragStart(null);
                    onColumnDragOver(null);
                  }}
                />
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
