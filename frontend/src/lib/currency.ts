const wholeDollars = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

export function formatUsd(amount: string): string {
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(amount);
  if (!match) throw new Error("Invalid USD amount.");
  const [, sign, whole, fraction = ""] = match;
  return `${sign}$${wholeDollars.format(BigInt(whole))}.${fraction.padEnd(2, "0")}`;
}
