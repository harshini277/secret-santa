/**
 * Data store abstraction supporting:
 * 1) Amazon DynamoDB (single-table design via AWS SDK for JavaScript v3)
 * 2) Atomic JSON file store for Local Development Mode (zero AWS credentials needed)
 *
 * DynamoDB Single-Table Key Design:
 * - User Profile:       PK = USER#<userId>       SK = PROFILE
 * - Wishlist:           PK = USER#<userId>       SK = WISHLIST
 * - Event Metadata:     PK = EVENT#<eventId>     SK = META       GSI1PK = CODE#<joinCode>  GSI1SK = EVENT#<eventId>
 * - Event Participant:  PK = EVENT#<eventId>     SK = PART#<userId>  GSI2PK = USER#<userId>  GSI2SK = EVENT#<eventId>
 * - Match Assignment:   PK = EVENT#<eventId>     SK = ASSIGN#<giverId>  (includes giver-only giftStatus & revealedAt)
 *
 * Passwords are NEVER stored in DynamoDB (Cognito handles passwords in AWS mode).
 */

import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

/**
 * Creates a persistent JSON file store for Local Dev Mode & automated tests.
 * Pass filePath: null for a pure in-memory store (handy in unit tests).
 */
export function createLocalStore({ filePath = '.data/local-db.json' } = {}) {
  const resolvedPath = filePath ? resolve(filePath) : null;

  function emptyState() {
    return {
      users: {},           // userId -> { userId, name, email, createdAt, updatedAt }
      localAuth: {},       // email -> { userId, email, name, passwordHash, resetCodeHash?, resetExpiresAt? }
      wishlists: {},       // userId -> { userId, preferences, items, updatedAt }
      events: {},          // eventId -> EventMeta
      eventsByCode: {},    // joinCode -> eventId
      participants: {},    // eventId -> { userId -> Participant }
      assignments: {},     // eventId -> { giverId -> Assignment }
      jwtSecret: null,
    };
  }

  let state = emptyState();
  if (resolvedPath && existsSync(resolvedPath)) {
    try {
      const raw = JSON.parse(readFileSync(resolvedPath, 'utf8'));
      state = { ...emptyState(), ...raw };
    } catch {
      state = emptyState();
    }
  }

  function persist() {
    if (!resolvedPath) return;
    mkdirSync(dirname(resolvedPath), { recursive: true });
    const tmpPath = `${resolvedPath}.tmp`;
    writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
    renameSync(tmpPath, resolvedPath);
  }

  const clone = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));

  return {
    mode: 'local',
    getOrSetJwtSecret(generator) {
      if (!state.jwtSecret) {
        state.jwtSecret = generator();
        persist();
      }
      return state.jwtSecret;
    },

    // --- Local dev auth records (isolated from DynamoDB, NEVER used in AWS mode) ---
    async getLocalAuthByEmail(email) {
      return clone(state.localAuth[email.toLowerCase()]);
    },
    async putLocalAuth(record) {
      state.localAuth[record.email.toLowerCase()] = clone(record);
      persist();
      return clone(record);
    },

    // --- User profiles ---
    async getUser(userId) {
      return clone(state.users[userId]);
    },
    async putUser(user) {
      state.users[user.userId] = clone(user);
      persist();
      return clone(user);
    },
    async getUsersByIds(userIds) {
      const out = new Map();
      for (const id of userIds) {
        if (state.users[id]) out.set(id, clone(state.users[id]));
      }
      return out;
    },

    // --- Wishlists ---
    async getWishlist(userId) {
      return clone(state.wishlists[userId]) || {
        userId,
        preferences: '',
        items: [],
        updatedAt: null,
      };
    },
    async putWishlist(wishlist) {
      state.wishlists[wishlist.userId] = clone(wishlist);
      persist();
      return clone(wishlist);
    },

    // --- Events ---
    async getEvent(eventId) {
      return clone(state.events[eventId]);
    },
    async getEventByJoinCode(joinCode) {
      const id = state.eventsByCode[joinCode.toUpperCase()];
      return id ? clone(state.events[id]) : null;
    },
    async putEvent(event) {
      const existing = state.events[event.eventId];
      if (existing && existing.joinCode !== event.joinCode) {
        delete state.eventsByCode[existing.joinCode];
      }
      state.events[event.eventId] = clone(event);
      state.eventsByCode[event.joinCode.toUpperCase()] = event.eventId;
      persist();
      return clone(event);
    },

    // --- Event Participants ---
    async listParticipants(eventId) {
      const map = state.participants[eventId] || {};
      return Object.values(map)
        .filter((p) => p.isParticipating !== false)
        .map(clone)
        .sort((a, b) => a.joinedAt.localeCompare(b.joinedAt));
    },
    async getParticipant(eventId, userId) {
      const p = state.participants[eventId]?.[userId];
      if (!p || p.isParticipating === false) return null;
      return clone(p);
    },
    async putParticipant(eventId, participant) {
      if (!state.participants[eventId]) state.participants[eventId] = {};
      state.participants[eventId][participant.userId] = clone(participant);
      persist();
      return clone(participant);
    },
    async deleteParticipant(eventId, userId) {
      if (state.participants[eventId]) {
        delete state.participants[eventId][userId];
        persist();
      }
    },
    async listEventsForUser(userId) {
      const results = [];
      for (const [eventId, event] of Object.entries(state.events)) {
        const record = state.participants[eventId]?.[userId];
        const isCreator = event.creatorId === userId;
        const isParticipant = Boolean(record && record.isParticipating !== false);
        if (isCreator || isParticipant) {
          results.push({ event: clone(event), isCreator, isParticipant });
        }
      }
      return results.sort((a, b) => b.event.createdAt.localeCompare(a.event.createdAt));
    },

    // --- Assignments (includes giver-only giftStatus & revealedAt) ---
    async getAssignment(eventId, giverId) {
      return clone(state.assignments[eventId]?.[giverId]);
    },
    async listAssignmentsInternal(eventId) {
      // INTERNAL BACKEND USE ONLY (matching validation, dropout planning, aggregate progress counts).
      // Route handlers must NEVER serialize this list to HTTP responses.
      const map = state.assignments[eventId] || {};
      return Object.values(map).map(clone);
    },
    async putAssignment(eventId, assignment) {
      if (!state.assignments[eventId]) state.assignments[eventId] = {};
      state.assignments[eventId][assignment.giverId] = clone(assignment);
      persist();
      return clone(assignment);
    },
    async replaceAssignmentsAndEvent(event, newAssignments, removedParticipantId = null) {
      state.events[event.eventId] = clone(event);
      state.eventsByCode[event.joinCode.toUpperCase()] = event.eventId;
      if (removedParticipantId && state.participants[event.eventId]) {
        delete state.participants[event.eventId][removedParticipantId];
      }
      const next = {};
      for (const a of newAssignments) {
        next[a.giverId] = clone(a);
      }
      state.assignments[event.eventId] = next;
      persist();
    },
  };
}

/**
 * Creates a DynamoDB single-table repository using AWS SDK for JavaScript v3.
 */
export async function createDynamoStore({ tableName = process.env.TABLE_NAME } = {}) {
  if (!tableName) {
    throw new Error('TABLE_NAME environment variable must be set when DATA_STORE=dynamodb.');
  }

  const { DynamoDBClient } = await import('@aws-sdk/client-dynamodb');
  const {
    DynamoDBDocumentClient,
    GetCommand,
    PutCommand,
    QueryCommand,
    DeleteCommand,
    BatchGetCommand,
    TransactWriteCommand,
  } = await import('@aws-sdk/lib-dynamodb');

  const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
    marshallOptions: { removeUndefinedValues: true },
  });

  function stripKeys(item) {
    if (!item) return null;
    const { PK, SK, GSI1PK, GSI1SK, GSI2PK, GSI2SK, entityType, ...rest } = item;
    return rest;
  }

  async function queryAll(params) {
    const items = [];
    let lastKey;
    do {
      const res = await ddb.send(new QueryCommand({ ...params, ExclusiveStartKey: lastKey }));
      if (res.Items) items.push(...res.Items);
      lastKey = res.LastEvaluatedKey;
    } while (lastKey);
    return items;
  }

  return {
    mode: 'dynamodb',

    // Local auth is intentionally unsupported in DynamoDB mode (Cognito manages all credentials).
    async getLocalAuthByEmail() {
      throw new Error('Local auth records are disabled in DynamoDB/Cognito mode.');
    },
    async putLocalAuth() {
      throw new Error('Local auth records are disabled in DynamoDB/Cognito mode.');
    },

    async getUser(userId) {
      const res = await ddb.send(
        new GetCommand({ TableName: tableName, Key: { PK: `USER#${userId}`, SK: 'PROFILE' } }),
      );
      return stripKeys(res.Item);
    },
    async putUser(user) {
      await ddb.send(
        new PutCommand({
          TableName: tableName,
          Item: { PK: `USER#${user.userId}`, SK: 'PROFILE', entityType: 'USER', ...user },
        }),
      );
      return user;
    },
    async getUsersByIds(userIds) {
      const unique = [...new Set(userIds)];
      const map = new Map();
      for (let i = 0; i < unique.length; i += 100) {
        const chunk = unique.slice(i, i + 100);
        const res = await ddb.send(
          new BatchGetCommand({
            RequestItems: {
              [tableName]: {
                Keys: chunk.map((id) => ({ PK: `USER#${id}`, SK: 'PROFILE' })),
              },
            },
          }),
        );
        for (const item of res.Responses?.[tableName] || []) {
          const clean = stripKeys(item);
          if (clean) map.set(clean.userId, clean);
        }
      }
      return map;
    },

    async getWishlist(userId) {
      const res = await ddb.send(
        new GetCommand({ TableName: tableName, Key: { PK: `USER#${userId}`, SK: 'WISHLIST' } }),
      );
      return (
        stripKeys(res.Item) || {
          userId,
          preferences: '',
          items: [],
          updatedAt: null,
        }
      );
    },
    async putWishlist(wishlist) {
      await ddb.send(
        new PutCommand({
          TableName: tableName,
          Item: { PK: `USER#${wishlist.userId}`, SK: 'WISHLIST', entityType: 'WISHLIST', ...wishlist },
        }),
      );
      return wishlist;
    },

    async getEvent(eventId) {
      const res = await ddb.send(
        new GetCommand({ TableName: tableName, Key: { PK: `EVENT#${eventId}`, SK: 'META' } }),
      );
      return stripKeys(res.Item);
    },
    async getEventByJoinCode(joinCode) {
      const res = await ddb.send(
        new QueryCommand({
          TableName: tableName,
          IndexName: 'GSI1',
          KeyConditionExpression: 'GSI1PK = :pk',
          ExpressionAttributeValues: { ':pk': `CODE#${joinCode.toUpperCase()}` },
          Limit: 1,
        }),
      );
      return stripKeys(res.Items?.[0]);
    },
    async putEvent(event) {
      await ddb.send(
        new PutCommand({
          TableName: tableName,
          Item: {
            PK: `EVENT#${event.eventId}`,
            SK: 'META',
            GSI1PK: `CODE#${event.joinCode.toUpperCase()}`,
            GSI1SK: `EVENT#${event.eventId}`,
            entityType: 'EVENT',
            ...event,
          },
        }),
      );
      return event;
    },

    async listParticipants(eventId) {
      const items = await queryAll({
        TableName: tableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: { ':pk': `EVENT#${eventId}`, ':prefix': 'PART#' },
      });
      return items
        .map(stripKeys)
        .filter((p) => p.isParticipating !== false)
        .sort((a, b) => a.joinedAt.localeCompare(b.joinedAt));
    },
    async getParticipant(eventId, userId) {
      const res = await ddb.send(
        new GetCommand({
          TableName: tableName,
          Key: { PK: `EVENT#${eventId}`, SK: `PART#${userId}` },
        }),
      );
      const item = stripKeys(res.Item);
      if (!item || item.isParticipating === false) return null;
      return item;
    },
    async putParticipant(eventId, participant) {
      await ddb.send(
        new PutCommand({
          TableName: tableName,
          Item: {
            PK: `EVENT#${eventId}`,
            SK: `PART#${participant.userId}`,
            GSI2PK: `USER#${participant.userId}`,
            GSI2SK: `EVENT#${eventId}`,
            entityType: 'PARTICIPANT',
            ...participant,
          },
        }),
      );
      return participant;
    },
    async deleteParticipant(eventId, userId) {
      await ddb.send(
        new DeleteCommand({
          TableName: tableName,
          Key: { PK: `EVENT#${eventId}`, SK: `PART#${userId}` },
        }),
      );
    },
    async listEventsForUser(userId) {
      const memberships = await queryAll({
        TableName: tableName,
        IndexName: 'GSI2',
        KeyConditionExpression: 'GSI2PK = :pk',
        ExpressionAttributeValues: { ':pk': `USER#${userId}` },
      });
      const eventIds = [...new Set(memberships.map((m) => m.eventId))];
      if (eventIds.length === 0) return [];

      const eventMap = new Map();
      for (let i = 0; i < eventIds.length; i += 100) {
        const chunk = eventIds.slice(i, i + 100);
        const res = await ddb.send(
          new BatchGetCommand({
            RequestItems: {
              [tableName]: {
                Keys: chunk.map((id) => ({ PK: `EVENT#${id}`, SK: 'META' })),
              },
            },
          }),
        );
        for (const item of res.Responses?.[tableName] || []) {
          const clean = stripKeys(item);
          if (clean) eventMap.set(clean.eventId, clean);
        }
      }

      const partByEvent = new Map(memberships.map((m) => [m.eventId, m]));
      return [...eventMap.values()]
        .map((event) => {
          const membership = partByEvent.get(event.eventId);
          return {
            event,
            isCreator: event.creatorId === userId,
            isParticipant: Boolean(membership && membership.isParticipating !== false),
          };
        })
        .sort((a, b) => b.event.createdAt.localeCompare(a.event.createdAt));
    },

    async getAssignment(eventId, giverId) {
      const res = await ddb.send(
        new GetCommand({
          TableName: tableName,
          Key: { PK: `EVENT#${eventId}`, SK: `ASSIGN#${giverId}` },
        }),
      );
      return stripKeys(res.Item);
    },
    async listAssignmentsInternal(eventId) {
      const items = await queryAll({
        TableName: tableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: { ':pk': `EVENT#${eventId}`, ':prefix': 'ASSIGN#' },
      });
      return items.map(stripKeys);
    },
    async putAssignment(eventId, assignment) {
      await ddb.send(
        new PutCommand({
          TableName: tableName,
          Item: {
            PK: `EVENT#${eventId}`,
            SK: `ASSIGN#${assignment.giverId}`,
            entityType: 'ASSIGNMENT',
            ...assignment,
          },
        }),
      );
      return assignment;
    },
    async replaceAssignmentsAndEvent(event, newAssignments, removedParticipantId = null) {
      const existing = await this.listAssignmentsInternal(event.eventId);
      const newGivers = new Set(newAssignments.map((a) => a.giverId));
      const staleGivers = existing.filter((a) => !newGivers.has(a.giverId));

      const transactItems = [
        {
          Put: {
            TableName: tableName,
            Item: {
              PK: `EVENT#${event.eventId}`,
              SK: 'META',
              GSI1PK: `CODE#${event.joinCode.toUpperCase()}`,
              GSI1SK: `EVENT#${event.eventId}`,
              entityType: 'EVENT',
              ...event,
            },
          },
        },
        ...newAssignments.map((a) => ({
          Put: {
            TableName: tableName,
            Item: {
              PK: `EVENT#${event.eventId}`,
              SK: `ASSIGN#${a.giverId}`,
              entityType: 'ASSIGNMENT',
              ...a,
            },
          },
        })),
        ...staleGivers.map((a) => ({
          Delete: {
            TableName: tableName,
            Key: { PK: `EVENT#${event.eventId}`, SK: `ASSIGN#${a.giverId}` },
          },
        })),
      ];

      if (removedParticipantId) {
        transactItems.push({
          Delete: {
            TableName: tableName,
            Key: { PK: `EVENT#${event.eventId}`, SK: `PART#${removedParticipantId}` },
          },
        });
      }

      // Atomic transaction (fits up to 90 participants comfortably under DynamoDB's 100-item limit).
      if (transactItems.length <= 100) {
        await ddb.send(new TransactWriteCommand({ TransactItems: transactItems }));
        return;
      }

      throw new Error('Transaction exceeds DynamoDB 100-item limit.');
    },
  };
}

export async function createStoreFromEnv() {
  const mode = (process.env.DATA_STORE || 'local').toLowerCase();
  if (mode === 'dynamodb') {
    return createDynamoStore({ tableName: process.env.TABLE_NAME });
  }
  if (process.env.AWS_LAMBDA_FUNCTION_NAME) {
    throw new Error('DATA_STORE=local is forbidden inside AWS Lambda.');
  }
  return createLocalStore({ filePath: process.env.LOCAL_DB_PATH || '.data/local-db.json' });
}
