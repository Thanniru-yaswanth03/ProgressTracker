import mongoose, { Document, Model, Schema } from "mongoose";

export interface IExtensionAuthCodeDocument extends Document {
  codeHash: string;
  userId: mongoose.Types.ObjectId;
  extensionId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: "S256";
  state: string;
  scope: string;
  usedAt: Date | null;
  expiresAt: Date;
  createdAt: Date;
}

const ExtensionAuthCodeSchema = new Schema<IExtensionAuthCodeDocument>(
  {
    codeHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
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
    },
    redirectUri: {
      type: String,
      required: true,
    },
    codeChallenge: {
      type: String,
      required: true,
    },
    codeChallengeMethod: {
      type: String,
      enum: ["S256"],
      required: true,
      default: "S256",
    },
    state: {
      type: String,
      required: true,
    },
    scope: {
      type: String,
      required: true,
      default: "today:read tasks:write habits:write focus:write",
    },
    usedAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 }, // MongoDB TTL auto-cleanup
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

export const ExtensionAuthCode: Model<IExtensionAuthCodeDocument> =
  mongoose.models.ExtensionAuthCode ||
  mongoose.model<IExtensionAuthCodeDocument>(
    "ExtensionAuthCode",
    ExtensionAuthCodeSchema
  );

export default ExtensionAuthCode;
