"use client";

import React from "react";
import AlertList from "@/components/AlertList";
import ApprovalPanel from "@/components/ApprovalPanel";
import AuditTable from "@/components/AuditTable";
import DepartmentCards from "@/components/DepartmentCards";
import EnvironmentStrip from "@/components/EnvironmentStrip";
import LoopStepper from "@/components/LoopStepper";
import MapView from "@/components/MapView";
import OrderCards from "@/components/OrderCards";
import PreflightChecklist from "@/components/PreflightChecklist";
import ScenarioControls from "@/components/ScenarioControls";

export default function CentralCommandPage() {
  return (
    <div className="max-w-[1600px] mx-auto px-3 sm:px-5 py-4 space-y-4">
      <ScenarioControls />
      <EnvironmentStrip />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left/Center Command Twin + Closed Loop */}
        <div className="xl:col-span-7 space-y-4 min-w-0">
          <MapView />
          <LoopStepper />
          <OrderCards />
        </div>

        {/* Right Decision & Verification Stack */}
        <div className="xl:col-span-5 space-y-4 min-w-0">
          <ApprovalPanel />
          <PreflightChecklist />
          <AlertList />
        </div>
      </div>

      <DepartmentCards />
      <AuditTable />
    </div>
  );
}
