import type { ModelProvider } from '../types'

export const modelProviders: ModelProvider[] = [
  { id: 'moonshot', name: 'Moonshot / Kimi', description: 'Moonshot 官方 OpenAI 兼容接口', protocol: 'openai', baseUrl: 'https://api.moonshot.cn/v1', modelName: 'kimi-k3', keyPlaceholder: 'sk-...' },
  { id: 'openai', name: 'OpenAI', description: 'OpenAI Chat Completions', protocol: 'openai', baseUrl: 'https://api.openai.com/v1', modelName: 'gpt-5-mini', keyPlaceholder: 'sk-proj-...' },
  { id: 'anthropic', name: 'Anthropic / Claude', description: 'Anthropic Messages API', protocol: 'anthropic', baseUrl: 'https://api.anthropic.com', modelName: 'claude-sonnet-4-5', keyPlaceholder: 'sk-ant-...' },
  { id: 'deepseek', name: 'DeepSeek', description: 'DeepSeek OpenAI 兼容接口', protocol: 'openai', baseUrl: 'https://api.deepseek.com', modelName: 'deepseek-v4-flash', keyPlaceholder: 'sk-...' },
  { id: 'gemini', name: 'Google Gemini', description: 'Gemini OpenAI 兼容接口', protocol: 'openai', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/', modelName: 'gemini-3.6-flash', keyPlaceholder: 'AIza...' },
  { id: 'qwen', name: '阿里云百炼 / Qwen', description: 'DashScope OpenAI 兼容接口', protocol: 'openai', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', modelName: 'qwen-plus', keyPlaceholder: 'sk-...' },
  { id: 'openrouter', name: 'OpenRouter', description: '一个 Key 使用多家模型', protocol: 'openai', baseUrl: 'https://openrouter.ai/api/v1', modelName: '~openai/gpt-latest', keyPlaceholder: 'sk-or-v1-...' },
  { id: 'custom', name: '自定义供应商', description: '任意 OpenAI 兼容或 Anthropic 接口', protocol: 'openai', baseUrl: '', modelName: '', keyPlaceholder: '输入供应商 API Key' },
]
