# AK P-PRO™

نظام تشغيل معماري مدعوم بالذكاء الاصطناعي — يجمع بين GPT-5 وGemini وOpenRouter لتمكين المهندسين المعماريين من التصميم والتحليل وتوليد الرسومات والأكواد تلقائياً.

## Run & Operate

- `pnpm --filter @workspace/ak-pro run dev` — تشغيل الواجهة الأمامية (port 25658)
- `pnpm --filter @workspace/api-server run dev` — تشغيل خادم API (port 8080)
- `pnpm run typecheck` — فحص TypeScript كامل
- `pnpm run build` — بناء كامل لجميع الحزم
- `pnpm --filter @workspace/api-spec run codegen` — إعادة توليد React hooks وZod schemas
- `pnpm --filter @workspace/db run push` — تطبيق تغييرات قاعدة البيانات (dev فقط)

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite + Tailwind CSS v4 + Framer Motion + Three.js
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- AI: OpenAI (GPT-5), Gemini, OpenRouter — عبر Replit AI Integrations
- Validation: Zod (zod/v4), drizzle-zod
- API codegen: Orval (من OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — مصدر الحقيقة لعقود API
- `lib/db/src/schema/` — مخططات قاعدة البيانات (Drizzle)
- `lib/integrations/` — تكاملات الذكاء الاصطناعي (OpenAI, Gemini, OpenRouter)
- `artifacts/ak-pro/src/pages/` — صفحات التطبيق
- `artifacts/ak-pro/src/components/` — مكونات واجهة المستخدم
- `artifacts/api-server/src/routes/` — مسارات API

## Architecture decisions

- **Multi-AI approach**: يستخدم OpenAI للمحادثات والصوت والصور، Gemini لتحليل الصور، OpenRouter لنماذج متخصصة
- **Contract-first API**: OpenAPI spec يُولِّد React Query hooks وZod schemas تلقائياً
- **Streaming responses**: جميع استجابات LLM تتم عبر SSE للحصول على استجابة فورية
- **i18n built-in**: دعم عربي وإنجليزي مدمج من البداية

## Product

- `/` — الصفحة الرئيسية مع لمحة عن المميزات
- `/ai-tools` — محادثة ذكاء اصطناعي متعددة النماذج
- `/live-architect` — معماري صوتي حي بالذكاء الاصطناعي
- `/image-analyzer` — تحليل الصور المعمارية
- `/image-studio` — توليد الصور بالذكاء الاصطناعي
- `/video-studio` — استوديو الفيديو
- `/drawings` — تحويل الرسومات التخطيطية
- `/cad-automation` — أتمتة AutoCAD
- `/lisp-generator` — توليد أكواد LISP لـ AutoCAD
- `/structural` — تحليل الهياكل الإنشائية
- `/boq` — جدول الكميات
- `/reinforcement-viewer` — عارض التسليح الإنشائي (Three.js)
- `/projects` — إدارة المشاريع
- `/settings` — الإعدادات

## Required env

- `DATABASE_URL` — Postgres connection string (مُعدَّ تلقائياً)
- `AI_INTEGRATIONS_OPENAI_BASE_URL` + `AI_INTEGRATIONS_OPENAI_API_KEY`
- `AI_INTEGRATIONS_GEMINI_BASE_URL` + `AI_INTEGRATIONS_GEMINI_API_KEY`
- `AI_INTEGRATIONS_OPENROUTER_BASE_URL` + `AI_INTEGRATIONS_OPENROUTER_API_KEY`

## Gotchas

- بعد نقل مكتبات التكامل إلى `lib/integrations/`، يجب حذف `pnpm-lock.yaml` وإعادة `pnpm install` لتحديث الـ symlinks
- خادم API يُبنى قبل التشغيل (esbuild) — لا تشغّل `tsx` مباشرة
- مسار API الكامل: `/api/...` (الـ proxy يوجه `/api` لخادم 8080)

## Pointers

- راجع `pnpm-workspace` skill لهيكل workspace وإعداد TypeScript
- راجع `ai-integrations-openai` skill لإعداد تكاملات الذكاء الاصطناعي
