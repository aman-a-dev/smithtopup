import type { Context, SessionFlavor } from "grammy";
import type { UserModel as User } from "@/generated/prisma/models";

export type FlowStep =
  | "browsing-categories"
  | "browsing-category"
  | "enter-player-id"
  | "confirm-player"
  | "enter-receipt";

export type FlowField = {
  name: string;
  label: string;
  kind: "text" | "number" | "single_select";
  options?: string[];
};

export type FlowData = {
  step: FlowStep;
  categoryId?: string;
  categoryName?: string;
  productId?: string;
  productName?: string;
  productPage?: number;
  quantity?: number;
  requirementFields?: FlowField[];
  requirements?: Record<string, string>;
  currentFieldIndex?: number;
  verifiedPlayer?: { id: string; name: string; region: string | null };
  pendingOrderId?: string;
  pendingOrderReference?: string;
  pendingAmountEtb?: number;
};

export type BotSessionData = {
  flow?: FlowData;
};

export type BotContext = Context &
  SessionFlavor<BotSessionData> & {
    state: {
      user?: User;
    };
  };