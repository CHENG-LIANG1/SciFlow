export type AppTheme = 'vue' | 'paper' | 'ink' | 'slate' | 'moss'

export const themeStorageKey = 'sciflow-theme-v1'

export const themeOptions: Array<{ value: AppTheme; labelZh: string; labelEn: string; descriptionZh: string; descriptionEn: string; colors: [string, string, string] }> = [
  { value: 'vue', labelZh: 'Vue', labelEn: 'Vue', descriptionZh: '深黑界面与 Vue 品牌绿', descriptionEn: 'Deep black with Vue brand green', colors: ['#080d0a', '#152119', '#42b883'] },
  { value: 'paper', labelZh: '纸', labelEn: 'Paper', descriptionZh: '温暖纸面与陶土色', descriptionEn: 'Warm paper with a clay accent', colors: ['#f6f3ec', '#fffdf9', '#b2573b'] },
  { value: 'ink', labelZh: '墨', labelEn: 'Ink', descriptionZh: '暖黑、石墨与柔和陶色', descriptionEn: 'Warm black, graphite, and soft clay', colors: ['#181716', '#282522', '#df9261'] },
  { value: 'slate', labelZh: '岩', labelEn: 'Slate', descriptionZh: '深蓝灰与清晰蓝色', descriptionEn: 'Deep slate with a clear blue accent', colors: ['#11151b', '#212834', '#6ea8fe'] },
  { value: 'moss', labelZh: '苔', labelEn: 'Moss', descriptionZh: '墨绿表面与安静绿色', descriptionEn: 'Inky green with a quiet green accent', colors: ['#111613', '#222c25', '#63bd92'] },
]

export function loadAppTheme(): AppTheme {
  const stored = localStorage.getItem(themeStorageKey)
  if (themeOptions.some((theme) => theme.value === stored)) return stored as AppTheme

  // Preserve former theme names without overriding an explicit current choice.
  const legacyThemes: Record<string, AppTheme> = {
    vercel: 'ink',
    codex: 'ink',
    github: 'slate',
    vue: 'vue',
  }
  return legacyThemes[stored ?? ''] ?? 'vue'
}
