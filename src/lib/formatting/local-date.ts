// アプリ利用者にとっての「今日」をYYYY-MM-DDで返す。
// toISOString()はUTC基準のため、日本時間の朝(0:00〜8:59)は前日になってしまう。
export function toLocalIsoDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
