import { useState, useRef, useEffect } from "react";
import { Calendar, ChevronDown, Search, ChevronLeft, ChevronRight } from "lucide-react";

export default function EventSelect({
  events = [],
  value = "",
  onChange,
  placeholder = "Select event",
  className = "",
  style = {},
  theme
}) {
  const [currentTheme, setCurrentTheme] = useState(() => {
    if (theme) return theme;
    if (typeof document !== "undefined") {
      return document.documentElement.classList.contains("dark") || 
             document.documentElement.getAttribute("data-theme") === "dark" 
             ? "dark" : "light";
    }
    return "dark";
  });

  useEffect(() => {
    if (theme) setCurrentTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const observer = new MutationObserver(() => {
      const isDocDark = document.documentElement.classList.contains("dark") || 
                        document.documentElement.getAttribute("data-theme") === "dark";
      setCurrentTheme(isDocDark ? "dark" : "light");
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
    return () => observer.disconnect();
  }, []);

  const isDark = currentTheme === "dark";

  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const dropdownRef = useRef(null);

  const PAGE_SIZE = 6;
  const selectedEvent = events.find(e => e.event_id === value);

  // Close when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredEvents = events.filter(e => {
    if (!search.trim()) return true;
    const q = search.toLowerCase().trim();
    const name = (e.name || "").toLowerCase();
    const date = (e.date || "").toLowerCase();
    const id = (e.event_id || "").toLowerCase();
    return name.includes(q) || date.includes(q) || id.includes(q);
  });

  const totalItems = filteredEvents.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages - 1);
  const startIndex = currentPage * PAGE_SIZE;
  const paginatedEvents = filteredEvents.slice(startIndex, startIndex + PAGE_SIZE);

  const handleSelect = (eventId) => {
    onChange(eventId);
    setIsOpen(false);
    setSearch("");
    setPage(0);
  };

  const handleSearchChange = (val) => {
    setSearch(val);
    setPage(0);
  };

  return (
    <div
      ref={dropdownRef}
      className={`relative w-full select-none ${className}`}
      style={{ zIndex: isOpen ? 100 : 1, ...style }}
    >
      {/* Selected Box / Control */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full h-9 flex items-center justify-between gap-2 px-3 border text-left rounded-[8px] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-2 ${
          isDark
            ? `bg-[#19191b] hover:bg-[#232325] focus-visible:outline-[#5b8def] ${
                isOpen
                  ? "border-[#ededed]/[0.20]"
                  : "border-[#ededed]/[0.08] hover:border-[#ededed]/[0.14]"
              }`
            : `bg-[#ffffff] hover:bg-[#f4f4f5] focus-visible:outline-[#2557c7] shadow-[0_1px_2px_rgba(0,0,0,0.05)] ${
                isOpen
                  ? "border-[#171717]/[0.24]"
                  : "border-[#171717]/[0.08] hover:border-[#171717]/[0.16]"
              }`
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <Calendar
            className={`w-4 h-4 flex-shrink-0 ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}
            strokeWidth={1.5}
          />
          {selectedEvent ? (
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className={`text-[13px] font-medium truncate ${
                isDark ? "text-[#ededed]" : "text-[#171717]"
              }`}>
                {selectedEvent.name}
              </span>
              {selectedEvent.date && (
                <span className={`hidden sm:inline font-mono tabular-nums text-[12px] flex-shrink-0 ${
                  isDark ? "text-[#85858b]" : "text-[#737373]"
                }`}>
                  {selectedEvent.date}
                </span>
              )}
            </div>
          ) : (
            <span className={`text-[13px] truncate ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}>{placeholder}</span>
          )}
        </div>
        <ChevronDown
          className={`w-4 h-4 transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] flex-shrink-0 ${
            isOpen ? "rotate-180" : ""
          } ${isDark ? (isOpen ? "text-[#ededed]" : "text-[#85858b]") : (isOpen ? "text-[#171717]" : "text-[#737373]")}`}
          strokeWidth={1.5}
        />
      </button>

      {/* Dropdown Panel */}
      {isOpen && (
        <div className={`absolute top-full left-0 right-0 mt-1 z-50 border rounded-[12px] overflow-hidden flex flex-col ${
          isDark
            ? "bg-[#19191b] border-[#ededed]/[0.10]"
            : "bg-[#ffffff] border-[#171717]/[0.10] shadow-[0_8px_24px_rgba(0,0,0,0.06)]"
        }`}>
          {/* Search Box */}
          <div className={`p-2 border-b ${isDark ? "border-[#ededed]/[0.08]" : "border-[#171717]/[0.08]"}`}>
            <div className="relative">
              <Search
                className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}
                strokeWidth={1.5}
              />
              <input
                type="text"
                placeholder="Search events"
                value={search}
                onChange={e => handleSearchChange(e.target.value)}
                autoFocus
                onClick={e => e.stopPropagation()}
                className={`att-search-input w-full h-9 pl-9 pr-3 border rounded-[8px] text-[13px] outline-none transition-colors duration-150 ${
                  isDark
                    ? "bg-[#232325] border-[#ededed]/[0.08] focus:border-[#5b8def] text-[#ededed] placeholder-[#85858b]"
                    : "bg-[#f4f4f5] border-[#171717]/[0.08] focus:border-[#2557c7] text-[#171717] placeholder-[#737373]"
                }`}
              />
            </div>
          </div>

          {/* Events List */}
          <div className="p-1 max-h-64 overflow-y-auto space-y-0.5">
            {paginatedEvents.length === 0 ? (
              <div className={`py-6 px-4 text-center text-[13px] ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}>
                {events.length === 0 ? "No events in this cycle" : "No matching events"}
              </div>
            ) : (
              paginatedEvents.map(e => {
                const isSelected = e.event_id === value;
                return (
                  <button
                    key={e.event_id}
                    type="button"
                    onClick={() => handleSelect(e.event_id)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 text-left rounded-[8px] transition-colors duration-150 ${
                      isSelected
                        ? (isDark
                            ? "bg-[#232325] text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                            : "bg-[#f4f4f5] text-[#171717]")
                        : (isDark
                            ? "hover:bg-[#232325]/70 text-[#a1a1a6] hover:text-[#ededed]"
                            : "hover:bg-[#f4f4f5]/70 text-[#525252] hover:text-[#171717]")
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className={`text-[13px] font-medium truncate ${isSelected ? (isDark ? "text-[#ededed]" : "text-[#171717]") : ""}`}>
                        {e.name}
                      </div>
                      <div className={`text-[12px] font-mono tabular-nums truncate ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}>
                        {e.event_id}
                      </div>
                    </div>
                    {e.date && (
                      <span className={`font-mono tabular-nums text-[12px] flex-shrink-0 ${
                        isSelected
                          ? (isDark ? "text-[#5b8def]" : "text-[#2557c7]")
                          : (isDark ? "text-[#85858b]" : "text-[#737373]")
                      }`}>
                        {e.date}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Footer with pagination */}
          <div className={`px-3 py-2 text-[12px] font-mono tabular-nums border-t flex items-center justify-between gap-2 ${
            isDark ? "text-[#85858b] border-[#ededed]/[0.08]" : "text-[#737373] border-[#171717]/[0.08]"
          }`}>
            <span>
              {totalItems > 0 ? startIndex + 1 : 0}–{Math.min(startIndex + PAGE_SIZE, totalItems)} of {totalItems}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={currentPage <= 0}
                onClick={(e) => {
                  e.stopPropagation();
                  setPage(p => Math.max(0, p - 1));
                }}
                className={`w-7 h-7 flex items-center justify-center rounded-[6px] disabled:opacity-30 transition-colors duration-150 ${
                  isDark ? "hover:bg-[#232325] text-[#a1a1a6]" : "hover:bg-[#f4f4f5] text-[#525252]"
                }`}
                title="Previous page"
              >
                <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
              </button>
              <span className={`px-1 text-[12px] font-medium ${isDark ? "text-[#ededed]" : "text-[#171717]"}`}>
                {currentPage + 1}/{totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages - 1}
                onClick={(e) => {
                  e.stopPropagation();
                  setPage(p => Math.min(totalPages - 1, p + 1));
                }}
                className={`w-7 h-7 flex items-center justify-center rounded-[6px] disabled:opacity-30 transition-colors duration-150 ${
                  isDark ? "hover:bg-[#232325] text-[#a1a1a6]" : "hover:bg-[#f4f4f5] text-[#525252]"
                }`}
                title="Next page"
              >
                <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
