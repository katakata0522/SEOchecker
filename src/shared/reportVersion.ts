import type { InspectionReport } from './types.ts';

export const ANALYSIS_VERSION = 2;
export const historicalNote = '以前の判定基準で保存した診断です。現在の基準で設定を確認するには再診断してください。';

// A pasted document can be checked for the root path without a known public origin.
export function reportUrl(report: InspectionReport): string {
  return report.isManual && !report.inputUrl ? '' : report.finalUrl;
}

export function reportTargetLabel(report: InspectionReport): string {
  return reportUrl(report) || '想定URL未入力（対象パス /）';
}

export function isCurrentReport(report: InspectionReport): boolean {
  return report.analysisVersion === ANALYSIS_VERSION;
}
