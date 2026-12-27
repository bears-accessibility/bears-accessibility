/**
 * The thing being edited: a post ID, or in the site editor a template ID such
 * as "theme//header". Marks are stored for it.
 */
import { select } from "@wordpress/data";
import { settings } from "./settings";

export const entityId = () => select("core/editor")?.getCurrentPostId?.() || settings.postId || 0;

/** The post the page was loaded with: PHP printed its marks, and it has its own routes. */
export const isLoadedPost = (id) => !!settings.postId && String(id) === String(settings.postId);

export const entityMarksPath = (id) =>
  `/${settings.ai.namespace}/entity-marks?entity=${encodeURIComponent(id)}`;
