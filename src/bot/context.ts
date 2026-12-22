import type { Context, SessionFlavor } from "grammy";
import type { UserModel as User } from "@/generated/prisma/models";

export type FlowStep =
  | "browsing-big-categories" // level 1: list of BigCategories
  | "browsing-categories" // level 2: Categories within a BigCategory
  | "browsing-products" // level 3: Products within a Category
  | "choose-quantity"
  | "enter-player-id"
  | "confirm-player"
  | "confirm-terms"
  | "enter-receipt";

export type FlowField = {
  name: string;
  label: string;
  kind: "text" | "number" | "single_select";
  options?: string[];
};

export type FlowData = {
  step: FlowStep;

  // Navigation breadcrumb — set as we drill down, used by Back
  bigCategoryId?: string;
  bigCategoryName?: string;
  categoryId?: string;
  categoryName?: string;
  productPage?: number;

  // Buy flow
  productId?: string;
  productName?: string;
  quantity?: number;
  quantitySelectionId?: string;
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
