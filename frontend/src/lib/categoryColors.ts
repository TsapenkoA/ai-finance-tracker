const categoryColors: Record<string, string> = {
  Housing: "#14532d",
  Food: "#24804a",
  Transport: "#48a36c",
  Entertainment: "#79ba8b",
  Shopping: "#326b43",
  Education: "#a4cfac",
  Health: "#5d9168",
  Utilities: "#8abf95",
  Other: "#c4dfc8",
};

export function categoryColor(category: string): string {
  const key = category in categoryColors ? category : "Other";
  return `var(--category-${key.toLowerCase()}, ${categoryColors[key]})`;
}
