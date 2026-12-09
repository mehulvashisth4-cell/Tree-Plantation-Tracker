import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import {
  CARE_ACTIONS,
  TREE_STATUSES,
  USER_ROLES,
  buildDashboardSummary,
  buildMockCareSuggestions,
  buildSurvivalAnalytics,
  commitDatabase,
  enrichTreeRecord,
  enrichVisitRecord,
  getDatabase,
  getRolePermissions,
  getTodayIso,
  hashPassword,
  toPublicUser,
  verifyPassword,
} from './server/store.ts';
import type {
  AuthUser,
  CareAction,
  TreeCareSuggestion,
  TreeStatus,
  UserRole,
} from './src/types/models.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Session signing secret: process.env.SESSION_SECRET with secure ephemeral fallback
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

interface SessionPayload {
  userId: number;
  email: string;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
}

function createSessionToken(user: AuthUser): string {
  const payload: SessionPayload = {
    userId: user.id,
    email: user.email,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (!parsed || typeof parsed.userId !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function resolveBearerUser(req: Request): AuthUser | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token);
  if (!payload) return null;

  const db = getDatabase();
  const user = db.users.find((u) => u.id === payload.userId);
  return user ? toPublicUser(user) : null;
}

function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const user = resolveBearerUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.authUser = user;
  next();
}

function requireRoles(allowed: UserRole[]) {
  return (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): void => {
    const user = req.authUser;
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowed.includes(user.role)) {
      res.status(403).json({
        error: `Access denied. Your role (${user.role}) does not have permission for this action.`,
      });
      return;
    }
    next();
  };
}

function validateSafeImageDataUrl(input: unknown): string | null {
  if (input === null || input === undefined || input === '') return null;
  if (typeof input !== 'string') {
    throw new Error('Invalid image payload.');
  }
  // Allow only raster base64 images (JPEG, PNG, WebP) up to ~6 MB encoded
  const allowedPattern = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;
  if (!allowedPattern.test(input)) {
    throw new Error(
      'Uploaded photographs must be valid JPG, PNG, or WebP images.'
    );
  }
  if (input.length > 7_500_000) {
    throw new Error('Photograph exceeds the 5 MB upload size limit.');
  }
  return input;
}

function isValidIsoDate(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);
}

function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key.length > 12 && !key.includes('MY_GEMINI_API_KEY'));
}

async function generateGeminiTreeAdvice(
  tree: ReturnType<typeof enrichTreeRecord>,
  visits: ReturnType<typeof enrichVisitRecord>[]
): Promise<TreeCareSuggestion> {
  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const historySummary = visits
    .slice(0, 6)
    .map(
      (v) =>
        `- ${v.date}: ${v.action} (${v.schedule_status}) by ${v.volunteer_name} — ${v.note}`
    )
    .join('\n');

  const prompt = [
    `Provide practical, concise campus horticulture care guidance for this tree at GLA University, Mathura (North India semi-arid climate):`,
    `Tree Tag: ${tree.tag}`,
    `Species: ${tree.species}`,
    `Location: ${tree.location}`,
    `Planted On: ${tree.planted_on} (${tree.ageDays} days old)`,
    `Current Health Status: ${tree.status}`,
    `Active Risk Flags: ${tree.alertLabels.length > 0 ? tree.alertLabels.join('; ') : 'None'}`,
    `Recent Care History:\n${historySummary || 'No care visits recorded yet.'}`,
    `Keep all advice actionable, concise (1-2 sentences per item), and accurate for campus groundskeepers and student eco-club volunteers.`,
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are an urban forestry and campus horticulture specialist assisting a college tree survival program. Return strictly valid JSON matching the requested schema.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          speciesProfile: { type: Type.STRING },
          wateringAdvice: { type: Type.STRING },
          careTips: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          inspectionReminders: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          stressSigns: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          recommendedAction: { type: Type.STRING },
          recommendedNote: { type: Type.STRING },
          urgencyLabel: { type: Type.STRING },
        },
        required: [
          'speciesProfile',
          'wateringAdvice',
          'careTips',
          'inspectionReminders',
          'stressSigns',
          'recommendedAction',
          'recommendedNote',
          'urgencyLabel',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text || '{}').trim()) as Partial<TreeCareSuggestion>;
  const safeAction: CareAction = CARE_ACTIONS.includes(
    parsed.recommendedAction as CareAction
  )
    ? (parsed.recommendedAction as CareAction)
    : 'Health Inspection';

  return {
    source: 'gemini',
    sourceLabel: 'AI-Generated Horticulture Guidance (Gemini)',
    speciesProfile:
      parsed.speciesProfile ||
      'Native campus tree monitored for long-term survival.',
    wateringAdvice:
      parsed.wateringAdvice ||
      'Deep root-zone watering adapted to local soil moisture.',
    careTips: Array.isArray(parsed.careTips) ? parsed.careTips.slice(0, 4) : [],
    inspectionReminders: Array.isArray(parsed.inspectionReminders)
      ? parsed.inspectionReminders.slice(0, 4)
      : [],
    stressSigns: Array.isArray(parsed.stressSigns)
      ? parsed.stressSigns.slice(0, 4)
      : [],
    recommendedAction: safeAction,
    recommendedNote:
      parsed.recommendedNote ||
      `Recommended ${safeAction} follow-up for ${tree.tag}.`,
    urgencyLabel: parsed.urgencyLabel || 'Recommended Care Plan',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Ensure DB is initialized on boot
  getDatabase();

  // ==========================================================================
  // Public Health & QR Tree Passport Routes
  // ==========================================================================

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: isGeminiConfigured(),
      reportingDate: getTodayIso(),
    });
  });

  // Public read-only Digital Tree Passport endpoint (works directly when scanning QR code)
  app.get('/api/public/passport/:tag', (req, res) => {
    const rawTag = String(req.params.tag || '').trim();
    if (!rawTag) {
      res.status(400).json({ error: 'Tree Tag ID is required.' });
      return;
    }
    const db = getDatabase();
    const tree = db.trees.find(
      (t) => t.tag.toLowerCase() === rawTag.toLowerCase()
    );
    if (!tree) {
      res.status(404).json({
        error: `No Digital Tree Passport found for tag "${rawTag}".`,
      });
      return;
    }

    const enrichedTree = enrichTreeRecord(tree, db);
    const visits = db.care_visits
      .filter((v) => v.tree_id === tree.id)
      .map((v) => enrichVisitRecord(v, db))
      .sort((a, b) => (a.date < b.date ? 1 : -1));

    res.json({
      tree: enrichedTree,
      visits,
      reportingDate: getTodayIso(),
    });
  });

  // ==========================================================================
  // Authentication & Session Routes
  // ==========================================================================

  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email || '')
      .trim()
      .toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const db = getDatabase();
    const account = db.users.find((u) => u.email.toLowerCase() === email);
    if (
      !account ||
      !verifyPassword(password, account.passwordSalt, account.passwordHash)
    ) {
      res.status(401).json({
        error: 'Invalid email or password. Please check your credentials.',
      });
      return;
    }

    const publicUser = toPublicUser(account);
    const token = createSessionToken(publicUser);
    res.json({
      user: publicUser,
      permissions: getRolePermissions(publicUser.role),
      token,
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '')
      .trim()
      .toLowerCase();
    const password = String(req.body?.password || '');
    const department =
      String(req.body?.department || '').trim() || 'Campus Green Initiative';
    const requestedRole = String(req.body?.role || 'Eco-club Volunteer');

    // Public self-registration only permits Eco-club Volunteer or Campus Gardener;
    // Administrator role must be granted by an existing Administrator.
    const safeRole: UserRole =
      requestedRole === 'Campus Gardener'
        ? 'Campus Gardener'
        : 'Eco-club Volunteer';

    if (!name) {
      res.status(400).json({ error: 'Please enter your full name.' });
      return;
    }
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Please enter a valid campus email address.' });
      return;
    }
    if (password.length < 6) {
      res
        .status(400)
        .json({ error: 'Password must be at least 6 characters long.' });
      return;
    }

    const db = getDatabase();
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({
        error: 'An account with this email already exists. Please sign in.',
      });
      return;
    }

    const nextId = db.users.reduce((max, u) => Math.max(max, u.id), 0) + 1;
    const creds = hashPassword(password);
    const newUser = {
      id: nextId,
      name,
      email,
      passwordSalt: creds.salt,
      passwordHash: creds.hash,
      role: safeRole,
      department,
    };

    const nextVolId =
      db.volunteers.reduce((max, v) => Math.max(max, v.id), 0) + 1;
    const volunteers = db.volunteers.some(
      (v) => v.name.toLowerCase() === name.toLowerCase()
    )
      ? db.volunteers
      : [...db.volunteers, { id: nextVolId, name, role: safeRole }];

    commitDatabase({
      ...db,
      users: [...db.users, newUser],
      volunteers,
    });

    const publicUser = toPublicUser(newUser);
    const token = createSessionToken(publicUser);
    res.status(201).json({
      user: publicUser,
      permissions: getRolePermissions(publicUser.role),
      token,
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    res.json({
      user,
      permissions: getRolePermissions(user.role),
    });
  });

  // ==========================================================================
  // Dashboard & Survival Analytics Routes (Authenticated Read)
  // ==========================================================================

  app.get('/api/dashboard', requireAuth, (_req, res) => {
    const db = getDatabase();
    res.json(buildDashboardSummary(db));
  });

  app.get('/api/analytics', requireAuth, (_req, res) => {
    const db = getDatabase();
    res.json(buildSurvivalAnalytics(db));
  });

  // ==========================================================================
  // Trees CRUD Routes (Strict Server-Side RBAC)
  // ==========================================================================

  app.get('/api/trees', requireAuth, (_req, res) => {
    const db = getDatabase();
    const list = db.trees
      .map((t) => enrichTreeRecord(t, db))
      .sort((a, b) => (a.planted_on < b.planted_on ? 1 : -1));
    res.json(list);
  });

  app.get('/api/trees/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid tree ID.' });
      return;
    }
    const db = getDatabase();
    const tree = db.trees.find((t) => t.id === id);
    if (!tree) {
      res.status(404).json({ error: 'Tree record not found.' });
      return;
    }
    const visits = db.care_visits
      .filter((v) => v.tree_id === tree.id)
      .map((v) => enrichVisitRecord(v, db))
      .sort((a, b) => (a.date < b.date ? 1 : -1));

    res.json({
      tree: enrichTreeRecord(tree, db),
      visits,
    });
  });

  // Only Administrator can register new trees in the official register
  app.post(
    '/api/trees',
    requireAuth,
    requireRoles(['Administrator']),
    (req: AuthenticatedRequest, res) => {
      const cleanTag = String(req.body?.tag || '').trim();
      const species = String(req.body?.species || '').trim();
      const location = String(req.body?.location || '').trim();
      const plantedOn = String(req.body?.planted_on || getTodayIso()).trim();
      const status = String(req.body?.status || 'Healthy') as TreeStatus;
      const photoCaption = String(req.body?.photoCaption || '').trim();

      if (!cleanTag) {
        res.status(400).json({ error: 'Tree Tag ID is required.' });
        return;
      }
      if (!species) {
        res.status(400).json({ error: 'Tree species is required.' });
        return;
      }
      if (!location) {
        res.status(400).json({ error: 'Campus location is required.' });
        return;
      }
      if (!isValidIsoDate(plantedOn) || plantedOn > getTodayIso()) {
        res.status(400).json({
          error: 'Please provide a valid plantation date (not in the future).',
        });
        return;
      }
      if (!TREE_STATUSES.includes(status)) {
        res.status(400).json({ error: 'Invalid tree health status.' });
        return;
      }

      let safePhoto: string | null = null;
      try {
        safePhoto = validateSafeImageDataUrl(req.body?.photoDataUrl);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Invalid photo upload.',
        });
        return;
      }

      const db = getDatabase();
      const duplicate = db.trees.find(
        (t) => t.tag.toLowerCase() === cleanTag.toLowerCase()
      );
      if (duplicate) {
        res.status(409).json({
          error: `Tag ${cleanTag} already exists. Please use a unique tag.`,
        });
        return;
      }

      const nextId = db.trees.reduce((m, t) => Math.max(m, t.id), 0) + 1;
      const newTree = {
        id: nextId,
        tag: cleanTag,
        species,
        location,
        planted_on: plantedOn,
        status,
      };

      const nextPhotoId =
        db.photos.reduce((m, p) => Math.max(m, p.id || 0), 0) + 1;
      const nextPhotos = safePhoto
        ? [
            ...db.photos,
            {
              id: nextPhotoId,
              tree_id: nextId,
              date: plantedOn,
              path: safePhoto,
              caption:
                photoCaption || 'Initial plantation registration photograph',
              status_at_date: status,
              uploaded_by: req.authUser!.name,
            },
          ]
        : db.photos;

      const nextHistoryId =
        db.health_history.reduce((m, h) => Math.max(m, h.id), 0) + 1;
      const nextHistory = [
        ...db.health_history,
        {
          id: nextHistoryId,
          tree_id: nextId,
          previous_status: null,
          new_status: status,
          date: plantedOn,
          recorded_by: req.authUser!.name,
          note: `Registered at ${location} with initial status ${status}.`,
        },
      ];

      const nextDb = {
        ...db,
        trees: [...db.trees, newTree],
        photos: nextPhotos,
        health_history: nextHistory,
      };

      commitDatabase(nextDb);
      res.status(201).json(enrichTreeRecord(newTree, nextDb));
    }
  );

  // Administrator can update all fields; Campus Gardener can update health status & upload growth photos
  app.patch(
    '/api/trees/:id',
    requireAuth,
    requireRoles(['Administrator', 'Campus Gardener']),
    (req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'Invalid tree ID.' });
        return;
      }

      const db = getDatabase();
      const existing = db.trees.find((t) => t.id === id);
      if (!existing) {
        res.status(404).json({ error: 'Tree record not found.' });
        return;
      }

      const user = req.authUser!;
      const isAdmin = user.role === 'Administrator';

      // Enforce field-level RBAC: Campus Gardener cannot rename/move/alter registration metadata
      if (
        !isAdmin &&
        ((req.body?.tag !== undefined &&
          String(req.body.tag).trim() !== existing.tag) ||
          (req.body?.species !== undefined &&
            String(req.body.species).trim() !== existing.species) ||
          (req.body?.location !== undefined &&
            String(req.body.location).trim() !== existing.location) ||
          (req.body?.planted_on !== undefined &&
            String(req.body.planted_on).trim() !== existing.planted_on))
      ) {
        res.status(403).json({
          error:
            'Campus Gardeners can update health status and growth photos, but only Administrators can edit tree registration metadata.',
        });
        return;
      }

      const nextTag = isAdmin
        ? String(req.body?.tag ?? existing.tag).trim()
        : existing.tag;
      const nextSpecies = isAdmin
        ? String(req.body?.species ?? existing.species).trim()
        : existing.species;
      const nextLocation = isAdmin
        ? String(req.body?.location ?? existing.location).trim()
        : existing.location;
      const nextPlantedOn = isAdmin
        ? String(req.body?.planted_on ?? existing.planted_on).trim()
        : existing.planted_on;
      const nextStatus = (req.body?.status ?? existing.status) as TreeStatus;
      const healthNote = String(req.body?.healthNote || '').trim();
      const photoCaption = String(req.body?.photoCaption || '').trim();

      if (!nextTag || !nextSpecies || !nextLocation || !isValidIsoDate(nextPlantedOn)) {
        res.status(400).json({
          error: 'Tag, species, location, and valid plantation date are required.',
        });
        return;
      }
      if (!TREE_STATUSES.includes(nextStatus)) {
        res.status(400).json({ error: 'Invalid tree health status.' });
        return;
      }

      const duplicate = db.trees.find(
        (t) => t.id !== id && t.tag.toLowerCase() === nextTag.toLowerCase()
      );
      if (duplicate) {
        res.status(409).json({
          error: `Tag ${nextTag} already exists. Please use a unique tag.`,
        });
        return;
      }

      let safePhoto: string | null = null;
      try {
        safePhoto = validateSafeImageDataUrl(req.body?.photoDataUrl);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Invalid photo upload.',
        });
        return;
      }

      const updatedTree = {
        ...existing,
        tag: nextTag,
        species: nextSpecies,
        location: nextLocation,
        planted_on: nextPlantedOn,
        status: nextStatus,
      };

      const nextPhotoId =
        db.photos.reduce((m, p) => Math.max(m, p.id || 0), 0) + 1;
      const nextPhotos = safePhoto
        ? [
            ...db.photos,
            {
              id: nextPhotoId,
              tree_id: id,
              date: getTodayIso(),
              path: safePhoto,
              caption:
                photoCaption ||
                healthNote ||
                `Inspection photograph (${nextStatus})`,
              status_at_date: nextStatus,
              uploaded_by: user.name,
            },
          ]
        : db.photos;

      let nextHistory = db.health_history;
      if (nextStatus !== existing.status) {
        const nextHistoryId =
          db.health_history.reduce((m, h) => Math.max(m, h.id), 0) + 1;
        nextHistory = [
          ...db.health_history,
          {
            id: nextHistoryId,
            tree_id: id,
            previous_status: existing.status,
            new_status: nextStatus,
            date: getTodayIso(),
            recorded_by: user.name,
            note:
              healthNote ||
              `Health condition updated from ${existing.status} to ${nextStatus} following inspection.`,
          },
        ];
      }

      const nextDb = {
        ...db,
        trees: db.trees.map((t) => (t.id === id ? updatedTree : t)),
        photos: nextPhotos,
        health_history: nextHistory,
      };

      commitDatabase(nextDb);
      res.json(enrichTreeRecord(updatedTree, nextDb));
    }
  );

  // Only Administrator can delete a tree record
  app.delete(
    '/api/trees/:id',
    requireAuth,
    requireRoles(['Administrator']),
    (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'Invalid tree ID.' });
        return;
      }
      const db = getDatabase();
      if (!db.trees.some((t) => t.id === id)) {
        res.status(404).json({ error: 'Tree record not found.' });
        return;
      }

      commitDatabase({
        ...db,
        trees: db.trees.filter((t) => t.id !== id),
        care_visits: db.care_visits.filter((v) => v.tree_id !== id),
        photos: db.photos.filter((p) => p.tree_id !== id),
        health_history: db.health_history.filter((h) => h.tree_id !== id),
      });

      res.json({ deleted: true, id });
    }
  );

  // ==========================================================================
  // Care Visits & Volunteers Routes (All Roles Can Log Visits; Admin/Gardener Complete)
  // ==========================================================================

  app.get('/api/care-visits', requireAuth, (_req, res) => {
    const db = getDatabase();
    const list = db.care_visits
      .map((v) => enrichVisitRecord(v, db))
      .sort((a, b) => (a.date < b.date ? 1 : -1));
    res.json(list);
  });

  app.get('/api/volunteers', requireAuth, (_req, res) => {
    const db = getDatabase();
    res.json(db.volunteers);
  });

  app.post(
    '/api/care-visits',
    requireAuth,
    requireRoles(['Administrator', 'Campus Gardener', 'Eco-club Volunteer']),
    (req: AuthenticatedRequest, res) => {
      const treeId = Number(req.body?.tree_id);
      const date = String(req.body?.date || getTodayIso()).trim();
      const action = String(req.body?.action || '') as CareAction;
      const volunteerName =
        String(req.body?.volunteerName || '').trim() || req.authUser!.name;
      const note = String(req.body?.note || '').trim();
      const markCompleted = Boolean(req.body?.markCompleted);

      if (!Number.isInteger(treeId)) {
        res.status(400).json({ error: 'Please select a valid tree.' });
        return;
      }
      if (!isValidIsoDate(date)) {
        res.status(400).json({ error: 'Please select a valid activity date.' });
        return;
      }
      if (!CARE_ACTIONS.includes(action)) {
        res.status(400).json({ error: 'Please choose a valid care activity.' });
        return;
      }
      if (!note) {
        res.status(400).json({ error: 'Please enter care activity notes.' });
        return;
      }

      let safePhoto: string | null = null;
      try {
        safePhoto = validateSafeImageDataUrl(req.body?.photoDataUrl);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Invalid photo upload.',
        });
        return;
      }

      const db = getDatabase();
      const tree = db.trees.find((t) => t.id === treeId);
      if (!tree) {
        res.status(404).json({ error: 'Selected tree does not exist.' });
        return;
      }

      let volunteer = db.volunteers.find(
        (v) => v.name.toLowerCase() === volunteerName.toLowerCase()
      );
      let nextVolunteers = db.volunteers;
      if (!volunteer) {
        const nextVolId =
          db.volunteers.reduce((m, v) => Math.max(m, v.id), 0) + 1;
        volunteer = {
          id: nextVolId,
          name: volunteerName,
          role: req.authUser!.role,
        };
        nextVolunteers = [...db.volunteers, volunteer];
      }

      const nextVisitId =
        db.care_visits.reduce((m, v) => Math.max(m, v.id), 0) + 1;
      const newVisit = {
        id: nextVisitId,
        tree_id: treeId,
        volunteer_id: volunteer.id,
        date,
        action,
        note,
        photo_path: safePhoto,
        completed: markCompleted,
      };

      // If a photograph was attached to the care visit, also record it on the Tree Growth Timeline
      const nextPhotoId =
        db.photos.reduce((m, p) => Math.max(m, p.id || 0), 0) + 1;
      const nextPhotos = safePhoto
        ? [
            ...db.photos,
            {
              id: nextPhotoId,
              tree_id: treeId,
              date,
              path: safePhoto,
              caption: `${action}: ${note.slice(0, 110)}`,
              status_at_date: tree.status,
              uploaded_by: volunteer.name,
            },
          ]
        : db.photos;

      const nextDb = {
        ...db,
        volunteers: nextVolunteers,
        care_visits: [...db.care_visits, newVisit],
        photos: nextPhotos,
      };

      commitDatabase(nextDb);
      res.status(201).json(enrichVisitRecord(newVisit, nextDb));
    }
  );

  // Only Administrator and Campus Gardener can mark scheduled tasks as completed
  app.patch(
    '/api/care-visits/:id/complete',
    requireAuth,
    requireRoles(['Administrator', 'Campus Gardener']),
    (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'Invalid care visit ID.' });
        return;
      }

      const db = getDatabase();
      const target = db.care_visits.find((v) => v.id === id);
      if (!target) {
        res.status(404).json({ error: 'Care visit record not found.' });
        return;
      }

      const updated = { ...target, completed: true };
      const nextDb = {
        ...db,
        care_visits: db.care_visits.map((v) => (v.id === id ? updated : v)),
      };
      commitDatabase(nextDb);
      res.json(enrichVisitRecord(updated, nextDb));
    }
  );

  // ==========================================================================
  // Administrator User & Role Management Routes (Admin Only)
  // ==========================================================================

  app.get(
    '/api/users',
    requireAuth,
    requireRoles(['Administrator']),
    (_req, res) => {
      const db = getDatabase();
      res.json(db.users.map(toPublicUser));
    }
  );

  app.patch(
    '/api/users/:id/role',
    requireAuth,
    requireRoles(['Administrator']),
    (req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      const nextRole = String(req.body?.role || '') as UserRole;

      if (!Number.isInteger(id) || !USER_ROLES.includes(nextRole)) {
        res.status(400).json({ error: 'Invalid user ID or role.' });
        return;
      }

      const db = getDatabase();
      const target = db.users.find((u) => u.id === id);
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      // Prevent removing the last Administrator
      const adminCount = db.users.filter((u) => u.role === 'Administrator').length;
      if (
        target.role === 'Administrator' &&
        nextRole !== 'Administrator' &&
        adminCount <= 1
      ) {
        res.status(400).json({
          error: 'At least one Administrator account must remain active.',
        });
        return;
      }

      const updated = { ...target, role: nextRole };
      const nextDb = {
        ...db,
        users: db.users.map((u) => (u.id === id ? updated : u)),
      };
      commitDatabase(nextDb);
      res.json(toPublicUser(updated));
    }
  );

  // ==========================================================================
  // Tree Care Assistant Route (Real Gemini API if Configured, Else Clear Mock)
  // ==========================================================================

  app.post('/api/assistant/suggest', requireAuth, async (req, res) => {
    const treeId = Number(req.body?.tree_id);
    if (!Number.isInteger(treeId)) {
      res.status(400).json({ error: 'Please select a valid tree.' });
      return;
    }

    const db = getDatabase();
    const rawTree = db.trees.find((t) => t.id === treeId);
    if (!rawTree) {
      res.status(404).json({ error: 'Selected tree not found.' });
      return;
    }

    const tree = enrichTreeRecord(rawTree, db);
    const visits = db.care_visits
      .filter((v) => v.tree_id === tree.id)
      .map((v) => enrichVisitRecord(v, db))
      .sort((a, b) => (a.date < b.date ? 1 : -1));

    if (!isGeminiConfigured()) {
      res.json(buildMockCareSuggestions(tree, visits));
      return;
    }

    try {
      const aiSuggestion = await generateGeminiTreeAdvice(tree, visits);
      res.json(aiSuggestion);
    } catch (err) {
      // Surface API failure cleanly without disguising mock output as AI
      const fallback = buildMockCareSuggestions(tree, visits);
      res.json({
        ...fallback,
        sourceLabel:
          'Tree Care Assistant (Demo – mock fallback; live AI temporarily unavailable)',
        aiError:
          err instanceof Error ? err.message : 'Live AI service unavailable.',
      });
    }
  });

  // ==========================================================================
  // Frontend Serving (Vite Middleware in Dev, Static dist/ in Prod)
  // ==========================================================================

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Tree Plantation Tracker server running on http://0.0.0.0:${PORT} (${IS_PROD ? 'production' : 'development'})`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
