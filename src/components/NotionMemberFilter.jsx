import { useState, useRef, useEffect, useMemo } from "react";
import {
  ListFilter,
  Plus,
  X,
  Check,
  ChevronDown,
  RotateCcw,
  Layers,
  Shield,
  Briefcase,
  UserCheck,
  Search,
  Sparkles,
} from "lucide-react";
import {
  OFFICIAL_FUNCTIONAL_TEAMS,
  EXECUTIVE_FUNCTION_MANAGERS,
  EXECUTIVE_FUNCTION_VICE_PRESIDENTS,
  normalizeFunctionName,
} from "./PlacementQuestionnaire";

export const EMPTY_MEMBER_FILTERS = {
  combinator: "and", // "and" | "or"
  rules: [],
};

// All known manager/specialist titles (lowercased for reliable matching)
const KNOWN_MANAGER_TITLES_LOWER = new Set(
  Object.values(EXECUTIVE_FUNCTION_MANAGERS)
    .flat()
    .map((t) => t.toLowerCase())
);

const ALL_STANDARD_ROLES = [
  "President",
  "Secretary",
  "Treasurer",
  "Editor",
  "Assistant Secretary",
  "Assistant Treasurer",
  "Committee Member",
  ...Object.values(EXECUTIVE_FUNCTION_VICE_PRESIDENTS),
  ...Object.values(EXECUTIVE_FUNCTION_MANAGERS).flat(),
  "Member",
];

export const LEVEL_FILTER_OPTIONS = [
  { value: "1", label: "Level 1", color: "#60a5fa" },
  { value: "2", label: "Level 2", color: "#818cf8" },
  { value: "3", label: "Level 3", color: "#a78bfa" },
  { value: "4", label: "Level 4", color: "#c084fc" },
  { value: "alumni", label: "Alumni (L5+)", color: "#94a3b8" },
];

export const POSITION_TIER_OPTIONS = [
  {
    value: "executive_all",
    label: "All Executive Board",
    hint: "Officers, VPs & Managers",
    color: "#e4f222",
    lightColor: "#ca8a04",
  },
  {
    value: "top_board",
    label: "Executive (Top Board)",
    hint: "President, Secretary, Treasurer, Editor",
    color: "#f59e0b",
    lightColor: "#d97706",
  },
  {
    value: "vp",
    label: "Vice President (VP)",
    hint: "Function Vice Presidents",
    color: "#818cf8",
    lightColor: "#4f46e5",
  },
  {
    value: "manager",
    label: "Manager",
    hint: "Function Managers & Specialists",
    color: "#38bdf8",
    lightColor: "#0284c7",
  },
  {
    value: "member",
    label: "General Member",
    hint: "Standard society members",
    color: "#94a3b8",
    lightColor: "#64748b",
  },
];

const FUNCTION_COLORS = {
  "Research and Analysis": "#60a5fa",
  "Public Relations": "#38bdf8",
  "Personal Development": "#a78bfa",
  "Operations and Academic Management": "#34d399",
  Marketing: "#f472b6",
  Finance: "#10b981",
  __unassigned__: "#64748b",
};

export const FILTER_PROPERTIES = [
  {
    id: "level",
    label: "Level",
    description: "Level 1–4, Alumni",
    icon: Layers,
  },
  {
    id: "tier",
    label: "Position Tier",
    description: "Executive, VP, Manager, Member",
    icon: Shield,
  },
  {
    id: "function",
    label: "Function",
    description: "Department / functional team",
    icon: Briefcase,
  },
  {
    id: "position",
    label: "Specific Role",
    description: "Exact title (President, Brand Manager...)",
    icon: UserCheck,
  },
];

const QUICK_PRESETS = [
  { label: "Executive Board", property: "tier", values: ["executive_all"] },
  { label: "Top Board", property: "tier", values: ["top_board"] },
  { label: "Vice Presidents", property: "tier", values: ["vp"] },
  { label: "Managers", property: "tier", values: ["manager"] },
  { label: "Level 1", property: "level", values: ["1"] },
  { label: "Level 2", property: "level", values: ["2"] },
  { label: "Level 3", property: "level", values: ["3"] },
  { label: "Level 4", property: "level", values: ["4"] },
];

export function normalizeMemberFunction(fn) {
  if (!fn || typeof fn !== "string") return "";
  const trimmed = fn.trim();
  if (!trimmed) return "";

  const lower = trimmed.toLowerCase().replace(/\s+/g, " ");
  if (
    lower === "operation & academic management" ||
    lower === "operations & academic management" ||
    lower === "operations & academics management" ||
    lower === "operation & academics management" ||
    lower === "operations and academic management" ||
    lower === "operation and academic management" ||
    lower === "operations and academics management"
  ) {
    return "Operations and Academic Management";
  }
  if (lower === "research & analysis" || lower === "research and analysis") {
    return "Research and Analysis";
  }

  return normalizeFunctionName(trimmed);
}

export function getMemberPositionText(member) {
  return (
    member?.st_position ||
    member?.skills_assessment?.executiveManager ||
    ""
  ).trim();
}

export function classifyMemberPositionTiers(member) {
  const pos = getMemberPositionText(member);
  const lower = pos.toLowerCase();

  const isGeneralMember =
    !pos ||
    lower === "member" ||
    lower === "general member" ||
    lower === "pending review";

  if (isGeneralMember) {
    return ["member"];
  }

  const tiers = ["executive_all"];

  const isVP =
    lower.includes("vice president") ||
    /(?:^|[\s—–-])vp(?=$|[\s—–-])/.test(lower);

  const isManager =
    lower.includes("manager") ||
    lower.includes("specialist") ||
    lower.includes("analyst") ||
    KNOWN_MANAGER_TITLES_LOWER.has(lower);

  if (isVP) {
    tiers.push("vp");
  } else if (isManager) {
    tiers.push("manager");
  } else {
    tiers.push("top_board");
  }

  return tiers;
}

export function getActiveRules(filterState) {
  return (filterState?.rules || []).filter(
    (r) => Array.isArray(r.values) && r.values.length > 0
  );
}

export function hasActiveMemberFilters(filterState) {
  return getActiveRules(filterState).length > 0;
}

export function countActiveMemberFilters(filterState) {
  return getActiveRules(filterState).length;
}

function evaluateSingleRule(member, rule) {
  const selected = rule.values || [];
  if (selected.length === 0) return true;

  let matched = false;

  if (rule.property === "level") {
    const lvl = Number(member.level);
    matched = selected.some((val) => {
      if (val === "alumni") return lvl > 4;
      return lvl === Number(val);
    });
  } else if (rule.property === "tier") {
    const memberTiers = classifyMemberPositionTiers(member);
    matched = selected.some((val) => memberTiers.includes(val));
  } else if (rule.property === "function") {
    const normalizedFn = normalizeMemberFunction(member.member_function);
    matched = selected.some((val) => {
      if (val === "__unassigned__") return !normalizedFn;
      return normalizedFn.toLowerCase() === val.toLowerCase();
    });
  } else if (rule.property === "position") {
    const pos = getMemberPositionText(member).toLowerCase();
    matched = selected.some((val) => {
      if (val === "__unassigned__") return !pos;
      return pos === val.toLowerCase();
    });
  }

  return rule.operator === "is_not" ? !matched : matched;
}

export function applyMemberFilters(membersList, filterState) {
  const activeRules = getActiveRules(filterState);
  if (activeRules.length === 0) return membersList;

  const isOr = filterState?.combinator === "or";
  return membersList.filter((member) =>
    isOr
      ? activeRules.some((rule) => evaluateSingleRule(member, rule))
      : activeRules.every((rule) => evaluateSingleRule(member, rule))
  );
}

function getOptionLabel(property, value) {
  if (property === "level") {
    return LEVEL_FILTER_OPTIONS.find((o) => o.value === value)?.label || `Level ${value}`;
  }
  if (property === "tier") {
    return POSITION_TIER_OPTIONS.find((o) => o.value === value)?.label || value;
  }
  if (property === "function") {
    return value === "__unassigned__" ? "Unassigned" : value;
  }
  if (property === "position") {
    return value === "__unassigned__" ? "No Position" : value;
  }
  return value;
}

function getPropertyMeta(propertyId) {
  return FILTER_PROPERTIES.find((p) => p.id === propertyId) || FILTER_PROPERTIES[0];
}

function createRuleId() {
  return `rule_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function NotionFilterControl({
  filterState,
  onChange,
  availableFunctions = [],
  availablePositions = [],
  isDark = true,
  open,
  onOpenChange,
  focusedRuleId,
  onClearFocusedRule,
}) {
  const containerRef = useRef(null);
  const [internalOpen, setInternalOpen] = useState(false);
  const [showPropertyPicker, setShowPropertyPicker] = useState(false);
  const [openValuePickerRuleId, setOpenValuePickerRuleId] = useState(null);
  const [roleSearch, setRoleSearch] = useState("");

  const isOpen = open !== undefined ? open : internalOpen;
  const setIsOpen = (next) => {
    if (onOpenChange) onOpenChange(next);
    else setInternalOpen(next);
  };

  useEffect(() => {
    if (isOpen && focusedRuleId) {
      if (focusedRuleId === "__add__") {
        setShowPropertyPicker(true);
        setOpenValuePickerRuleId(null);
      } else {
        setOpenValuePickerRuleId(focusedRuleId);
        setShowPropertyPicker(false);
      }
      onClearFocusedRule?.();
    }
  }, [isOpen, focusedRuleId, onClearFocusedRule]);

  useEffect(() => {
    if (!isOpen) {
      setShowPropertyPicker(false);
      setOpenValuePickerRuleId(null);
      setRoleSearch("");
      return;
    }
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const functionOptions = useMemo(() => {
    const set = new Set(OFFICIAL_FUNCTIONAL_TEAMS);
    availableFunctions.forEach((fn) => {
      const norm = normalizeMemberFunction(fn);
      if (norm) set.add(norm);
    });
    return [
      ...Array.from(set).map((fn) => ({
        value: fn,
        label: fn,
        color: FUNCTION_COLORS[fn] || "#60a5fa",
      })),
      { value: "__unassigned__", label: "Unassigned", color: "#64748b" },
    ];
  }, [availableFunctions]);

  const positionOptions = useMemo(() => {
    const seen = new Map();
    [...availablePositions, ...ALL_STANDARD_ROLES].forEach((pos) => {
      const clean = (pos || "").trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) seen.set(key, clean);
    });
    const list = Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
    return [
      ...list.map((pos) => ({ value: pos, label: pos })),
      { value: "__unassigned__", label: "No Position" },
    ];
  }, [availablePositions]);

  const getOptionsForProperty = (property) => {
    if (property === "level") return LEVEL_FILTER_OPTIONS;
    if (property === "tier") return POSITION_TIER_OPTIONS;
    if (property === "function") return functionOptions;
    if (property === "position") return positionOptions;
    return [];
  };

  const rules = filterState.rules || [];
  const activeCount = countActiveMemberFilters(filterState);

  const addRule = (property, initialValues = []) => {
    const existing = rules.find((r) => r.property === property && initialValues.length > 0);
    if (existing && initialValues.length > 0) {
      const merged = Array.from(new Set([...existing.values, ...initialValues]));
      onChange({
        ...filterState,
        rules: rules.map((r) =>
          r.id === existing.id ? { ...r, operator: "is", values: merged } : r
        ),
      });
      setShowPropertyPicker(false);
      return;
    }

    const newRule = {
      id: createRuleId(),
      property,
      operator: "is",
      values: initialValues,
    };
    onChange({
      ...filterState,
      rules: [...rules, newRule],
    });
    setShowPropertyPicker(false);
    if (initialValues.length === 0) {
      setOpenValuePickerRuleId(newRule.id);
    }
  };

  const updateRule = (ruleId, patch) => {
    onChange({
      ...filterState,
      rules: rules.map((r) => (r.id === ruleId ? { ...r, ...patch } : r)),
    });
  };

  const removeRule = (ruleId) => {
    onChange({
      ...filterState,
      rules: rules.filter((r) => r.id !== ruleId),
    });
    if (openValuePickerRuleId === ruleId) setOpenValuePickerRuleId(null);
  };

  const toggleRuleValue = (rule, value) => {
    const exists = rule.values.includes(value);
    const nextValues = exists
      ? rule.values.filter((v) => v !== value)
      : [...rule.values, value];
    updateRule(rule.id, { values: nextValues });
  };

  const resetAll = () => {
    onChange(EMPTY_MEMBER_FILTERS);
    setOpenValuePickerRuleId(null);
    setShowPropertyPicker(false);
  };

  const isPresetActive = (preset) =>
    rules.some(
      (r) =>
        r.property === preset.property &&
        r.operator === "is" &&
        preset.values.every((v) => r.values.includes(v))
    );

  const togglePreset = (preset) => {
    const existing = rules.find(
      (r) => r.property === preset.property && r.operator === "is"
    );
    if (existing) {
      const allSelected = preset.values.every((v) => existing.values.includes(v));
      if (allSelected) {
        const remaining = existing.values.filter((v) => !preset.values.includes(v));
        if (remaining.length === 0) {
          removeRule(existing.id);
        } else {
          updateRule(existing.id, { values: remaining });
        }
      } else {
        updateRule(existing.id, {
          values: Array.from(new Set([...existing.values, ...preset.values])),
        });
      }
    } else {
      addRule(preset.property, preset.values);
    }
  };

  return (
    <div ref={containerRef} className="relative flex-shrink-0">
      {/* Filter Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`h-[30px] px-2.5 rounded-[6px] border font-berkeley-mono text-[11px] font-[510] transition-all flex items-center gap-1.5 whitespace-nowrap ${
          activeCount > 0
            ? isDark
              ? "bg-[#2563eb]/15 border-[#3b82f6]/50 text-[#93c5fd] hover:bg-[#2563eb]/25"
              : "bg-indigo-50 border-indigo-300 text-indigo-700 hover:bg-indigo-100 shadow-sm"
            : isOpen
            ? isDark
              ? "bg-[#23252a] border-[#383b3f] text-white"
              : "bg-gray-100 border-gray-300 text-gray-900 shadow-sm"
            : isDark
            ? "bg-[#161718] hover:bg-[#23252a] border-[#23252a] text-[#8a8f98] hover:text-white"
            : "bg-white hover:bg-gray-50 border-gray-200 text-gray-700 hover:text-gray-900 shadow-sm"
        }`}
        title="Filter members (Notion-style structured filters)"
      >
        <ListFilter className="w-3.5 h-3.5" />
        <span>Filter</span>
        {activeCount > 0 && (
          <span
            className={`px-1.5 py-0.2 rounded-[4px] text-[10px] leading-tight font-[600] ${
              isDark
                ? "bg-[#3b82f6] text-white"
                : "bg-indigo-600 text-white"
            }`}
          >
            {activeCount}
          </span>
        )}
      </button>

      {/* Notion-style Popover */}
      {isOpen && (
        <div
          className={`absolute left-0 sm:left-auto sm:right-0 mt-2 w-[340px] sm:w-[460px] max-w-[calc(100vw-2rem)] rounded-[10px] border z-50 overflow-visible animate-in fade-in zoom-in-95 duration-100 ${
            isDark
              ? "bg-[#0f1011] border-[#23252a] shadow-[0_20px_50px_rgba(0,0,0,0.75)]"
              : "bg-white border-gray-200 shadow-[0_20px_50px_rgba(0,0,0,0.12)]"
          }`}
        >
          {/* Popover Header */}
          <div
            className={`px-3.5 py-2.5 border-b flex items-center justify-between gap-2 ${
              isDark ? "border-[#1f2126]" : "border-gray-100"
            }`}
          >
            <div className="flex items-center gap-2">
              <ListFilter
                className={`w-3.5 h-3.5 ${
                  isDark ? "text-[#60a5fa]" : "text-indigo-600"
                }`}
              />
              <span
                className={`text-[12px] font-[550] ${
                  isDark ? "text-white" : "text-gray-900"
                }`}
              >
                Filter Directory
              </span>
              {activeCount > 0 && (
                <span
                  className={`font-berkeley-mono text-[10px] px-1.5 py-0.5 rounded-[4px] ${
                    isDark
                      ? "bg-[#161718] text-[#8a8f98] border border-[#23252a]"
                      : "bg-gray-100 text-gray-600 border border-gray-200"
                  }`}
                >
                  {activeCount} active
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {rules.length > 0 && (
                <button
                  type="button"
                  onClick={resetAll}
                  className={`px-2 py-1 rounded-[5px] text-[11px] font-berkeley-mono flex items-center gap-1 transition-colors ${
                    isDark
                      ? "text-[#8a8f98] hover:text-white hover:bg-[#161718]"
                      : "text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                  }`}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className={`p-1 rounded-[5px] transition-colors ${
                  isDark
                    ? "text-[#62666d] hover:text-white hover:bg-[#161718]"
                    : "text-gray-400 hover:text-gray-700 hover:bg-gray-100"
                }`}
                aria-label="Close filters"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Popover Body */}
          <div className="p-3 space-y-3 max-h-[70vh] overflow-y-auto">
            {/* Quick Filters Strip (Notion Quick-Pick) */}
            <div>
              <div className="flex items-center gap-1.5 mb-1.5">
                <Sparkles
                  className={`w-3 h-3 ${
                    isDark ? "text-[#60a5fa]" : "text-indigo-500"
                  }`}
                />
                <span
                  className={`font-berkeley-mono text-[10px] uppercase tracking-wider ${
                    isDark ? "text-[#62666d]" : "text-gray-400"
                  }`}
                >
                  Quick Filters
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PRESETS.map((preset) => {
                  const active = isPresetActive(preset);
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => togglePreset(preset)}
                      className={`px-2 py-1 rounded-[5px] text-[11px] font-berkeley-mono border transition-all flex items-center gap-1 ${
                        active
                          ? isDark
                            ? "bg-[#2563eb]/20 border-[#3b82f6]/60 text-[#93c5fd]"
                            : "bg-indigo-50 border-indigo-300 text-indigo-700 font-[550]"
                          : isDark
                          ? "bg-[#161718] border-[#23252a] text-[#8a8f98] hover:text-white hover:border-[#383b3f]"
                          : "bg-gray-50 border-gray-200 text-gray-600 hover:text-gray-900 hover:border-gray-300"
                      }`}
                    >
                      {active && <Check className="w-2.5 h-2.5" />}
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Structured Filter Rules (Notion Rule Builder) */}
            {rules.length > 0 && (
              <div
                className={`pt-2.5 border-t space-y-2 ${
                  isDark ? "border-[#1f2126]" : "border-gray-100"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`font-berkeley-mono text-[10px] uppercase tracking-wider ${
                      isDark ? "text-[#62666d]" : "text-gray-400"
                    }`}
                  >
                    Filter Rules
                  </span>
                  {rules.length > 1 && (
                    <div
                      className={`inline-flex items-center rounded-[5px] border p-0.5 font-berkeley-mono text-[10px] ${
                        isDark
                          ? "bg-[#161718] border-[#23252a]"
                          : "bg-gray-100 border-gray-200"
                      }`}
                    >
                      {["and", "or"].map((comb) => (
                        <button
                          key={comb}
                          type="button"
                          onClick={() => onChange({ ...filterState, combinator: comb })}
                          className={`px-1.5 py-0.5 rounded-[3px] uppercase transition-colors ${
                            filterState.combinator === comb
                              ? isDark
                                ? "bg-[#2563eb] text-white"
                                : "bg-white text-indigo-700 shadow-xs font-[600]"
                              : isDark
                              ? "text-[#8a8f98] hover:text-white"
                              : "text-gray-500 hover:text-gray-800"
                          }`}
                        >
                          {comb}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  {rules.map((rule, idx) => {
                    const propMeta = getPropertyMeta(rule.property);
                    const PropIcon = propMeta.icon;
                    const options = getOptionsForProperty(rule.property);
                    const isValueOpen = openValuePickerRuleId === rule.id;
                    const filteredOptions =
                      rule.property === "position" && roleSearch.trim()
                        ? options.filter((o) =>
                            o.label.toLowerCase().includes(roleSearch.trim().toLowerCase())
                          )
                        : options;

                    return (
                      <div
                        key={rule.id}
                        className={`rounded-[8px] border p-2 transition-colors ${
                          isDark
                            ? "bg-[#161718]/80 border-[#23252a]"
                            : "bg-gray-50/80 border-gray-200"
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          {/* Where / And / Or prefix */}
                          <span
                            className={`w-11 text-[10.5px] font-berkeley-mono uppercase text-right pr-1 flex-shrink-0 ${
                              isDark ? "text-[#62666d]" : "text-gray-400"
                            }`}
                          >
                            {idx === 0 ? "Where" : filterState.combinator}
                          </span>

                          {/* Property Select */}
                          <div className="relative">
                            <select
                              value={rule.property}
                              onChange={(e) => {
                                updateRule(rule.id, {
                                  property: e.target.value,
                                  values: [],
                                });
                                setOpenValuePickerRuleId(rule.id);
                                setRoleSearch("");
                              }}
                              className={`h-7 pl-2 pr-6 rounded-[5px] border text-[11.5px] font-[500] appearance-none cursor-pointer focus:outline-none ${
                                isDark
                                  ? "bg-[#0f1011] border-[#2a2d34] text-white hover:border-[#3b82f6]/50"
                                  : "bg-white border-gray-200 text-gray-800 hover:border-indigo-300"
                              }`}
                            >
                              {FILTER_PROPERTIES.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.label}
                                </option>
                              ))}
                            </select>
                            <ChevronDown
                              className={`w-3 h-3 pointer-events-none absolute right-1.5 top-2 ${
                                isDark ? "text-[#62666d]" : "text-gray-400"
                              }`}
                            />
                          </div>

                          {/* Operator Select */}
                          <div className="relative">
                            <select
                              value={rule.operator}
                              onChange={(e) =>
                                updateRule(rule.id, { operator: e.target.value })
                              }
                              className={`h-7 pl-2 pr-5 rounded-[5px] border text-[11px] font-berkeley-mono appearance-none cursor-pointer focus:outline-none ${
                                isDark
                                  ? "bg-[#0f1011] border-[#2a2d34] text-[#8a8f98] hover:text-white"
                                  : "bg-white border-gray-200 text-gray-600 hover:text-gray-900"
                              }`}
                            >
                              <option value="is">is</option>
                              <option value="is_not">is not</option>
                            </select>
                            <ChevronDown
                              className={`w-3 h-3 pointer-events-none absolute right-1 top-2 ${
                                isDark ? "text-[#62666d]" : "text-gray-400"
                              }`}
                            />
                          </div>

                          {/* Value Picker Trigger */}
                          <button
                            type="button"
                            onClick={() => {
                              setOpenValuePickerRuleId(isValueOpen ? null : rule.id);
                              setRoleSearch("");
                            }}
                            className={`flex-1 min-w-[120px] h-7 px-2 rounded-[5px] border text-left text-[11.5px] flex items-center justify-between gap-1.5 transition-colors ${
                              isValueOpen
                                ? isDark
                                  ? "bg-[#0f1011] border-[#3b82f6] text-white"
                                  : "bg-white border-indigo-500 text-gray-900"
                                : isDark
                                ? "bg-[#0f1011] border-[#2a2d34] text-[#d0d6e0] hover:border-[#383b3f]"
                                : "bg-white border-gray-200 text-gray-700 hover:border-gray-300"
                            }`}
                          >
                            <span className="truncate flex items-center gap-1.5">
                              <PropIcon className="w-3 h-3 opacity-60 flex-shrink-0" />
                              {rule.values.length === 0 ? (
                                <span
                                  className={
                                    isDark ? "text-[#62666d]" : "text-gray-400"
                                  }
                                >
                                  Select option...
                                </span>
                              ) : rule.values.length === 1 ? (
                                getOptionLabel(rule.property, rule.values[0])
                              ) : (
                                `${getOptionLabel(rule.property, rule.values[0])} +${
                                  rule.values.length - 1
                                }`
                              )}
                            </span>
                            <ChevronDown
                              className={`w-3 h-3 flex-shrink-0 transition-transform ${
                                isValueOpen ? "rotate-180" : ""
                              } ${isDark ? "text-[#62666d]" : "text-gray-400"}`}
                            />
                          </button>

                          {/* Remove Rule Button */}
                          <button
                            type="button"
                            onClick={() => removeRule(rule.id)}
                            className={`p-1 rounded-[5px] transition-colors flex-shrink-0 ${
                              isDark
                                ? "text-[#62666d] hover:text-[#f87171] hover:bg-[#0f1011]"
                                : "text-gray-400 hover:text-red-600 hover:bg-white"
                            }`}
                            title="Remove filter rule"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Expandable Multi-Select Options Drawer (Notion-style) */}
                        {isValueOpen && (
                          <div
                            className={`mt-2 pt-2 border-t space-y-1.5 ${
                              isDark ? "border-[#23252a]" : "border-gray-200"
                            }`}
                          >
                            {rule.property === "position" && (
                              <div className="relative">
                                <Search
                                  className={`w-3 h-3 absolute left-2 top-2 ${
                                    isDark ? "text-[#62666d]" : "text-gray-400"
                                  }`}
                                />
                                <input
                                  type="text"
                                  value={roleSearch}
                                  onChange={(e) => setRoleSearch(e.target.value)}
                                  placeholder="Search role title..."
                                  className={`w-full pl-6 pr-2 py-1 rounded-[5px] border text-[11px] focus:outline-none ${
                                    isDark
                                      ? "bg-[#0f1011] border-[#2a2d34] text-white placeholder-[#62666d] focus:border-[#3b82f6]"
                                      : "bg-white border-gray-200 text-gray-900 placeholder-gray-400 focus:border-indigo-500"
                                  }`}
                                />
                              </div>
                            )}

                            <div className="max-h-44 overflow-y-auto space-y-0.5 pr-0.5">
                              {filteredOptions.length === 0 ? (
                                <div
                                  className={`py-3 text-center text-[11px] font-berkeley-mono ${
                                    isDark ? "text-[#62666d]" : "text-gray-400"
                                  }`}
                                >
                                  No matching options
                                </div>
                              ) : (
                                filteredOptions.map((opt) => {
                                  const checked = rule.values.includes(opt.value);
                                  return (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      onClick={() => toggleRuleValue(rule, opt.value)}
                                      className={`w-full px-2 py-1.5 rounded-[5px] text-left flex items-center justify-between gap-2 transition-colors ${
                                        checked
                                          ? isDark
                                            ? "bg-[#2563eb]/15 text-white"
                                            : "bg-indigo-50 text-indigo-900"
                                          : isDark
                                          ? "text-[#d0d6e0] hover:bg-[#0f1011]"
                                          : "text-gray-700 hover:bg-white"
                                      }`}
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        <span
                                          className={`w-3.5 h-3.5 rounded-[3px] border flex items-center justify-center flex-shrink-0 transition-colors ${
                                            checked
                                              ? isDark
                                                ? "bg-[#3b82f6] border-[#3b82f6] text-white"
                                                : "bg-indigo-600 border-indigo-600 text-white"
                                              : isDark
                                              ? "border-[#383b3f] bg-[#0f1011]"
                                              : "border-gray-300 bg-white"
                                          }`}
                                        >
                                          {checked && <Check className="w-2.5 h-2.5" />}
                                        </span>
                                        {opt.color && (
                                          <span
                                            className="w-2 h-2 rounded-full flex-shrink-0"
                                            style={{
                                              backgroundColor: isDark
                                                ? opt.color
                                                : opt.lightColor || opt.color,
                                            }}
                                          />
                                        )}
                                        <div className="min-w-0">
                                          <div className="text-[11.5px] font-[500] truncate">
                                            {opt.label}
                                          </div>
                                          {opt.hint && (
                                            <div
                                              className={`text-[10px] truncate ${
                                                isDark
                                                  ? "text-[#62666d]"
                                                  : "text-gray-400"
                                              }`}
                                            >
                                              {opt.hint}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Add Filter Property Picker */}
            <div
              className={`pt-2 border-t ${
                isDark ? "border-[#1f2126]" : "border-gray-100"
              }`}
            >
              {!showPropertyPicker && rules.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowPropertyPicker(true);
                    setOpenValuePickerRuleId(null);
                  }}
                  className={`w-full py-1.5 px-2.5 rounded-[6px] border border-dashed text-[11.5px] font-berkeley-mono flex items-center justify-center gap-1.5 transition-colors ${
                    isDark
                      ? "border-[#2a2d34] text-[#8a8f98] hover:text-white hover:border-[#3b82f6]/50 hover:bg-[#161718]"
                      : "border-gray-300 text-gray-600 hover:text-indigo-700 hover:border-indigo-300 hover:bg-indigo-50/40"
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add filter rule</span>
                </button>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span
                      className={`font-berkeley-mono text-[10px] uppercase tracking-wider ${
                        isDark ? "text-[#62666d]" : "text-gray-400"
                      }`}
                    >
                      Add filter by property
                    </span>
                    {rules.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowPropertyPicker(false)}
                        className={`text-[10.5px] font-berkeley-mono ${
                          isDark
                            ? "text-[#62666d] hover:text-white"
                            : "text-gray-400 hover:text-gray-700"
                        }`}
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {FILTER_PROPERTIES.map((prop) => {
                      const Icon = prop.icon;
                      return (
                        <button
                          key={prop.id}
                          type="button"
                          onClick={() => addRule(prop.id)}
                          className={`p-2 rounded-[7px] border text-left transition-all flex items-start gap-2 ${
                            isDark
                              ? "bg-[#161718]/70 border-[#23252a] hover:border-[#3b82f6]/50 hover:bg-[#161718]"
                              : "bg-gray-50 border-gray-200 hover:border-indigo-300 hover:bg-indigo-50/40"
                          }`}
                        >
                          <Icon
                            className={`w-3.5 h-3.5 mt-0.5 flex-shrink-0 ${
                              isDark ? "text-[#60a5fa]" : "text-indigo-600"
                            }`}
                          />
                          <div className="min-w-0">
                            <div
                              className={`text-[11.5px] font-[550] leading-tight ${
                                isDark ? "text-white" : "text-gray-900"
                              }`}
                            >
                              {prop.label}
                            </div>
                            <div
                              className={`text-[10px] mt-0.5 truncate ${
                                isDark ? "text-[#62666d]" : "text-gray-500"
                              }`}
                            >
                              {prop.description}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function NotionActiveFilterBar({
  filterState,
  onChange,
  onEditRule,
  onAddFilter,
  isDark = true,
}) {
  const activeRules = getActiveRules(filterState);
  if (activeRules.length === 0) return null;

  const removeRule = (ruleId) => {
    onChange({
      ...filterState,
      rules: (filterState.rules || []).filter((r) => r.id !== ruleId),
    });
  };

  const toggleCombinator = () => {
    onChange({
      ...filterState,
      combinator: filterState.combinator === "and" ? "or" : "and",
    });
  };

  return (
    <div
      className={`flex flex-wrap items-center gap-1.5 mt-2 pt-2 border-t ${
        isDark ? "border-[#1a1b1e]" : "border-gray-100"
      }`}
    >
      {activeRules.map((rule, idx) => {
        const meta = getPropertyMeta(rule.property);
        const Icon = meta.icon;
        const labels = rule.values.map((v) => getOptionLabel(rule.property, v));
        const summary =
          labels.length <= 2
            ? labels.join(", ")
            : `${labels.slice(0, 2).join(", ")} +${labels.length - 2}`;

        return (
          <div key={rule.id} className="inline-flex items-center gap-1.5">
            {idx > 0 && (
              <button
                type="button"
                onClick={toggleCombinator}
                className={`px-1.5 py-0.5 rounded-[4px] font-berkeley-mono text-[9.5px] uppercase border transition-colors ${
                  isDark
                    ? "bg-[#161718] border-[#23252a] text-[#8a8f98] hover:text-white hover:border-[#3b82f6]/50"
                    : "bg-gray-100 border-gray-200 text-gray-600 hover:text-indigo-700 hover:border-indigo-300"
                }`}
                title="Click to switch between AND / OR matching"
              >
                {filterState.combinator}
              </button>
            )}

            <div
              className={`inline-flex items-center rounded-[9999px] border text-[11px] overflow-hidden transition-colors ${
                isDark
                  ? "bg-[#2563eb]/12 border-[#3b82f6]/40 text-[#d0d6e0]"
                  : "bg-indigo-50/90 border-indigo-200 text-indigo-900"
              }`}
            >
              <button
                type="button"
                onClick={() => onEditRule?.(rule.id)}
                className={`px-2.5 py-0.5 flex items-center gap-1.5 transition-colors ${
                  isDark ? "hover:bg-[#2563eb]/20" : "hover:bg-indigo-100/70"
                }`}
                title="Click to edit filter rule"
              >
                <Icon
                  className={`w-3 h-3 ${
                    isDark ? "text-[#60a5fa]" : "text-indigo-600"
                  }`}
                />
                <span className="font-[550]">{meta.label}</span>
                <span
                  className={`font-berkeley-mono text-[10px] ${
                    isDark ? "text-[#8a8f98]" : "text-indigo-500"
                  }`}
                >
                  {rule.operator === "is_not" ? "is not" : ":"}
                </span>
                <span
                  className={`font-[550] ${
                    isDark ? "text-[#93c5fd]" : "text-indigo-700"
                  }`}
                >
                  {summary}
                </span>
              </button>
              <button
                type="button"
                onClick={() => removeRule(rule.id)}
                className={`px-1.5 py-0.5 border-l transition-colors ${
                  isDark
                    ? "border-[#3b82f6]/30 text-[#8a8f98] hover:text-white hover:bg-[#2563eb]/25"
                    : "border-indigo-200 text-indigo-500 hover:text-indigo-900 hover:bg-indigo-100"
                }`}
                aria-label={`Remove ${meta.label} filter`}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
        );
      })}

      <button
        type="button"
        onClick={onAddFilter}
        className={`px-2 py-0.5 rounded-[9999px] border border-dashed font-berkeley-mono text-[10.5px] flex items-center gap-1 transition-colors ${
          isDark
            ? "border-[#2a2d34] text-[#8a8f98] hover:text-white hover:border-[#3b82f6]/50"
            : "border-gray-300 text-gray-500 hover:text-indigo-700 hover:border-indigo-300"
        }`}
      >
        <Plus className="w-3 h-3" />
        <span>Add filter</span>
      </button>

      <button
        type="button"
        onClick={() => onChange(EMPTY_MEMBER_FILTERS)}
        className={`ml-auto px-2 py-0.5 rounded-[5px] font-berkeley-mono text-[10.5px] transition-colors ${
          isDark
            ? "text-[#8a8f98] hover:text-white hover:bg-[#161718]"
            : "text-gray-500 hover:text-gray-900 hover:bg-gray-100"
        }`}
      >
        Clear all
      </button>
    </div>
  );
}
