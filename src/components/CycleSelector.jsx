import React, { useState, useRef, useEffect } from "react";
import { useCycle } from "../context/CycleContext";
import { Calendar, ChevronDown, Check, Clock, RotateCcw, Sparkles } from "lucide-react";

export default function CycleSelector({
  variant = "toolbar", // "toolbar" | "sidebar" | "compact"
  theme,
  className = "",
  showAllOption = true,
  onChange
}) {
  const {
    visibleCycles,
    activeCycle,
    selectedCycleId,
    selectedCycle,
    setSelectedCycleId
  } = useCycle();

  const [currentTheme, setCurrentTheme] = useState(() => {
    if (theme) return theme;
    if (typeof document !== "undefined") {
      return document.documentElement.getAttribute("data-theme") ||
        (document.documentElement.classList.contains("dark") ? "dark" : "light");
    }
    return "dark";
  });

  useEffect(() => {
    if (theme) setCurrentTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const observer = new MutationObserver(() => {
      const isDocDark =
        document.documentElement.classList.contains("dark") ||
        document.documentElement.getAttribute("data-theme") === "dark";
      setCurrentTheme(isDocDark ? "dark" : "light");
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"]
    });
    return () => observer.disconnect();
  }, []);

  const isDark = currentTheme === "dark";
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelect = (id) => {
    setSelectedCycleId(id);
    if (onChange) onChange(id);
    setOpen(false);
  };

  const isAllSelected = selectedCycleId === "all";
  const isActiveSelected = selectedCycleId === "active" || selectedCycleId === activeCycle?.id;

  const currentLabel = isAllSelected
    ? "All Cycles"
    : selectedCycle?.name || activeCycle?.name || "Academic Cycle";

  // ── 1. SIDEBAR VARIANT ──
  if (variant === "sidebar") {
    return (
      <div className={`relative min-w-0 ${className}`} ref={dropdownRef}>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className={`flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border text-left transition-all max-w-full ${
            isDark
              ? "bg-[#161718] hover:bg-[#23252a] border-[#23252a] text-[#8a8f98] hover:text-[#d0d6e0]"
              : "bg-gray-100 hover:bg-gray-200 border-gray-200 text-gray-600 hover:text-gray-900"
          }`}
          title="Click to switch academic cycle"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
              isActiveSelected
                ? "bg-[#27a644] shadow-[0_0_6px_#27a644]"
                : isAllSelected
                ? "bg-[#818cf8]"
                : "bg-amber-400"
            }`}
          />
          <span className="text-[11px] font-berkeley-mono truncate font-[510]">
            {currentLabel} {isActiveSelected ? "Cycle" : ""}
          </span>
          <ChevronDown className="w-3 h-3 flex-shrink-0 opacity-60 ml-0.5" />
        </button>

        {open && (
          <div
            className={`absolute left-0 mt-1 w-56 rounded-[8px] border shadow-xl z-50 p-1.5 font-inter-variable text-[12px] animate-in fade-in zoom-in-95 duration-100 ${
              isDark
                ? "bg-[#0f1011] border-[#23252a] text-[#d0d6e0]"
                : "bg-white border-gray-200 text-gray-800 shadow-lg"
            }`}
          >
            <div className="px-2 py-1 text-[10px] font-berkeley-mono uppercase tracking-wider text-[#8a8f98] border-b border-[#23252a]/40 mb-1">
              Academic Cycles
            </div>

            {visibleCycles.map((c) => {
              const isSelected =
                (selectedCycleId === "active" && c.id === activeCycle?.id) ||
                selectedCycleId === c.id;
              const isCurrentActive = c.id === activeCycle?.id;

              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleSelect(isCurrentActive ? "active" : c.id)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[5px] text-left transition-colors ${
                    isSelected
                      ? isDark
                        ? "bg-[#161718] text-white font-[510]"
                        : "bg-gray-100 text-gray-900 font-[510]"
                      : isDark
                      ? "hover:bg-[#161718]/60 text-[#8a8f98] hover:text-white"
                      : "hover:bg-gray-50 text-gray-600 hover:text-gray-900"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-berkeley-mono text-[12px] font-[510]">
                        {c.name}
                      </span>
                      {isCurrentActive && (
                        <span className="text-[9px] font-berkeley-mono px-1 py-0.2 rounded-[3px] bg-[#27a644]/15 text-[#27a644] border border-[#27a644]/30">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    {c.startDate && c.endDate && (
                      <div className="text-[10px] font-berkeley-mono opacity-60">
                        {c.startDate} → {c.endDate}
                      </div>
                    )}
                  </div>
                  {isSelected && <Check className="w-3.5 h-3.5 text-[#e4f222] flex-shrink-0" />}
                </button>
              );
            })}

            {showAllOption && (
              <>
                <div className={`my-1 border-t ${isDark ? "border-[#23252a]" : "border-gray-200"}`} />
                <button
                  type="button"
                  onClick={() => handleSelect("all")}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[5px] text-left transition-colors ${
                    isAllSelected
                      ? isDark
                        ? "bg-[#161718] text-white font-[510]"
                        : "bg-gray-100 text-gray-900 font-[510]"
                      : isDark
                      ? "hover:bg-[#161718]/60 text-[#8a8f98] hover:text-white"
                      : "hover:bg-gray-50 text-gray-600 hover:text-gray-900"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-berkeley-mono text-[12px]">All Past & Current Cycles</div>
                    <div className="text-[10px] font-berkeley-mono opacity-60">Complete history</div>
                  </div>
                  {isAllSelected && <Check className="w-3.5 h-3.5 text-[#e4f222] flex-shrink-0" />}
                </button>
              </>
            )}
          </div>
        )}
      </div>
    );
  }

  // ── 2. TOOLBAR VARIANT (For Dashboard, Events, Attendance, Committee, Notices) ──
  return (
    <div className={`relative inline-block ${className}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={`h-9 px-3 rounded-[8px] border text-left inline-flex items-center gap-2 cursor-pointer transition-[background-color,border-color,color] duration-150 ${
          isDark
            ? "bg-[#232325] hover:bg-[#2a2a2d] border-[rgba(237,237,237,0.1)] hover:border-[rgba(237,237,237,0.2)] text-[#ededed]"
            : "bg-white hover:bg-[#f4f4f5] border-[rgba(23,23,23,0.12)] hover:border-[rgba(23,23,23,0.24)] text-[#171717] shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
        }`}
        title="Filter by academic cycle"
      >
        <Calendar
          className={`w-4 h-4 shrink-0 ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}
          strokeWidth={1.5}
        />
        <span className={`text-[13px] ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"}`}>
          Cycle
        </span>
        <span className="text-[13px] adss-mono font-medium">
          {currentLabel}
        </span>
        {isActiveSelected && (
          <span
            className={`text-[12px] adss-mono ${
              isDark ? "text-[#4cc38a]" : "text-[#16a34a]"
            }`}
          >
            Active
          </span>
        )}
        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
            isDark ? "text-[#85858b]" : "text-[#737373]"
          } ${open ? "rotate-180" : ""}`}
          strokeWidth={1.5}
        />
      </button>

      {open && (
        <div
          className={`cycle-selector-menu absolute right-0 mt-2 w-64 rounded-[12px] border z-50 p-1.5 text-[13px] ${
            isDark
              ? "bg-[#19191b] border-[rgba(237,237,237,0.12)] text-[#ededed] shadow-[0_8px_24px_rgba(0,0,0,0.4)]"
              : "bg-white border-[rgba(23,23,23,0.12)] text-[#171717] shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
          }`}
        >
          <div
            className={`px-2.5 py-2 text-[12px] border-b mb-1 flex items-center justify-between ${
              isDark
                ? "text-[#85858b] border-[rgba(237,237,237,0.08)]"
                : "text-[#737373] border-[rgba(23,23,23,0.08)]"
            }`}
          >
            <span>Academic cycle</span>
            <span className="adss-mono">{visibleCycles.length}</span>
          </div>

          <div className="space-y-0.5">
            {visibleCycles.map((c) => {
              const isSelected =
                (selectedCycleId === "active" && c.id === activeCycle?.id) ||
                selectedCycleId === c.id;
              const isCurrentActive = c.id === activeCycle?.id;

              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleSelect(isCurrentActive ? "active" : c.id)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[8px] text-left transition-colors duration-150 cursor-pointer ${
                    isSelected
                      ? isDark
                        ? "bg-[#232325] text-[#ededed] font-medium"
                        : "bg-[#f4f4f5] text-[#171717] font-medium"
                      : isDark
                      ? "hover:bg-[#232325]/60 text-[#a1a1a6] hover:text-[#ededed]"
                      : "hover:bg-[#f4f4f5]/70 text-[#525252] hover:text-[#171717]"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="adss-mono text-[13px]">{c.name}</span>
                      {isCurrentActive && (
                        <span
                          className={`text-[12px] adss-mono ${
                            isDark ? "text-[#4cc38a]" : "text-[#16a34a]"
                          }`}
                        >
                          Active
                        </span>
                      )}
                    </div>
                    {c.startDate && c.endDate && (
                      <div
                        className={`text-[12px] adss-mono mt-0.5 ${
                          isDark ? "text-[#85858b]" : "text-[#737373]"
                        }`}
                      >
                        {c.startDate} – {c.endDate}
                      </div>
                    )}
                  </div>
                  {isSelected && (
                    <Check
                      className={`w-4 h-4 shrink-0 ${
                        isDark ? "text-[#3b82f6]" : "text-[#2563eb]"
                      }`}
                      strokeWidth={1.5}
                    />
                  )}
                </button>
              );
            })}

            {showAllOption && (
              <>
                <div
                  className={`my-1 border-t ${
                    isDark
                      ? "border-[rgba(237,237,237,0.08)]"
                      : "border-[rgba(23,23,23,0.08)]"
                  }`}
                />
                <button
                  type="button"
                  onClick={() => handleSelect("all")}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[8px] text-left transition-colors duration-150 cursor-pointer ${
                    isAllSelected
                      ? isDark
                        ? "bg-[#232325] text-[#ededed] font-medium"
                        : "bg-[#f4f4f5] text-[#171717] font-medium"
                      : isDark
                      ? "hover:bg-[#232325]/60 text-[#a1a1a6] hover:text-[#ededed]"
                      : "hover:bg-[#f4f4f5]/70 text-[#525252] hover:text-[#171717]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[13px]">All academic cycles</div>
                    <div
                      className={`text-[12px] mt-0.5 ${
                        isDark ? "text-[#85858b]" : "text-[#737373]"
                      }`}
                    >
                      Past and current records
                    </div>
                  </div>
                  {isAllSelected && (
                    <Check
                      className={`w-4 h-4 shrink-0 ${
                        isDark ? "text-[#3b82f6]" : "text-[#2563eb]"
                      }`}
                      strokeWidth={1.5}
                    />
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
