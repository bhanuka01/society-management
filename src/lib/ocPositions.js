export const STANDARD_OC_POSITIONS = [
  "OC President",
  "OC Secretary",
  "Content & Communication",
  "Marketing",
  "Session Moderating",
  "Public Relations",
  "Technical & Platform Management",
  "Event & Logistics",
];

export const parsePositionsList = (val) => {
  if (!val) return STANDARD_OC_POSITIONS;
  if (Array.isArray(val)) return val;
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed;
    } catch (e) {}
    return val
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
  }
  return STANDARD_OC_POSITIONS;
};
