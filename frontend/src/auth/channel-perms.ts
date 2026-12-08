// Kanal ayarı kartlarının izin girdisi (src/channel-import.ts → channelCards).
import { channelCards } from "../channel-import";
import { canAccess, canManage } from "./permissions";

export const channelPerms = (user: Parameters<typeof canAccess>[0]) => ({
  manageCatalog: canManage(user, "catalog"),
  integrations: canAccess(user, "integrations"),
  inventory: canAccess(user, "inventory"),
  settings: canAccess(user, "settings"),
});

export const hasChannelSettings = (provider: unknown, user: Parameters<typeof canAccess>[0]) => channelCards(provider, channelPerms(user)).any;
