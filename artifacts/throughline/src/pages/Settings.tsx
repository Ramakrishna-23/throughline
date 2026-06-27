import { useGetIntegrations, useHealthCheck, type Integration } from "@workspace/api-client-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Header } from "@/components/layout/Header";
import { SiLinear, SiNotion, SiSlack } from "react-icons/si";
import {
  Sparkles,
  CheckCircle2,
  CircleDashed,
  ExternalLink,
  Plug,
  type LucideIcon,
} from "lucide-react";
import type { IconType } from "react-icons";

type IconLike = LucideIcon | IconType;

const ICONS: Record<string, { icon: IconLike; className: string }> = {
  anthropic: { icon: Sparkles, className: "text-[#D97757]" },
  linear: { icon: SiLinear, className: "text-[#5E6AD2]" },
  notion: { icon: SiNotion, className: "text-foreground" },
  slack: { icon: SiSlack, className: "text-[#E01E5A]" },
};

function IntegrationRow({ integration }: { integration: Integration }) {
  const meta = ICONS[integration.id] ?? { icon: Plug, className: "text-muted-foreground" };
  const Icon = meta.icon;

  return (
    <TableRow className="hover:bg-secondary/30">
      <TableCell>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary/40">
            <Icon className={`h-5 w-5 ${meta.className}`} />
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="font-medium">{integration.name}</span>
              {integration.required && (
                <Badge variant="outline" className="text-[10px] font-mono uppercase px-1.5 py-0">
                  Required
                </Badge>
              )}
            </div>
            <span className="text-xs text-muted-foreground font-mono uppercase tracking-wide">
              {integration.category}
            </span>
          </div>
        </div>
      </TableCell>

      <TableCell className="text-sm text-muted-foreground max-w-md">
        {integration.description}
      </TableCell>

      <TableCell>
        {integration.connected ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[hsl(var(--status-done))]">
            <CheckCircle2 className="h-4 w-4" />
            Connected
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
            <CircleDashed className="h-4 w-4" />
            Not connected
          </span>
        )}
      </TableCell>

      <TableCell className="text-right">
        {integration.connected ? (
          <Button asChild variant="outline" size="sm">
            <a href={integration.url} target="_blank" rel="noreferrer">
              Open
              <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
            </a>
          </Button>
        ) : (
          <Button asChild size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground">
            <a href={integration.url} target="_blank" rel="noreferrer">
              <Plug className="mr-1.5 h-3.5 w-3.5" />
              Connect
            </a>
          </Button>
        )}
      </TableCell>
    </TableRow>
  );
}

export default function Settings() {
  const { data: health } = useHealthCheck();
  const { data, isLoading, isError } = useGetIntegrations();
  const integrations = data?.integrations ?? [];
  const connectedCount = integrations.filter((i) => i.connected).length;

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background bg-grid-pattern relative overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-[500px] bg-primary/5 rounded-[100%] blur-[120px] pointer-events-none -translate-y-1/2" />

      <Header isHealthy={health?.status === "ok"} />

      <main className="flex-1 flex flex-col p-6 gap-6 relative z-10 max-w-[1100px] mx-auto w-full">
        <div className="animate-stagger-1 flex flex-col gap-1">
          <div className="flex items-center gap-2 text-muted-foreground text-sm font-mono uppercase tracking-wider">
            <Plug className="h-4 w-4" />
            Integrations
          </div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">Settings</h1>
          <p className="text-sm text-muted-foreground">
            {integrations.length > 0
              ? `${connectedCount} of ${integrations.length} integrations connected.`
              : "Manage the services Throughline connects to."}
          </p>
        </div>

        <Card className="animate-stagger-2 overflow-hidden">
          {isLoading ? (
            <div className="p-10 text-center text-sm text-muted-foreground font-mono">
              Loading integrations…
            </div>
          ) : isError ? (
            <div className="p-10 text-center text-sm text-destructive font-mono">
              Failed to load integration status.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="font-mono text-xs uppercase tracking-wider">Integration</TableHead>
                  <TableHead className="font-mono text-xs uppercase tracking-wider">Description</TableHead>
                  <TableHead className="font-mono text-xs uppercase tracking-wider">Status</TableHead>
                  <TableHead className="text-right font-mono text-xs uppercase tracking-wider">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {integrations.map((integration) => (
                  <IntegrationRow key={integration.id} integration={integration} />
                ))}
              </TableBody>
            </Table>
          )}
        </Card>

        <p className="text-xs text-muted-foreground/70 max-w-2xl">
          Connections are managed through Replit. Once a service is linked, its status here turns green
          and Throughline will automatically fan out new action items to it.
        </p>
      </main>
    </div>
  );
}
