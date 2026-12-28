import mongoose, { Document, Model, Schema } from "mongoose";

export type ExtensionRevokeReason =
  | "user_logout"
  | "website_logout"
  | "manual_revoke"
  | "refresh_reuse";

export interface IExtensionSessionDocument extends Document {
  userId: mongoose.Types.ObjectId;
  extensionId: string;
  deviceLabel: string;
  scope: string;
  accessTokenHash: string;
  refreshTokenHash: string;
  accessExpiresAt: Date;
  refreshExpiresAt: Date;
  lastUsedAt: Date;
  revokedAt: Date | null;
  revokeReason: ExtensionRevokeReason | null;
  createdAt: Date;
  updatedAt: Date;
}

const ExtensionSessionSchema = new Schema<IExtensionSessionDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    extensionId: {
      type: String,
      required: true,
      match: /^[a-p]{32}$/,
      index: true,
    },
    deviceLabel: {
      type: String,
      default: "Chrome Extension",
      maxlength: 100,
    },
    scope: {
      type: String,
      required: true,
      default: "today:read tasks:write habits:write focus:write",
    },
    accessTokenHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    refreshTokenHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    accessExpiresAt: {
      type: Date,
      required: true,
    },
    refreshExpiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 }, // MongoDB TTL cleanup after expiry
    },
    lastUsedAt: {
      type: Date,
      default: Date.now,
    },
    revokedAt: {
      type: Date,
      default: null,
      index: true,
    },
    revokeReason: {
      type: String,
      enum: ["user_logout", "website_logout", "manual_revoke", "refresh_reuse", null],
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

ExtensionSessionSchema.index({ userId: 1, revokedAt: 1 });

export const ExtensionSession: Model<IExtensionSessionDocument> =
  mongoose.models.ExtensionSession ||
  mongoose.model<IExtensionSessionDocument>(
    "ExtensionSession",
    ExtensionSessionSchema
  );

export default ExtensionSession;
