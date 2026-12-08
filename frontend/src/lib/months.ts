export const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
export function monthLabel(month: string) {
  if (month === "all") return "All time";
  const [year, number] = month.split("-");
  return `${monthNames[Number(number) - 1]} ${year}`;
}
export function previousMonth(month: string) {
  const [year, number] = month.split("-").map(Number);
  if (year === 1 && number === 1) return month;
  return number === 1
    ? `${String(year - 1).padStart(4, "0")}-12`
    : `${String(year).padStart(4, "0")}-${String(number - 1).padStart(2, "0")}`;
}

export function monthRange(month: string) {
  const [year, number] = month.split("-").map(Number);
  const end = new Date(0);
  end.setFullYear(year, number, 0);
  return {
    date_from: `${month}-01`,
    date_to: `${month}-${String(end.getDate()).padStart(2, "0")}`,
  };
}
