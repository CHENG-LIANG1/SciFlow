export type AppTheme = 'vercel' | 'codex' | 'github' | 'vue'

export const themeStorageKey = 'sciflow-theme-v1'

export const themeOptions: Array<{ value: AppTheme; label: string; descriptionZh: string; descriptionEn: string; colors: [string, string, string] }> = [
  { value: 'vercel', label: 'Vercel', descriptionZh: '纯黑与高对比灰阶', descriptionEn: 'Pure black with high-contrast neutrals', colors: ['#000000', '#171717', '#ededed'] },
  { value: 'codex', label: 'Codex', descriptionZh: '暖黑、石墨与克制橙色', descriptionEn: 'Warm black, graphite, and restrained orange', colors: ['#171717', '#292524', '#f97316'] },
  { value: 'github', label: 'GitHub', descriptionZh: '深蓝灰与链接蓝', descriptionEn: 'Deep blue-gray with link blue', colors: ['#0d1117', '#161b22', '#58a6ff'] },
  { value: 'vue', label: 'Vue', descriptionZh: '墨绿表面与生态绿', descriptionEn: 'Inky green surfaces with ecosystem green', colors: ['#0f1715', '#18231f', '#42b883'] },
]

export function loadAppTheme(): AppTheme {
  const stored = localStorage.getItem(themeStorageKey)
  return themeOptions.some((theme) => theme.value === stored) ? stored as AppTheme : 'codex'
}
