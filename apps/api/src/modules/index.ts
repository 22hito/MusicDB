import type { Implementation } from "../http/endpoint";
import { battleRoutes } from "./battle/routes";
import { catalogRoutes } from "./catalog/routes";
import { concertRoutes } from "./concerts/routes";
import { dailyRoutes } from "./daily/routes";
import { discoverRoutes } from "./discover/routes";
import { gameRoutes } from "./games/routes";
import { importRoutes } from "./imports/routes";
import { labRoutes } from "./lab/routes";
import { legacyRoutes } from "./legacy/routes";
import { libraryRoutes } from "./library/routes";
import { meRoutes } from "./me/routes";
import { lookupRoutes } from "./moderation/lookup";
import { moderationRoutes } from "./moderation/routes";
import { playlistRoutes } from "./playlists/routes";
import { premiumRoutes } from "./premium/routes";
import { pushRoutes } from "./push/routes";
import { ratingRoutes } from "./ratings/routes";
import { releasesFeedRoutes } from "./releases-feed/routes";
import { conversationRoutes } from "./social/conversations";
import { notificationRoutes, threadRoutes } from "./social/threads";
import { uploadRoutes } from "./uploads/routes";
import { userRoutes } from "./users/routes";

export const allRoutes: Implementation[] = [
  ...meRoutes,
  // До каталогу: /v1/releases/calendar має збігтися раніше за /v1/releases/:id.
  ...labRoutes,
  ...concertRoutes,
  ...dailyRoutes,
  ...gameRoutes,
  ...importRoutes,
  ...pushRoutes,
  ...releasesFeedRoutes,
  ...catalogRoutes,
  ...discoverRoutes,
  ...libraryRoutes,
  ...playlistRoutes,
  ...ratingRoutes,
  ...userRoutes,
  ...conversationRoutes,
  ...threadRoutes,
  ...notificationRoutes,
  ...uploadRoutes,
  ...moderationRoutes,
  ...lookupRoutes,
  ...legacyRoutes,
  ...premiumRoutes,
  ...battleRoutes,
];
