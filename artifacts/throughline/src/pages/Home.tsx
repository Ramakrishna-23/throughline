import { useState } from "react";
import { useGetBoard, useGetStats, useIngestMeeting, getGetBoardQueryKey, getGetStatsQueryKey, useHealthCheck } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { StatsOverview } from "@/components/dashboard/StatsOverview";
import { Board } from "@/components/board/Board";
import { Header } from "@/components/layout/Header";

export default function Home() {
  const { data: boardData, isLoading: isLoadingBoard } = useGetBoard({
    query: { queryKey: getGetBoardQueryKey() }
  });
  
  const { data: statsData, isLoading: isLoadingStats } = useGetStats({
    query: { queryKey: getGetStatsQueryKey() }
  });

  const { data: healthData } = useHealthCheck();
  
  const isHealthy = healthData?.status === "ok";

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background bg-grid-pattern relative overflow-hidden">
      {/* Subtle top glow */}
      <div className="absolute top-0 left-0 right-0 h-[500px] bg-primary/5 rounded-[100%] blur-[120px] pointer-events-none -translate-y-1/2" />
      
      <Header isHealthy={isHealthy} />
      
      <main className="flex-1 flex flex-col p-6 gap-6 relative z-10 max-w-[1600px] mx-auto w-full">
        {statsData && (
          <div className="animate-stagger-1">
            <StatsOverview stats={statsData} />
          </div>
        )}
        
        <div className="flex-1 min-h-0 animate-stagger-2">
          <Board 
            items={boardData?.workItems || []} 
            isLoading={isLoadingBoard} 
          />
        </div>
      </main>
    </div>
  );
}
