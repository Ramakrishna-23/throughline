import { Stats } from "@workspace/api-client-react";
import { Card } from "@/components/ui/card";
import { Activity, Target, Zap, LayoutList, MessageSquare, ArrowUpRight, BarChart3, Clock } from "lucide-react";

interface StatsOverviewProps {
  stats: Stats;
}

export function StatsOverview({ stats }: StatsOverviewProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
      {/* Primary Metrics */}
      <Card className="p-5 flex flex-col justify-between bg-card/40 backdrop-blur-sm border-border/50 hover:bg-card/60 transition-colors">
        <div className="flex items-center justify-between text-muted-foreground mb-4">
          <span className="text-sm font-medium font-mono uppercase tracking-wider">Total Items</span>
          <Target className="w-4 h-4 text-primary" />
        </div>
        <div className="text-4xl font-serif font-bold text-foreground">
          {stats.total}
        </div>
      </Card>

      <Card className="p-5 flex flex-col justify-between bg-card/40 backdrop-blur-sm border-border/50 hover:bg-card/60 transition-colors">
        <div className="flex items-center justify-between text-muted-foreground mb-4">
          <span className="text-sm font-medium font-mono uppercase tracking-wider">Total Linked</span>
          <Zap className="w-4 h-4 text-accent" />
        </div>
        <div className="text-4xl font-serif font-bold text-foreground flex items-baseline gap-2">
          {stats.totalLinked}
          <span className="text-sm font-sans font-normal text-muted-foreground">across tools</span>
        </div>
      </Card>

      {/* Status Breakdown */}
      <Card className="p-5 bg-card/40 backdrop-blur-sm border-border/50 hover:bg-card/60 transition-colors md:col-span-2">
        <div className="flex items-center justify-between text-muted-foreground mb-4">
          <span className="text-sm font-medium font-mono uppercase tracking-wider">Status Distribution</span>
          <BarChart3 className="w-4 h-4 text-muted-foreground" />
        </div>
        
        <div className="grid grid-cols-4 gap-2">
          <div className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground font-medium uppercase">Todo</span>
            <span className="text-2xl font-serif font-bold text-[hsl(var(--status-todo))]">{stats.byStatus.todo}</span>
          </div>
          <div className="flex flex-col gap-1 border-l border-border/50 pl-4">
            <span className="text-xs text-muted-foreground font-medium uppercase">In Prog</span>
            <span className="text-2xl font-serif font-bold text-[hsl(var(--status-in-progress))]">{stats.byStatus.in_progress}</span>
          </div>
          <div className="flex flex-col gap-1 border-l border-border/50 pl-4">
            <span className="text-xs text-muted-foreground font-medium uppercase">Review</span>
            <span className="text-2xl font-serif font-bold text-[hsl(var(--status-in-review))]">{stats.byStatus.in_review}</span>
          </div>
          <div className="flex flex-col gap-1 border-l border-border/50 pl-4">
            <span className="text-xs text-muted-foreground font-medium uppercase">Done</span>
            <span className="text-2xl font-serif font-bold text-[hsl(var(--status-done))]">{stats.byStatus.done}</span>
          </div>
        </div>
      </Card>
      
      {/* Recent Activity Feed */}
      {stats.recentActivity && stats.recentActivity.length > 0 && (
        <Card className="md:col-span-4 p-5 bg-card/20 border-border/30 overflow-hidden">
          <div className="flex items-center gap-2 text-sm font-mono uppercase text-muted-foreground mb-4">
            <Activity className="w-4 h-4" />
            <span>Recent Operations</span>
          </div>
          
          <div className="flex items-center gap-6 overflow-x-auto pb-2 scrollbar-thin">
            {stats.recentActivity.slice(0, 5).map((activity, i) => (
              <div key={i} className="flex-shrink-0 flex flex-col gap-1 min-w-[200px] border-l-2 border-primary/20 pl-3">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock className="w-3 h-3" />
                  <span className="font-mono">{new Date(activity.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  <span className="px-1.5 py-0.5 rounded-sm bg-secondary/50 text-[10px] uppercase">{activity.source}</span>
                </div>
                <div className="text-sm font-medium text-foreground truncate max-w-[250px]" title={activity.title}>
                  {activity.title}
                </div>
                <div className="text-xs text-muted-foreground truncate">
                  {activity.kind.replace(/_/g, ' ')}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
