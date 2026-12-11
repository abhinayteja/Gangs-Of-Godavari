"use client";

import React, { useState } from "react";
import { FileSearch } from "lucide-react";
import { useDrishti } from "./AppContext";

export default function AuditTable() {
  const { auditLogs, refreshAudit } = useDrishti();
  const [filter, setFilter] = useState("");

  const handleFilter = (val: string) => {
    setFilter(val);
    refreshAudit(val);
  };

  return (
    <div className="ops-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <FileSearch className="w-4 h-4 text-sage" />
          <h3 className="font-serif text-xl text-ink">Immutable SQLite Audit Trail</h3>
        </div>
        <input
          type="text"
          value={filter}
          onChange={(e) => handleFilter(e.target.value)}
          placeholder="Filter action (e.g. GUARD, ENGINE, AUTH)..."
          className="bg-paper border border-sand rounded-[10px] px-3 py-1.5 text-xs text-ink placeholder:text-stone w-64"
        />
      </div>

      <div className="max-h-60 ops-scroll border border-sand rounded-[10px]">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-paper sticky top-0 text-stone uppercase text-[11px] border-b border-sand">
            <tr>
              <th className="px-3 py-2 font-semibold">Time</th>
              <th className="px-3 py-2 font-semibold">User / Role</th>
              <th className="px-3 py-2 font-semibold">Action</th>
              <th className="px-3 py-2 font-semibold">Target</th>
              <th className="px-3 py-2 font-semibold">Result</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sand bg-white">
            {auditLogs.slice(0, 40).map((log) => (
              <tr key={log.id} className="hover:bg-paper">
                <td className="px-3 py-2 tabular-nums text-stone whitespace-nowrap">
                  {new Date(log.timestamp).toLocaleTimeString()}
                </td>
                <td className="px-3 py-2 text-ink">
                  {log.user} <span className="text-stone">({log.role})</span>
                </td>
                <td className="px-3 py-2 font-semibold text-terracotta">{log.action}</td>
                <td className="px-3 py-2 text-ink">{log.target}</td>
                <td className="px-3 py-2">
                  <span
                    className={`px-2 py-0.5 rounded-full font-semibold text-[10px] ${
                      log.result.includes("REJECT") || log.result.includes("DENIED") || log.result.includes("ESCALAT")
                        ? "bg-alert text-white"
                        : "bg-sage text-white"
                    }`}
                  >
                    {log.result}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
