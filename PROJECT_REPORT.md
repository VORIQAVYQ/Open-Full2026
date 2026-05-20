# AK P-PRO™ - تقرير المشاكل والتوصيات

> **تاريخ التقرير:** 2026-05-20
> **حالة المشروع:** Phase 1 - غير مكتمل
> **المراجعة:** v1.0

---

## 📌 ملخص تنفيذي

المشروع مبني على رؤية طموحة لنظام ذكاء اصطناعي هندسي شامل (AI Architectural Operating System)، لكنه حالياً في المرحلة الأولية وبه فجوة كبيرة بين التصميم المقصود والتنفيذ الفعلي. المشروع يحتاج إعادة هيكلة جذرية قبل إضافة أي ميزات جديدة.

---

## 🏗️ المشاكل الهيكلية (Structural Issues)

### 1.1 هيكل Monorepo خاطئ

**المشكلة:** الهيكل الحالي لا يتبع النمط الصحيح للأنظمة الهندسية المعقدة.

**الحالي:**
```
AK-P-PRO-main/
├── artifacts/
│   ├── api-server/
│   └── mockup-sandbox/
├── lib/
│   ├── db/
│   ├── api-zod/
│   └── integrations-*/
```

**المطلوب (حسب التصور):**
```
AK-P-PRO-main/
├── apps/
│   ├── web/                 # Next.js Frontend
│   ├── admin/              # لوحة تحكم
│   └── api/                # NestJS/Fastify Backend
├── packages/
│   ├── ui/                 # Shared UI Components
│   ├── auth/               # Authentication
│   ├── database/           # DB schemas & migrations
│   ├── validation/         # Zod schemas
│   ├── engineering-core/   # ⚠️ مفقود - الحسابات الهندسية
│   ├── drawing-engine/      # ⚠️ مفقود - محرك الرسم
│   └── ai-engine/          # ⚠️ مفقود - محركات AI
├── modules/
│   ├── architectural/      # ⚠️ مفقود
│   ├── structural/         # ⚠️ مفقود
│   ├── electrical/        # ⚠️ مفقود
│   ├── mechanical/         # ⚠️ مفقود
│   └── plumbing/           # ⚠️ مفقود
└── core/
    ├── structural-engine/  # ⚠️ مفقود
    ├── reinforcement-engine/ # ⚠️ مفقود
    └── boq-engine/         # ⚠️ مفقود
```

**التأثير:** صعوبة في الصيانة، تكرار الكود، عدم مرونة في التوسع.

---

### 1.2 Frontend = Component Preview Server

**المشكلة:** `mockup-sandbox` حالياً مجرد "Component Preview Server" وليس تطبيق حقيقي.

**الملف:** `artifacts/mockup-sandbox/src/App.tsx`

**المشاكل:**
- ❌ ما فيه routing (React Router / Next.js)
- ❌ ما فيه actual pages للـ user
- ❌ folder `mockups/` فاضي
- ❌ ما فيه state management (Zustand / Redux / etc.)
- ❌ ما فيه API integration للـ frontend
- ❌ ما فيه authentication UI
- ❌ ما فيه real layout (sidebar, navbar, etc.)

**المطلوب:**
```typescript
// مستقبلاً
apps/web/
├── src/
│   ├── app/
│   │   ├── (auth)/
│   │   │   ├── login/
│   │   │   └── register/
│   │   ├── (dashboard)/
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx
│   │   │   ├── projects/
│   │   │   ├── chat/
│   │   │   └── settings/
│   │   └── api/
│   ├── components/
│   │   ├── ui/           # shadcn/ui components
│   │   ├── features/     # feature-specific components
│   │   └── layouts/      # layout components
│   ├── hooks/
│   ├── lib/
│   ├── services/
│   ├── stores/           # Zustand
│   └── types/
```

---

## 🔧 المشاكل التقنية (Technical Issues)

### 2.1 Authentication مفقود

**المشكلة:** لا يوجد نظام مصادقة في الـ API.

**التأثير:**
- ❌ أي حد يقدر يدخل على الـ API
- ❌ ما فيه حماية للبيانات
- ❌ ما فيه user management

**المطلوب:**
```typescript
// lib/auth/
├── index.ts
├── middleware.ts
├── jwt.service.ts
├── password.service.ts
└── types.ts

// routes تحتاج protection:
// - /conversations
// - /projects
// - /messages
```

**التوصية:** استخدام JWT + refresh tokens.

---

### 2.2 Rate Limiting مفقود

**المشكلة:** لا يوجد rate limiting على الـ API.

**التأثير:**
- ❌ ممكن حد ي Flood الـ API
- ❌ ممكن يتح abused
- ❌ ما فيه حماية من DDoS

**الحل:** استخدام `express-rate-limit` أو middleware مخصص.

---

### 2.3 CORS Configuration غير مكتمل

**الملف:** `artifacts/api-server/src/app.ts`

**المشكلة:** ما فيه CORS middleware properly configured.

**المطلوب:**
```typescript
import cors from 'cors';

app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:3000'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
```

---

### 2.4 Error Handling غير مكتمل

**المشكلة:** لا يوجد global error handler.

**الحالي:**
```typescript
// كل route فيها try/catch مكررة
router.post("/conversations", async (req, res) => {
  try {
    // ...
  } catch (err) {
    req.log.error({ err }, "Failed...");
    res.status(500).json({ error: "..." });
  }
});
```

**المطلوب:**
```typescript
// src/middleware/errorHandler.ts
export const errorHandler = (err, req, res, next) => {
  req.log.error({ err }, "Unhandled error");
  res.status(500).json({
    error: err.message || "Internal server error",
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};
```

---

### 2.5 Validation موزع بدون middleware

**المشكلة:** كل route يدخل validation بشكل مكرر.

**الحالي:**
```typescript
router.post("/conversations", async (req, res) => {
  const parsed = CreateOpenaiConversationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  // ...
});
```

**المطلوب:** Validation middleware:

```typescript
// src/middleware/validate.ts
export const validate = (schema: ZodSchema) => (req, res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({ error: result.error.message });
  }
  req.validatedBody = result.data;
  next();
};

// Usage:
// router.post("/conversations", validate(CreateOpenaiConversationBody), handler);
```

---

### 2.6 Compression مفقود

**المشكلة:** لا يوجد gzip/brotli compression.

**الحل:**
```typescript
import compression from 'compression';
app.use(compression());
```

---

### 2.7 Logging غير مركزي

**المشكلة:** كل route يسجل لوحده بدون standard format.

**المطلوب:** Structured logging مع correlation IDs.

---

## 🗄️ مشاكل Database

### 3.1 Schema بسيط جداً

**الملفات:**
- `lib/db/src/schema/conversations.ts`
- `lib/db/src/schema/messages.ts`
- `lib/db/src/schema/projects.ts`

**المشاكل:**
- ❌ مفيش versioning للمشاريع
- ❌ مفيش drafts/states tracking
- ❌ مفيش permissions/roles
- ❌ مفيش attachments metadata
- ❌ مفيش project categories/subcategories
- ❌ مفيش tags/timestamps metadata
- ❌ مفيش soft delete
- ❌ مفيش indexes على columns المهمة

**المطلوب:**
```typescript
// schema/users.ts
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name"),
  role: text("role").default("user"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// schema/project_versions.ts
export const projectVersions = pgTable("project_versions", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").references(() => projects.id),
  version: integer("version").notNull(),
  data: jsonb("data").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// schema/project_states.ts
export const projectStates = pgTable("project_states", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").references(() => projects.id),
  state: text("state").notNull(), // draft, review, approved, published
  changedBy: integer("changed_by").references(() => users.id),
  changedAt: timestamp("changed_at").defaultNow(),
});

// schema/drawings.ts
export const drawings = pgTable("drawings", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").references(() => projects.id),
  type: text("type").notNull(), // floor-plan, elevation, section, etc.
  fileUrl: text("file_url"),
  thumbnailUrl: text("thumbnail_url"),
  metadata: jsonb("metadata"),
});
```

---

### 3.2 مفيش Migrations

**المشكلة:** ما فيه migration system.

**الحل:** استخدام Drizzle Kit

```bash
pnpm add drizzle-kit
npx drizzle-kit generate
npx drizzle-kit push
npx drizzle-kit studio
```

---

## 🤖 مشاكل AI Integration

### 4.1 مفيش Structured AI Pipeline

**المشكلة:** حالياً:
```
User → API → OpenAI → Response
```

**المطلوب (من التصور):**
```
User Upload Drawing
       ↓
Drawing Understanding Engine
       ↓
OCR Engine (استخراج الأبعاد)
       ↓
CAD Parser Engine
       ↓
Element Detection (beams, slabs, columns)
       ↓
Engineering Rule Engine (تطبيق الكود المصري/ACI)
       ↓
Reinforcement Engine (حساب الحديد)
       ↓
Code Compliance Engine
       ↓
Detail Generation Engine
       ↓
CAD/LISP Output
```

**الملف المرجع:** `attached_assets/Pasted-Engineering-Intelligence-System-Engines-PHASE-2--177910_1779100515017.txt`

---

### 4.2 Voice Library مفقود

**الملف:** `artifacts/api-server/src/routes/openai/voice.ts`

**المشكلة:**
```typescript
// Line 7-9
import {
  voiceChatStream,
  ensureCompatibleFormat,
} from "@workspace/integrations-openai-ai-server/audio";
```

**المشكلة:** هذا الـ module موجود في `lib/integrations-openai-ai-server/src/audio/index.ts` لكن:

1. ❌ Package.json لا يصدّره
2. ❌ ما فيه actual implementation للـ voice streaming
3. ❌ مفيش FFmpeg أو audio processing library

**المطلوب:**
```typescript
// lib/integrations-openai-ai-server/src/audio/client.ts
import OpenAI from 'openai';

export async function voiceChatStream(
  audioBuffer: Buffer,
  voice: string,
  format: string
): AsyncGenerator<AudioStreamEvent> {
  // Implementation for voice streaming
}
```

---

### 4.3 مفيش Vision AI Engine

**المشكلة:** ما فيه dedicated engine لتحليل الرسومات.

**المطلوب:**
```typescript
// packages/ai-engine/src/vision/
├── index.ts
├── drawing-understanding.ts
├── element-detection.ts
├── ocr.ts
└── types.ts

// ممكن يستخدم:
// - OpenCV
// - YOLO
// - Detectron2
// - Segment Anything
// - PaddleOCR
```

---

## 🎨 مشاكل UI/Frontend

### 5.1 UI Components = shadcn/ui basics فقط

**المشكلة:** 50+ component من shadcn/ui موجودين لكن ما فيه:
- ❌ actual application pages
- ❌ feature-specific components
- ❌ domain-specific components

**الموقع:** `artifacts/mockup-sandbox/src/components/ui/`

**المطلوب:**
```typescript
// components/features/
├── chat/
│   ├── ChatWindow.tsx
│   ├── ChatInput.tsx
│   ├── MessageBubble.tsx
│   └── StreamingResponse.tsx
├── projects/
│   ├── ProjectCard.tsx
│   ├── ProjectGrid.tsx
│   └── ProjectDetails.tsx
├── drawings/
│   ├── DrawingCanvas.tsx
│   ├── DrawingToolbar.tsx
│   └── DrawingLayers.tsx
├── structural/
│   ├── BeamDesigner.tsx
│   ├── SlabDesigner.tsx
│   ├── ColumnDesigner.tsx
│   └── ReinforcementView.tsx
└── ...
```

---

### 5.2 مفيش State Management

**المشكلة:** React بدون state management serious.

**المطلوب:**
```typescript
// stores/
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface ChatStore {
  conversations: Conversation[];
  activeConversation: number | null;
  messages: Record<number, Message[]>;
  
  createConversation: (title: string) => Promise<Conversation>;
  sendMessage: (conversationId: number, content: string) => Promise<void>;
  // ...
}

export const useChatStore = create<ChatStore>()(
  persist(
    (set, get) => ({
      // implementation
    }),
    { name: 'chat-storage' }
  )
);
```

---

### 5.3 مفيش API Client Layer

**المشكلة:** ما فيه centralized API client.

**المطلوب:**
```typescript
// lib/api/
├── client.ts
├── endpoints/
│   ├── conversations.ts
│   ├── projects.ts
│   ├── images.ts
│   └── ...
└── types.ts

// Usage:
import { api } from '@/lib/api/client';
const conversations = await api.conversations.list();
```

---

## 📦 المشاكل في Packages

### 6.1 lib/integrations-openai-ai-server

**المسار:** `lib/integrations-openai-ai-server/`

**المشاكل:**
- ❌ مفيش package.json واضح
- ❌ audio module مش مصدّر صح
- ❌ مفيش tests

**المطلوب:**
```json
{
  "name": "@workspace/integrations-openai-ai-server",
  "version": "0.0.0",
  "exports": {
    ".": "./src/index.ts",
    "./audio": "./src/audio/index.ts",
    "./image": "./src/image/index.ts",
    "./batch": "./src/batch/index.ts"
  }
}
```

---

### 6.2 lib/api-zod

**المسار:** `lib/api-zod/src/`

**المشكلة:** من generated file - لازم يت regenerate بشكل صحيح.

**الحل:** Run orval against the API spec.

---

## 🚀 المشاكل في API Server

### 7.1 مفيش Health Check فعلي

**الملف:** `artifacts/api-server/src/routes/health.ts`

**المطلوب:**
```typescript
router.get("/health", async (req, res) => {
  const checks = {
    uptime: process.uptime(),
    database: await checkDatabase(),
    memory: process.memoryUsage(),
    timestamp: new Date().toISOString(),
  };
  
  const allHealthy = Object.values(checks).every(c => 
    typeof c !== 'object' || c.status === 'healthy'
  );
  
  res.status(allHealthy ? 200 : 503).json({
    status: allHealthy ? 'healthy' : 'unhealthy',
    checks,
  });
});
```

---

### 7.2 Duplicate Code في Routes

**المشكلة:** كل route (openai, gemini, openrouter) عندهم نفس الـ pattern.

**مثال:**
```typescript
// openai conversations.ts
// gemini index.ts  
// openrouter index.ts
// كلهم عندهم نفس الكود مكرر:
router.get("/conversations", async (req, res) => { /* same */ });
router.post("/conversations", async (req, res) => { /* same */ });
router.get("/conversations/:id", async (req, res) => { /* same */ });
// ...
```

**الحل:** Extract to shared service:

```typescript
// lib/services/src/conversation.service.ts
export class ConversationService {
  constructor(private db: DbType) {}
  
  async list() { /* ... */ }
  async create(data: CreateConversationInput) { /* ... */ }
  async getById(id: number) { /* ... */ }
  async addMessage(conversationId: number, role: string, content: string) { /* ... */ }
}

// ثم في كل route:
const conversationService = new ConversationService(db);
router.get("/conversations", async (req, res) => {
  const result = await conversationService.list();
  res.json(result);
});
```

---

## 🏗️ المشاكل Architecture

### 8.1 مفيش Dependency Injection

**المشكلة:** الكود tightly coupled.

**الحل:** استخدم DI container (tsyringe / typedi).

---

### 8.2 مفيش Clean Architecture Layers

**المشكلة:** الكود مmixed:
- Routes = Controllers
- Logic في Routes مباشرة
- No Services layer
- No Repositories

**المطلوب:**
```
src/
├── controllers/      # HTTP handling
├── services/         # Business logic
├── repositories/     # Data access
├── models/          # Domain models
├── middleware/      # Express middleware
├── validators/      # Zod schemas
└── routes/          # Route definitions
```

---

## 📋 Sections المفقودة (حسب التصور)

### 9.1 Modules مفقودة

**من الملف المرجع:** `attached_assets/Pasted--Features--1779096308906_1779096308907.txt`

```
modules/
├── architectural/
│   ├── pages/
│   │   ├── floor-plans/
│   │   ├── elevations/
│   │   ├── sections/
│   │   └── details/
│   ├── components/
│   ├── services/
│   └── calculations/
│
├── structural/
│   ├── pages/
│   │   ├── reinforcement/
│   │   │   ├── slabs/
│   │   │   ├── beams/
│   │   │   ├── columns/
│   │   │   ├── foundations/
│   │   │   ├── stairs/
│   │   │   └── ramps/
│   │   └── calculations/
│   ├── components/
│   ├── services/
│   ├── templates/
│   │   ├── beam-template.liquid
│   │   ├── slab-template.liquid
│   │   └── stair-template.liquid
│   └── drawings/
│
├── electrical/
├── mechanical/
└── plumbing/
```

---

### 9.2 Core Engineering Engine مفقود

```
core/
├── structural-engine/
│   ├── src/
│   │   ├── index.ts
│   │   ├── beam-design.ts
│   │   ├── slab-design.ts
│   │   ├── column-design.ts
│   │   ├── foundation-design.ts
│   │   ├── loads/
│   │   │   ├── dead-load.ts
│   │   │   ├── live-load.ts
│   │   │   └── seismic.ts
│   │   ├── codes/
│   │   │   ├── egyptian-code.ts
│   │   │   ├── aci.ts
│   │   │   └── eurocode.ts
│   │   └── validation/
│   └── tests/
│
├── reinforcement-engine/
│   ├── src/
│   │   ├── bar-calculation.ts
│   │   ├── stirrup-design.ts
│   │   ├── development-length.ts
│   │   └── cut-length.ts
│   └── tests/
│
└── boq-engine/
    ├── src/
    │   ├── concrete-quantity.ts
    │   ├── reinforcement-quantity.ts
    │   ├── formwork-quantity.ts
    │   └── extraction.ts
    └── tests/
```

---

### 9.3 Drawing Engine مفقود

```
packages/drawing-engine/
├── src/
│   ├── index.ts
│   ├── svg/
│   │   ├── svg-generator.ts
│   │   ├── svg-templates.ts
│   │   └── svg-renderer.ts
│   ├── cad/
│   │   ├── dxf-generator.ts
│   │   └── lisp-generator.ts
│   ├── canvas/
│   │   ├── drawing-canvas.tsx
│   │   └── tools/
│   └── layers/
│       ├── layer-manager.ts
│       └── layer-renderer.ts
├── templates/
│   ├── beam.dxf
│   ├── slab.dxf
│   └── column.dxf
└── tests/
```

---

## 🧪 مشاكل Testing

### 10.1 مفيش Tests إطلاقاً

**المشكلة:** لا يوجد:
- ❌ Unit tests
- ❌ Integration tests
- ❌ E2E tests

**المطلوب:**
```
__tests__/
├── unit/
│   ├── services/
│   ├── utils/
│   └── engines/
├── integration/
│   ├── api/
│   └── db/
└── e2e/
    ├── chat.spec.ts
    ├── projects.spec.ts
    └── drawings.spec.ts
```

**Setup:**
```typescript
// vitest.config.ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
    },
  },
});
```

---

## 🔒 مشاكل Security

### 11.1 مفيش Security Headers

**المطلوب:**
```typescript
import helmet from 'helmet';

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
    },
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
  },
}));
```

---

### 11.2 SQL Injection Protection

**المشكلة:** Drizzle ORM بيحمي، لكن لازم نتأكد.

---

### 11.3 Input Sanitization

**المشكلة:** ما فيه sanitization للـ user input قبل حفظه.

---

## 📊 مشاكل Performance

### 12.1 مفيش Caching

**المشكلة:** كل request必 hits database.

**الحل:** Redis caching.

---

### 12.2 مفيش Pagination

**المشكلة:** APIs بترجع كل البيانات.

**الحل:**
```typescript
// GET /conversations?page=1&limit=20
router.get("/conversations", async (req, res) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 20;
  const offset = (page - 1) * limit;
  
  const [data] = await db
    .select()
    .from(conversations)
    .limit(limit)
    .offset(offset);
  
  const [total] = await db.select({ count: count() }).from(conversations);
  
  res.json({
    data,
    pagination: {
      page,
      limit,
      total: total.count,
      totalPages: Math.ceil(total.count / limit),
    },
  });
});
```

---

## 🚀 التوصيات والـ Roadmap

### Phase 1: Foundation (الأسبوع 1-2)
- [ ] إعادة هيكلة Monorepo
- [ ] Setup Next.js frontend
- [ ] إضافة authentication
- [ ] Centralized API client
- [ ] Error handling middleware
- [ ] Validation middleware

### Phase 2: Core Features (الأسبوع 3-4)
- [ ] Chat UI كامل
- [ ] Project management UI
- [ ] Image generation UI
- [ ] Drawing upload/analysis
- [ ] State management (Zustand)

### Phase 3: Engineering Core (الأسبوع 5-8)
- [ ] Engineering Rule Engine
- [ ] Reinforcement Calculator
- [ ] Drawing Understanding Engine
- [ ] CAD Parser
- [ ] Template System

### Phase 4: Advanced Features (الأسبوع 9-12)
- [ ] Voice chat
- [ ] Real-time collaboration
- [ ] Export to CAD/LISP
- [ ] BOQ extraction
- [ ] Code compliance checking

---

## 📝 الملفات المرجعية

- `attached_assets/Pasted--Features--1779096308906_1779096308907.txt` - التصور الصحيح للمشروع
- `attached_assets/Pasted-Engineering-Intelligence-System-Engines-PHASE-2--177910_1779100515017.txt` - Architecture التفاصيل

---

## ✅ Checklist للتثبيت

### Backend
- [ ] Express.js setup
- [ ] PostgreSQL + Drizzle
- [ ] Authentication (JWT)
- [ ] Rate limiting
- [ ] CORS configuration
- [ ] Error handling
- [ ] Validation middleware
- [ ] Structured logging
- [ ] Health check endpoint
- [ ] Pagination
- [ ] Redis caching
- [ ] Security headers

### Frontend
- [ ] Next.js setup
- [ ] Tailwind CSS
- [ ] shadcn/ui components
- [ ] React Router
- [ ] Zustand state management
- [ ] TanStack Query
- [ ] API client layer
- [ ] Authentication UI
- [ ] Chat interface
- [ ] Project dashboard
- [ ] Drawing canvas

### Engineering Core
- [ ] Structural engine
- [ ] Reinforcement engine
- [ ] BOQ engine
- [ ] Drawing understanding
- [ ] OCR engine
- [ ] CAD parser
- [ ] Template system

### Testing
- [ ] Vitest setup
- [ ] Unit tests
- [ ] Integration tests
- [ ] E2E tests (Playwright)

---

> **ملاحظة:** هذا التقرير يتضمن كل المشاكل الملاحظة أثناء المراجعة. يُنصح بمراجعة كل نقطة وبداية العمل على Phase 1 قبل إضافة أي ميزات جديدة.