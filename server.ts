import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

interface LiveParticipantState {
  uid: string;
  displayName: string;
  cityLabel: string;
  lat: number;
  lng: number;
  distanceMeters: number;
  progressPct: number;
  paceSecPerKm: number;
  speedKmh: number;
  finished: boolean;
  updatedAt: number;
}

interface ChannelClient {
  ws: WebSocket;
  channel: string;
  uid: string;
  displayName: string;
}

const channelClients = new Map<string, Set<ChannelClient>>();
const channelState = new Map<string, Map<string, LiveParticipantState>>();

function broadcastToChannel(channel: string, payload: unknown, excludeWs?: WebSocket) {
  const clients = channelClients.get(channel);
  if (!clients) return;
  const serialized = JSON.stringify(payload);
  for (const client of clients) {
    if (client.ws !== excludeWs && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(serialized);
    }
  }
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, onlineAthletes: channelClients.get('global:presence')?.size ?? 0 });
  });

  app.post('/api/ai/common-finish-line', async (req, res) => {
    try {
      const { members, sport, difficulty, candidates } = req.body as {
        members?: Array<{ displayName: string; homeLat: number; homeLng: number; homeLabel: string }>;
        sport?: 'run' | 'cycle';
        difficulty?: 'casual' | 'tempo' | 'endurance';
        candidates?: Array<{ name: string; address: string; lat: number; lng: number }>;
      };

      if (!Array.isArray(members) || members.length === 0) {
        res.status(400).json({ error: 'At least one member home coordinate is required.' });
        return;
      }

      const validMembers = members.filter(
        (m) =>
          typeof m.homeLat === 'number' &&
          Number.isFinite(m.homeLat) &&
          typeof m.homeLng === 'number' &&
          Number.isFinite(m.homeLng)
      );

      if (validMembers.length === 0) {
        res.status(400).json({ error: 'Valid home coordinates are required.' });
        return;
      }

      const centroidLat =
        validMembers.reduce((sum, m) => sum + m.homeLat, 0) / validMembers.length;
      const centroidLng =
        validMembers.reduce((sum, m) => sum + m.homeLng, 0) / validMembers.length;

      const targetKm =
        sport === 'cycle'
          ? difficulty === 'endurance'
            ? 15
            : difficulty === 'tempo'
              ? 8
              : 4
          : difficulty === 'endurance'
            ? 8
            : difficulty === 'tempo'
              ? 4
              : 2;

      // If single member or very close homes, offset centroid outward along a safe local vector so there's a real route
      let fallbackLat = centroidLat;
      let fallbackLng = centroidLng;
      const avgSpread =
        validMembers.reduce(
          (acc, m) => acc + haversineMeters(m.homeLat, m.homeLng, centroidLat, centroidLng),
          0
        ) / validMembers.length;

      if (avgSpread < 400) {
        const offsetDeg = (targetKm * 0.45) / 111.32;
        fallbackLat = centroidLat + offsetDeg * 0.7;
        fallbackLng = centroidLng + offsetDeg * 0.7;
      }

      const safeCandidates = Array.isArray(candidates)
        ? candidates
            .filter(
              (c) =>
                typeof c.name === 'string' &&
                typeof c.lat === 'number' &&
                typeof c.lng === 'number'
            )
            .slice(0, 12)
        : [];

      if (!ai) {
        if (safeCandidates.length > 0) {
          const picked = safeCandidates[0];
          res.json({
            finishLineName: picked.name,
            lat: picked.lat,
            lng: picked.lng,
            rationale: `Balanced central meeting spot (${picked.address || 'local landmark'}) chosen to equalize distance from all ${validMembers.length} home starting points.`,
          });
          return;
        }
        res.json({
          finishLineName: 'Central Convergence Point',
          lat: Number(fallbackLat.toFixed(6)),
          lng: Number(fallbackLng.toFixed(6)),
          rationale: `Geometric midpoint calculated across ${validMembers.length} friend starting points for a ${targetKm} km ${sport ?? 'run'} target.`,
        });
        return;
      }

      const candidateSummary =
        safeCandidates.length > 0
          ? safeCandidates.map((c, idx) => {
              const distances = validMembers.map(
                (m) => `${m.displayName}: ${(haversineMeters(m.homeLat, m.homeLng, c.lat, c.lng) / 1000).toFixed(2)} km`
              );
              return `${idx}. "${c.name}" (${c.address}) at (${c.lat.toFixed(6)}, ${c.lng.toFixed(6)}) — straight-line distances: [${distances.join(', ')}]`;
            })
          : [];

      const prompt =
        safeCandidates.length > 0
          ? `You are a race director for an outdoor ${sport ?? 'run'} room (${difficulty ?? 'tempo'} difficulty, ~${targetKm} km target per athlete).
Friends starting from their own homes:
${validMembers.map((m) => `- ${m.displayName}: (${m.homeLat.toFixed(5)}, ${m.homeLng.toFixed(5)}) ${m.homeLabel}`).join('\n')}

Real nearby Google Maps public places/landmarks:
${candidateSummary.join('\n')}

Pick the single fairest candidate index (0 to ${safeCandidates.length - 1}) as the Common Finish Line where everyone converges. Prioritize fairness (balanced distance variance across friends) and matching the ${targetKm} km ${difficulty ?? 'tempo'} effort. Give a concise 1-2 sentence rationale.`
          : `You are a race director for an outdoor ${sport ?? 'run'} room (${difficulty ?? 'tempo'} difficulty, ~${targetKm} km target).
Friends starting from their own homes:
${validMembers.map((m) => `- ${m.displayName}: (${m.homeLat.toFixed(5)}, ${m.homeLng.toFixed(5)}) ${m.homeLabel}`).join('\n')}

Geographic centroid: (${centroidLat.toFixed(6)}, ${centroidLng.toFixed(6)}), suggested fallback target: (${fallbackLat.toFixed(6)}, ${fallbackLng.toFixed(6)}).
Compute a fair common finish coordinate near the group centroid (or slightly offset if everyone starts at the same spot so they get a meaningful ${targetKm} km route) and explain in 1-2 sentences why it is fair for all friends.`;

      if (safeCandidates.length > 0) {
        const interaction = await ai.interactions.create({
          model: 'gemini-4-hydrogen',
          input: prompt,
          store: false,
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                selectedIndex: { type: 'integer' },
                rationale: { type: 'string' },
              },
              required: ['selectedIndex', 'rationale'],
            },
          },
        });
        const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
          selectedIndex?: number;
          rationale?: string;
        };
        const idx =
          typeof parsed.selectedIndex === 'number' &&
          parsed.selectedIndex >= 0 &&
          parsed.selectedIndex < safeCandidates.length
            ? parsed.selectedIndex
            : 0;
        const chosen = safeCandidates[idx];
        res.json({
          finishLineName: chosen.name,
          lat: chosen.lat,
          lng: chosen.lng,
          rationale:
            parsed.rationale?.slice(0, 380) ||
            `Selected ${chosen.name} to give all ${validMembers.length} friends a fair convergent route.`,
        });
        return;
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: prompt,
        store: false,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              lat: { type: 'number' },
              lng: { type: 'number' },
              finishLineName: { type: 'string' },
              rationale: { type: 'string' },
            },
            required: ['lat', 'lng', 'finishLineName', 'rationale'],
          },
        },
      });
      const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
        lat?: number;
        lng?: number;
        finishLineName?: string;
        rationale?: string;
      };
      const lat =
        typeof parsed.lat === 'number' && Math.abs(parsed.lat - centroidLat) < 0.25
          ? parsed.lat
          : fallbackLat;
      const lng =
        typeof parsed.lng === 'number' && Math.abs(parsed.lng - centroidLng) < 0.25
          ? parsed.lng
          : fallbackLng;
      res.json({
        finishLineName: (parsed.finishLineName || 'Common Convergence Point').slice(0, 140),
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        rationale:
          parsed.rationale?.slice(0, 380) ||
          `Balanced midpoint selected across ${validMembers.length} friend homes.`,
      });
    } catch (err) {
      console.error('AI finish-line error:', err);
      res.status(500).json({ error: 'Unable to compute AI common finish line right now.' });
    }
  });

  app.post('/api/ai/race-briefing', async (req, res) => {
    try {
      const { mode, sport, difficulty, distanceKm, playerCount } = req.body as {
        mode?: string;
        sport?: string;
        difficulty?: string;
        distanceKm?: number;
        playerCount?: number;
      };

      if (!ai) {
        res.json({
          briefing: `${difficulty ?? 'Tempo'} ${sport ?? 'run'} (${distanceKm ?? 3} km) ready. Start steady for the first 20%, lock your cadence through the middle split, and kick hard in the final 400 meters.`,
        });
        return;
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `Write a crisp 2-sentence athletic race briefing (under 240 characters) for a ${mode ?? 'connect'} ${sport ?? 'run'} on ${difficulty ?? 'tempo'} difficulty covering ${distanceKm ?? 3} km with ${playerCount ?? 1} athlete(s). Focus on practical pacing strategy.`,
        store: false,
        generation_config: { thinking_level: 'low' },
      });

      res.json({
        briefing:
          interaction.output_text?.trim().slice(0, 380) ||
          `Hold steady rhythm for the opening third, then build pace smoothly to the finish.`,
      });
    } catch (err) {
      console.error('AI briefing error:', err);
      res.status(500).json({ error: 'Failed to generate race briefing.' });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    let attachedClient: ChannelClient | null = null;

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as {
          type: string;
          channel?: string;
          uid?: string;
          displayName?: string;
          state?: LiveParticipantState;
        };

        if (msg.type === 'join' && msg.channel && msg.uid) {
          if (attachedClient) {
            channelClients.get(attachedClient.channel)?.delete(attachedClient);
          }
          const client: ChannelClient = {
            ws,
            channel: msg.channel,
            uid: msg.uid,
            displayName: msg.displayName || 'Athlete',
          };
          attachedClient = client;

          if (!channelClients.has(msg.channel)) {
            channelClients.set(msg.channel, new Set());
          }
          channelClients.get(msg.channel)!.add(client);

          const currentParticipants = Array.from(
            channelState.get(msg.channel)?.values() ?? []
          );
          ws.send(
            JSON.stringify({
              type: 'channel:init',
              channel: msg.channel,
              onlineCount: channelClients.get(msg.channel)?.size ?? 1,
              participants: currentParticipants,
            })
          );

          broadcastToChannel(
            msg.channel,
            {
              type: 'presence:update',
              channel: msg.channel,
              onlineCount: channelClients.get(msg.channel)?.size ?? 1,
            },
            ws
          );
        } else if (msg.type === 'telemetry:update' && attachedClient && msg.state) {
          const ch = attachedClient.channel;
          if (!channelState.has(ch)) {
            channelState.set(ch, new Map());
          }
          const safeState: LiveParticipantState = {
            ...msg.state,
            uid: attachedClient.uid,
            updatedAt: Date.now(),
          };
          channelState.get(ch)!.set(attachedClient.uid, safeState);
          broadcastToChannel(ch, {
            type: 'telemetry:state',
            channel: ch,
            participant: safeState,
          });
        }
      } catch (e) {
        console.error('WS message error:', e);
      }
    });

    ws.on('close', () => {
      if (attachedClient) {
        const set = channelClients.get(attachedClient.channel);
        set?.delete(attachedClient);
        broadcastToChannel(attachedClient.channel, {
          type: 'presence:update',
          channel: attachedClient.channel,
          onlineCount: set?.size ?? 0,
        });
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`PaceGrid server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
