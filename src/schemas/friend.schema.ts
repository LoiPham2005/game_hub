import { z } from "zod";

const userIdSchema = z.string().min(1).max(64);
const personSchema = z.object({ userId: userIdSchema, name: z.string() });

export const MAX_FRIENDS = 200;

export const addFriendSchema = z.object({ userId: userIdSchema });
export const inviteFriendSchema = z.object({ roomId: z.string().min(1).max(64) });

// Web gọi sang game server.
export const presenceQuerySchema = z.object({ userIds: z.array(userIdSchema) });
export const notifyFriendsSchema = z.object({
  userId: userIdSchema,
  request: personSchema.nullable(),
});
export const sendInviteSchema = z.object({
  from: personSchema,
  toUserId: userIdSchema,
  roomId: z.string(),
});
