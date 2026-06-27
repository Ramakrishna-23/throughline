import { Radio, Plus, AlignLeft, Settings } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { IngestModal } from "@/components/ingest/IngestModal";
import { useState } from "react";

interface HeaderProps {
  isHealthy: boolean;
}

export function Header({ isHealthy }: HeaderProps) {
  const [ingestOpen, setIngestOpen] = useState(false);

  return (
    <header className="border-b border-border/50 bg-background/80 backdrop-blur-xl sticky top-0 z-50">
      <div className="max-w-[1600px] mx-auto px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/">
            <div className="flex items-center gap-2 text-primary font-serif font-bold text-xl tracking-tight cursor-pointer hover:opacity-80 transition-opacity">
              <AlignLeft className="w-5 h-5" />
              THROUGHLINE
            </div>
          </Link>
          
          <Badge 
            variant="outline" 
            className={`font-mono text-xs ${isHealthy ? 'text-primary border-primary/30 bg-primary/5' : 'text-muted-foreground'}`}
          >
            <Radio className={`w-3 h-3 mr-1.5 ${isHealthy ? 'animate-pulse' : ''}`} />
            {isHealthy ? 'SYSTEM.ONLINE' : 'CONNECTING...'}
          </Badge>
        </div>

        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="icon" aria-label="Settings">
            <Link href="/settings">
              <Settings className="w-5 h-5" />
            </Link>
          </Button>
          <Button 
            onClick={() => setIngestOpen(true)}
            className="bg-primary hover:bg-primary/90 text-primary-foreground font-medium shadow-[0_0_20px_rgba(0,183,255,0.3)] border border-primary/50 transition-all duration-300"
          >
            <Plus className="w-4 h-4 mr-2" />
            Ingest Meeting
          </Button>
        </div>
      </div>

      <IngestModal open={ingestOpen} onOpenChange={setIngestOpen} />
    </header>
  );
}
