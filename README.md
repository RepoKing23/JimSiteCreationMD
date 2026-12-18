# Roofing website prompt builder

A single page (`index.html`) with one form. Fill it in and it builds the **Local Roofing Website: Claude Master Prompt V6** by filling its project intake table (Phase 1: contractor verification, BBB and Google review checks, research and full content; Phase 2: original design and static HTML build).

The prompt can be downloaded as `.md`, copied, opened in ChatGPT, run in the ChatGPT tab through the OpenAI API (with replies, so the Phase 1 approval stop works), or downloaded as a Claude Code kit with `Start Engine` launch scripts.

## Deploy on Vercel

Import this repository in Vercel with the **Other** framework preset. There is no build step.

## Connect ChatGPT (OpenAI API)

The ChatGPT tab calls `api/chat.js`, a Vercel function that keeps the API key on the server.
In Vercel, open **Project > Settings > Environment Variables** and add:

| Name | Value |
|---|---|
| `OPENAI_API_KEY` | An OpenAI API key from platform.openai.com > API keys |
| `APP_PASSWORD` | Any password. People must enter it in the ChatGPT tab, so strangers can't spend your credit |
| `OPENAI_MODEL` | Optional. Defaults to `gpt-5` |

Redeploy after adding them. Runs are billed to the OpenAI account that owns the key; set a monthly limit at platform.openai.com > Settings > Limits.

Jobs run in OpenAI's background mode and the page checks on them every few seconds, so long research runs are not cut off by Vercel's time limit. OpenAI keeps background jobs, including any screenshots sent, for up to 30 days.
