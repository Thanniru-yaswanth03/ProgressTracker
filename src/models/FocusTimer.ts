import mongoose, { Document, Model, Schema } from "mongoose";

export type FocusTimerStatus = "idle" | "running" | "paused";
export type FocusTimerSource = "web" | "extension" | "system";

export interface IFocusTimerDocument extends Document {
  userId: mongoose.Types.ObjectId;
  status: FocusTimerStatus;
  spanSeconds: number;
  leftSeconds: number;
  endAt: Date | null;
  sessionId: string | null;
  lastCompletedSessionId: string | null;
  version: number;
  updatedBy: FocusTimerSource;
  createdAt: Date;
  updatedAt: Date;
}

const FocusTimerSchema = new Schema<IFocusTimerDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User ID is required"],
      unique: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["idle", "running", "paused"],
      default: "idle",
      required: true,
    },
    spanSeconds: {
      type: Number,
      min: 60,
      max: 10800, // 180 minutes
      default: 1500, // 25 minutes
      required: true,
    },
    leftSeconds: {
      type: Number,
      min: 0,
      max: 10800,
      default: 1500,
      required: true,
    },
    endAt: {
      type: Date,
      default: null,
    },
    sessionId: {
      type: String,
      default: null,
    },
    lastCompletedSessionId: {
      type: String,
      default: null,
    },
    version: {
      type: Number,
      default: 1,
      min: 1,
      required: true,
    },
    updatedBy: {
      type: String,
      enum: ["web", "extension", "system"],
      default: "web",
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

export const FocusTimer: Model<IFocusTimerDocument> =
  mongoose.models.FocusTimer ||
  mongoose.model<IFocusTimerDocument>("FocusTimer", FocusTimerSchema);

export default FocusTimer;
