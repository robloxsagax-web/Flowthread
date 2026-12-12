import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sendAiError(res: Response, error: unknown): void {
  const message = error instanceof Error ? error.message : 'AI service request failed';
  const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
  res.status(status).json({ error: message });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'flowthread-api' });
  });

  // 1. AI Project Brief & Budget Generator
  app.post('/api/ai/project-details', async (req: Request, res: Response) => {
    try {
      const brief = clampString(req.body?.brief, 1500);
      const categoryHint = clampString(req.body?.category, 100);
      if (brief.length < 4) {
        res.status(400).json({ error: 'Please enter a short project idea first.' });
        return;
      }

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Draft a crisp freelance project post based on this brief: "${brief}". Preferred category hint: "${categoryHint || 'auto-detect'}". Return a clear title, a structured 2-3 sentence scope description with deliverables, a realistic USD budget integer, suggested deadline in days (integer between 3 and 60), and the best matching category from: Web Development, Mobile Apps, UI/UX Design, Graphic Design, Content Writing, SEO & Marketing, Video Editing, AI & Automation, Data Analytics, Other.`,
        config: {
          systemInstruction: 'You are a pragmatic technical project scoping assistant for FlowThread. Keep output concise, concrete, and realistic.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              suggestedBudget: { type: Type.INTEGER },
              suggestedDeadlineDays: { type: Type.INTEGER },
              category: { type: Type.STRING },
            },
            required: ['title', 'description', 'suggestedBudget', 'suggestedDeadlineDays', 'category'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (error) {
      sendAiError(res, error);
    }
  });

  // 2. AI Freelancer Recommendations for Clients
  app.post('/api/ai/recommend-freelancers', async (req: Request, res: Response) => {
    try {
      const project = req.body?.project;
      const freelancers = Array.isArray(req.body?.freelancers) ? req.body.freelancers.slice(0, 25) : [];
      if (!project || typeof project.title !== 'string') {
        res.status(400).json({ error: 'Invalid project payload.' });
        return;
      }
      if (freelancers.length === 0) {
        res.json({ recommendations: [] });
        return;
      }

      const sanitizedFreelancers = freelancers.map((f: Record<string, unknown>) => ({
        uid: clampString(f.uid, 128),
        displayName: clampString(f.displayName, 120),
        skills: Array.isArray(f.skills) ? f.skills.slice(0, 10).map((s) => clampString(s, 60)) : [],
        bio: clampString(f.bio, 400),
        rating: typeof f.rating === 'number' ? f.rating : 0,
        ratingCount: typeof f.ratingCount === 'number' ? f.ratingCount : 0,
        location: clampString(f.location, 80),
      }));

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Evaluate these freelancers for the client project and rank the top 3 matches.\n\nProject:\nTitle: ${clampString(project.title, 200)}\nCategory: ${clampString(project.category, 80)}\nBudget: $${Number(project.budget) || 0}\nDescription: ${clampString(project.description, 1500)}\n\nFreelancers:\n${JSON.stringify(sanitizedFreelancers)}`,
        config: {
          systemInstruction: 'Return up to 3 top matching freelancers sorted descending by matchScore (0-100). Provide a specific 1-sentence reason referencing their skills and bio.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    uid: { type: Type.STRING },
                    displayName: { type: Type.STRING },
                    matchScore: { type: Type.INTEGER },
                    reason: { type: Type.STRING },
                  },
                  required: ['uid', 'displayName', 'matchScore', 'reason'],
                },
              },
            },
            required: ['recommendations'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{"recommendations":[]}').trim());
      res.json(parsed);
    } catch (error) {
      sendAiError(res, error);
    }
  });

  // 3. AI Freelancer-Project Match Score Badge
  app.post('/api/ai/match-project', async (req: Request, res: Response) => {
    try {
      const project = req.body?.project;
      const freelancer = req.body?.freelancer;
      if (!project || !freelancer) {
        res.status(400).json({ error: 'Project and freelancer profile are required.' });
        return;
      }

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Score compatibility (0-100) between this freelancer and project.\n\nProject: ${clampString(project.title, 200)} | Category: ${clampString(project.category, 80)} | Budget: $${Number(project.budget) || 0} | Description: ${clampString(project.description, 1200)}\n\nFreelancer: Skills: ${JSON.stringify(Array.isArray(freelancer.skills) ? freelancer.skills.slice(0, 10) : [])} | Bio: ${clampString(freelancer.bio, 500)} | Rating: ${Number(freelancer.rating) || 0}`,
        config: {
          systemInstruction: 'Provide an honest 0-100 compatibility score and a crisp 1-sentence explanation for the freelancer.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              matchScore: { type: Type.INTEGER },
              explanation: { type: Type.STRING },
            },
            required: ['matchScore', 'explanation'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{"matchScore":50,"explanation":""}').trim());
      res.json(parsed);
    } catch (error) {
      sendAiError(res, error);
    }
  });

  // 4. AI Chat-to-Task Detection & @flow ai Command Assistant
  app.post('/api/ai/chat-command', async (req: Request, res: Response) => {
    try {
      const message = clampString(req.body?.message, 2000);
      const mode = req.body?.mode === 'detect' ? 'detect' : 'command';
      const recentMessages = Array.isArray(req.body?.recentMessages) ? req.body.recentMessages.slice(-8) : [];

      if (!message) {
        res.status(400).json({ error: 'Message is required.' });
        return;
      }

      const contextText = recentMessages
        .map((m: Record<string, unknown>) => `${clampString(m.senderName, 60)}: ${clampString(m.text, 400)}`)
        .join('\n');

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Mode: ${mode}\nRecent conversation:\n${contextText}\n\nLatest message:\n${message}`,
        config: {
          systemInstruction: `You are Flow AI inside FlowThread's Chat-to-Task Engine.
If mode is "detect", determine whether the latest message describes a concrete freelance task/milestone (deliverable + optional price/deadline).
If mode is "command" (user invoked @flow ai or hi flow ai), either draft a structured milestone task if deliverable, price, and deadline are clear, OR set needsMoreInfo=true and ask clearly in "reply" for any missing price ($) or deadline date.
Return valid JSON matching the schema. Keep price as a number (0 if unspecified) and deadline in YYYY-MM-DD or short clear string if provided.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              hasTaskIntent: { type: Type.BOOLEAN },
              needsMoreInfo: { type: Type.BOOLEAN },
              reply: { type: Type.STRING },
              taskDraft: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  price: { type: Type.NUMBER },
                  deadline: { type: Type.STRING },
                },
                required: ['title', 'description', 'price', 'deadline'],
              },
            },
            required: ['hasTaskIntent', 'needsMoreInfo', 'reply'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (error) {
      sendAiError(res, error);
    }
  });

  // 5. AI Real-Time Chat Sentiment Analysis
  app.post('/api/ai/chat-sentiment', async (req: Request, res: Response) => {
    try {
      const messages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-12) : [];
      if (messages.length === 0) {
        res.json({ status: 'calm', label: 'Calm collaboration', suggestion: 'Conversation tone is constructive.' });
        return;
      }

      const transcript = messages
        .map((m: Record<string, unknown>) => `[${clampString(m.senderRole, 20)}] ${clampString(m.senderName, 60)}: ${clampString(m.text, 500)}`)
        .join('\n');

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Analyze the tone of this recent client-freelancer chat transcript:\n${transcript}`,
        config: {
          systemInstruction: 'Classify overall collaboration tone as "calm", "tense", or "conflict". Provide a short status label (2-4 words) and a practical 1-sentence de-escalation or communication suggestion.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              status: { type: Type.STRING },
              label: { type: Type.STRING },
              suggestion: { type: Type.STRING },
            },
            required: ['status', 'label', 'suggestion'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const normalizedStatus = parsed.status === 'conflict' || parsed.status === 'tense' ? parsed.status : 'calm';
      res.json({
        status: normalizedStatus,
        label: clampString(parsed.label, 50) || 'Calm collaboration',
        suggestion: clampString(parsed.suggestion, 300) || 'Tone is constructive.',
      });
    } catch (error) {
      sendAiError(res, error);
    }
  });

  // 6. AI Freelance Contract / Agreement Generator
  app.post('/api/ai/generate-contract', async (req: Request, res: Response) => {
    try {
      const task = req.body?.task;
      const clientName = clampString(req.body?.clientName, 100) || 'Client';
      const freelancerName = clampString(req.body?.freelancerName, 100) || 'Freelancer';
      if (!task || typeof task.title !== 'string') {
        res.status(400).json({ error: 'Task details are required.' });
        return;
      }

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Generate a plain-English freelance milestone agreement.\nClient: ${clientName}\nFreelancer: ${freelancerName}\nMilestone Title: ${clampString(task.title, 200)}\nScope: ${clampString(task.description, 1500)}\nAgreed Fee: $${Number(task.price) || 0} USD\nPayment Method: ${clampString(task.paymentMethod, 60) || 'Peer-to-peer manual payment'}\nDeadline: ${clampString(task.deadline, 60) || 'As agreed'}\n\nInclude sections: 1. Parties, 2. Scope of Work, 3. Deadline & Deliverables, 4. Payment Terms ($0 FlowThread platform fee), 5. Intellectual Property & Revisions, 6. Dispute Resolution, and Signature lines.`,
        config: {
          systemInstruction: 'Write a clear, fair, plain-English freelance agreement formatted cleanly with headings and signature lines. Do not use markdown code fences.',
        },
      });

      res.json({ contractText: (response.text ?? '').trim() });
    } catch (error) {
      sendAiError(res, error);
    }
  });

  // 7. AI Work Delivery Readiness Checker
  app.post('/api/ai/check-delivery', async (req: Request, res: Response) => {
    try {
      const task = req.body?.task;
      const deliveryUrl = clampString(req.body?.deliveryUrl, 500);
      const deliveryNotes = clampString(req.body?.deliveryNotes, 2000);

      if (!task || !deliveryUrl) {
        res.status(400).json({ error: 'Task details and delivery URL are required.' });
        return;
      }

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Evaluate whether this delivery submission is ready for client review.\n\nMilestone: ${clampString(task.title, 200)}\nRequirements: ${clampString(task.description, 1500)}\nDelivery URL: ${deliveryUrl}\nFreelancer Notes: ${deliveryNotes || '(No notes provided)'}`,
        config: {
          systemInstruction: 'Score delivery readiness from 0 to 100 (threshold 70 = approved). Evaluate clarity of notes, alignment with requirements, and link plausibility. Provide a crisp summary and 2-3 actionable suggestions.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              readinessScore: { type: Type.INTEGER },
              approved: { type: Type.BOOLEAN },
              summary: { type: Type.STRING },
              suggestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['readinessScore', 'approved', 'summary', 'suggestions'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const score = Math.max(0, Math.min(100, Number(parsed.readinessScore) || 0));
      res.json({
        readinessScore: score,
        approved: score >= 70,
        summary: clampString(parsed.summary, 400),
        suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions.slice(0, 4).map((s: unknown) => clampString(s, 200)) : [],
      });
    } catch (error) {
      sendAiError(res, error);
    }
  });

  // 8. AI Dispute Mediation & Resolution Advisor (Admin)
  app.post('/api/ai/dispute-resolution', async (req: Request, res: Response) => {
    try {
      const task = req.body?.task;
      const messages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-25) : [];
      if (!task) {
        res.status(400).json({ error: 'Task data is required.' });
        return;
      }

      const chatLog = messages
        .map((m: Record<string, unknown>) => `[${clampString(m.senderRole, 20)}] ${clampString(m.senderName, 60)}: ${clampString(m.text, 500)}`)
        .join('\n');

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Mediate this freelance milestone dispute.\n\nTask: ${clampString(task.title, 200)}\nDescription: ${clampString(task.description, 1500)}\nAmount: $${Number(task.price) || 0}\nPayment Method: ${clampString(task.paymentMethod, 60)}\nDelivery URL: ${clampString(task.deliveryUrl, 500) || 'None'}\nDelivery Notes: ${clampString(task.deliveryNotes, 800) || 'None'}\n\nRecent Thread Messages:\n${chatLog || 'No messages available.'}`,
        config: {
          systemInstruction: 'Act as a neutral dispute mediator. Summarize the core conflict, provide clear objective reasoning based on scope, delivery proof, and chat context, and choose recommendation from: "pay_freelancer", "refund_client", or "split_or_revise".',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              conflictSummary: { type: Type.STRING },
              reasoning: { type: Type.STRING },
              recommendation: { type: Type.STRING },
              recommendationLabel: { type: Type.STRING },
            },
            required: ['conflictSummary', 'reasoning', 'recommendation', 'recommendationLabel'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (error) {
      sendAiError(res, error);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found' });
        return;
      }
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FlowThread server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FlowThread server:', err);
  process.exit(1);
});
